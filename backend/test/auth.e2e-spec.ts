import { createHash } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const redis = vi.hoisted(() => new Map<string, string>());
const redisSets = vi.hoisted(() => new Map<string, Set<string>>());
vi.mock('redis', () => ({
  createClient: () => ({
    on() {},
    connect: async () => {},
    get: async (key: string) => redis.get(key),
    set: async (key: string, value: string) => redis.set(key, value),
    del: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      return list.filter((key) => {
        const d1 = redis.delete(key);
        const d2 = redisSets.delete(key);
        return d1 || d2;
      }).length;
    },
    expire: async () => 1,
    sAdd: async (key: string, members: string | string[]) => {
      const set = redisSets.get(key) ?? new Set<string>();
      const list = Array.isArray(members) ? members : [members];
      let added = 0;
      for (const m of list) {
        if (!set.has(m)) {
          set.add(m);
          added += 1;
        }
      }
      redisSets.set(key, set);
      return added;
    },
    sRem: async (key: string, members: string | string[]) => {
      const set = redisSets.get(key);
      if (!set) return 0;
      const list = Array.isArray(members) ? members : [members];
      let removed = 0;
      for (const m of list) {
        if (set.delete(m)) removed += 1;
      }
      return removed;
    },
    sMembers: async (key: string) => Array.from(redisSets.get(key) ?? []),
    getDel: async (key: string) => {
      const value = redis.get(key);
      redis.delete(key);
      return value;
    },
    multi: () => {
      let counter: string;
      const transaction = {
        incr(key: string) {
          counter = key;
          return transaction;
        },
        expire: () => transaction,
        async exec() {
          const value = Number(redis.get(counter) ?? 0) + 1;
          redis.set(counter, String(value));
          return [value, 1];
        },
      };
      return transaction;
    },
  }),
}));

const frontend = 'http://localhost:4000';
const api = 'http://localhost:3000';
const providers = {
  google: {
    id: 'test-google',
    issuer: 'https://accounts.google.com',
    token: 'https://oauth2.googleapis.com/token',
  },
  yandex: {
    id: 'test-yandex',
    token: 'https://oauth.yandex.ru/token',
    userInfo: 'https://login.yandex.ru/info?format=json',
  },
} as const;

describe('HTTP authentication', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    vi.stubEnv(
      'DATABASE_URL',
      'postgresql://unused:unused@localhost:5432/unused',
    );
    vi.stubEnv('REDIS_URL', 'redis://localhost:6379');
    vi.stubEnv('COOKIE_SECRET', 'test-configuration-only-unique-secret');
    vi.stubEnv('FRONTEND_URL', frontend);
    vi.stubEnv('PUBLIC_API_URL', api);
    vi.stubEnv('AUTH_SUCCESS_URL', `${frontend}/signed-in`);
    vi.stubEnv('AUTH_COOKIE_SAME_SITE', 'lax');
    vi.stubEnv('TRUST_PROXY_HOPS', '0');
    vi.stubEnv('GOOGLE_CLIENT_ID', providers.google.id);
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'test-google-secret');
    vi.stubEnv('YANDEX_CLIENT_ID', providers.yandex.id);
    vi.stubEnv('YANDEX_CLIENT_SECRET', 'test-yandex-secret');
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'test-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', 'test-cloudinary-key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'test-cloudinary-secret');

    const { AppModule } = await import('../dist/app.module.js');
    const { configureHttp } = await import('../dist/configure-http.js');
    const { PrismaService } = await import('../dist/prisma/prisma.service.js');
    const accounts: Array<Record<string, unknown>> = [];
    const User = {
      where: (fields: Record<string, unknown>) => ({
        first: async () =>
          accounts.find((row) =>
            Object.entries(fields).every(([key, value]) => row[key] === value),
          ),
        update: async (patch: Record<string, unknown>) => {
          const row = accounts.find((r) =>
            Object.entries(fields).every(([key, value]) => r[key] === value),
          );
          if (!row) return null;
          for (const [k, v] of Object.entries(patch)) {
            if (v !== undefined) row[k] = v;
          }
          return row;
        },
      }),
      async create(fields: Record<string, unknown>) {
        const row = { id: accounts.length + 1, role: 'DEFAULT', ...fields };
        accounts.push(row);
        return row;
      },
    };
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ client: { orm: { public: { User } } } })
      .compile();
    app = module.createNestApplication<NestExpressApplication>();
    await configureHttp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('validates username rules, lowercases usernames, manages sessions, and revokes other sessions on password change', async () => {
    const agent = request.agent(app.getHttpServer());
    const password = 'Quiz!Password42';

    for (const bad of ['x', 'quiz--user', 'quiz_user_1', 'quiz-user_1', '-quizuser', 'quizuser_', 'юзернейм']) {
      await agent
        .post('/auth/register')
        .send({
          username: bad,
          firstName: 'Денис',
          lastName: 'Дресвянкин',
          password,
        })
        .expect(400);
    }

    const registration = {
      username: 'Quiz-User',
      firstName: 'Денис',
      lastName: 'Дресвянкин',
      grade: 10,
      password,
    };
    const registered = await agent
      .post('/auth/register')
      .send(registration)
      .expect(201);
    expect(registered.body).toEqual({
      id: expect.any(Number),
      username: 'quiz-user',
      firstName: 'Денис',
      lastName: 'Дресвянкин',
      grade: 10,
      role: 'DEFAULT',
      provider: 'CREDENTIALS',
      avatarUrl: null,
    });
    // Case-insensitive duplicate rejected
    await agent
      .post('/auth/register')
      .send({ ...registration, username: 'QUIZ-USER' })
      .expect(409);

    // Registration signs the user in immediately
    await agent.get('/auth/me').expect(200, registered.body);
    await agent.post('/auth/logout').set('Origin', frontend).expect(204);
    await agent.get('/auth/me').expect(401);

    await agent
      .post('/auth/login')
      .send({ username: 'quiz-user', password: 'wrong' })
      .expect(401);
    await agent
      .post('/auth/login')
      .send({ username: 'missing', password: 'wrong' })
      .expect(401);

    // Login works regardless of username casing
    const login = await agent
      .post('/auth/login')
      .send({ username: 'QUIZ-USER', password })
      .expect(200);
    const cookie = login.headers['set-cookie'][0];
    expect(cookie).toMatch(/^quiz\.sid=.*; HttpOnly; SameSite=Lax$/);
    await agent.get('/auth/me').expect(200, registered.body);

    // Second session on another device
    const otherAgent = request.agent(app.getHttpServer());
    await otherAgent
      .post('/auth/login')
      .send({ username: 'quiz-user', password })
      .expect(200);
    await otherAgent.get('/auth/me').expect(200);

    // Changing password revokes the other session but keeps the current one
    const newPassword = 'New!Password99';
    await agent
      .patch('/auth/password')
      .set('Origin', frontend)
      .send({ currentPassword: password, newPassword })
      .expect(204);
    await agent.get('/auth/me').expect(200);
    await otherAgent.get('/auth/me').expect(401);

    await agent
      .post('/auth/logout')
      .set('Origin', 'https://untrusted.example')
      .expect(403);
    await agent.post('/auth/logout').set('Origin', frontend).expect(204);
    await agent.get('/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', cookie.split(';')[0])
      .expect(401);
  });

  it('rejects removed telegram provider', async () => {
    await request(app.getHttpServer()).get('/auth/telegram').expect(400);
  });

  it('signs in with google, truncates long names to 32 chars, and reuses account by subject', async () => {
    const settings = providers.google;
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key' };
    let priorId: number | undefined;
    const longFirst = 'А'.repeat(45);
    const longLast = 'Б'.repeat(40);

    for (const [given_name, family_name] of [
      [longFirst, longLast],
      ['Updated', 'Name'],
    ]) {
      const agent = request.agent(app.getHttpServer());
      const start = await agent.get('/auth/google').expect(302);
      const auth = new URL(start.headers.location);
      const state = auth.searchParams.get('state');
      const challenge = auth.searchParams.get('code_challenge');
      const nonce = auth.searchParams.get('nonce');
      expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
      expect(auth.searchParams.get('redirect_uri')).toBe(
        `${api}/auth/google/callback`,
      );
      expect(start.headers['cache-control']).toBe('no-store');
      expect(nonce).not.toBeNull();

      const signed = await new SignJWT({ given_name, family_name, nonce })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setIssuer(settings.issuer)
        .setAudience(settings.id)
        .setSubject('google-user-123')
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);
      let exchangeErrors: unknown;
      vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
        if (url !== settings.token) return Response.json({ keys: [jwk] });
        try {
          const body = options.body as URLSearchParams;
          const verifier = body.get('code_verifier');
          expect(
            createHash('sha256').update(verifier!).digest('base64url'),
          ).toBe(challenge);
          expect(body.get('code')).toBe('some-code');
          expect(body.get('client_secret')).toBe('test-google-secret');
        } catch (error) {
          exchangeErrors = error;
        }
        return Response.json({ id_token: signed });
      });

      const callback = `/auth/google/callback?code=some-code&state=${state}`;
      await request(app.getHttpServer()).get(callback).expect(400);
      const success = await agent
        .get(callback)
        .expect(303)
        .expect('Location', `${frontend}/signed-in`);
      expect(exchangeErrors).toBeUndefined();
      expect(success.headers['set-cookie'][0].split(';')[0]).not.toBe(
        start.headers['set-cookie'][0].split(';')[0],
      );
      const me = await agent.get('/auth/me').expect(200);
      expect(me.body).toMatchObject({
        provider: 'GOOGLE',
        firstName: 'А'.repeat(32),
        lastName: 'Б'.repeat(32),
      });
      expect(me.body).not.toHaveProperty('providerSubject');
      if (priorId !== undefined) expect(me.body.id).toBe(priorId);
      priorId = me.body.id;
      await agent.get(callback).expect(400);
      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', start.headers['set-cookie'][0].split(';')[0])
        .expect(401);
    }

    const agent = request.agent(app.getHttpServer());
    const start = await agent.get('/auth/google').expect(302);
    const attempt = new URL(start.headers.location).searchParams;
    const invalid = await new SignJWT({ nonce: attempt.get('nonce') })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(settings.issuer)
      .setAudience('another-client')
      .setSubject('google-user-123')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    vi.stubGlobal('fetch', async () => Response.json({ id_token: invalid }));
    await agent
      .get(
        `/auth/google/callback?code=some-code&state=${attempt.get('state')}`,
      )
      .expect(401);
    await agent.get('/auth/me').expect(401);
  });

  it('signs in with yandex, truncates long names to 32 chars, and reuses account by subject', async () => {
    const settings = providers.yandex;
    let priorId: number | undefined;
    const longFirst = 'В'.repeat(40);
    const longLast = 'Г'.repeat(40);

    for (const [first_name, last_name] of [
      [longFirst, longLast],
      ['Другое', 'Имя'],
    ]) {
      const agent = request.agent(app.getHttpServer());
      const start = await agent.get('/auth/yandex').expect(302);
      const auth = new URL(start.headers.location);
      const state = auth.searchParams.get('state');
      const challenge = auth.searchParams.get('code_challenge');
      expect(auth.origin + auth.pathname).toBe(
        'https://oauth.yandex.ru/authorize',
      );
      expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
      expect(auth.searchParams.get('redirect_uri')).toBe(
        `${api}/auth/yandex/callback`,
      );
      expect(auth.searchParams.get('nonce')).toBeNull();
      expect(start.headers['cache-control']).toBe('no-store');

      let exchangeErrors: unknown;
      vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
        if (url === settings.token) {
          try {
            const body = options.body as URLSearchParams;
            const verifier = body.get('code_verifier');
            expect(
              createHash('sha256').update(verifier!).digest('base64url'),
            ).toBe(challenge);
            expect(body.get('code')).toBe('yandex-code');
            expect(new Headers(options.headers).get('Authorization')).toBe(
              `Basic ${Buffer.from('test-yandex:test-yandex-secret').toString('base64')}`,
            );
          } catch (error) {
            exchangeErrors = error;
          }
          return Response.json({ access_token: 'yandex-access-token' });
        }
        if (url === settings.userInfo) {
          try {
            expect(new Headers(options.headers).get('Authorization')).toBe(
              'OAuth yandex-access-token',
            );
          } catch (error) {
            exchangeErrors = error;
          }
          return Response.json({
            id: 'yandex-user-456',
            login: 'yuser',
            first_name,
            last_name,
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

      const callback = `/auth/yandex/callback?code=yandex-code&state=${state}`;
      await request(app.getHttpServer()).get(callback).expect(400);
      const success = await agent
        .get(callback)
        .expect(303)
        .expect('Location', `${frontend}/signed-in`);
      expect(exchangeErrors).toBeUndefined();
      expect(success.headers['set-cookie'][0].split(';')[0]).not.toBe(
        start.headers['set-cookie'][0].split(';')[0],
      );
      const me = await agent.get('/auth/me').expect(200);
      expect(me.body).toMatchObject({
        provider: 'YANDEX',
        firstName: 'В'.repeat(32),
        lastName: 'Г'.repeat(32),
      });
      if (priorId !== undefined) expect(me.body.id).toBe(priorId);
      priorId = me.body.id;
      await agent.get(callback).expect(400);
    }

    const agent = request.agent(app.getHttpServer());
    const start = await agent.get('/auth/yandex').expect(302);
    const state = new URL(start.headers.location).searchParams.get('state');
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
    );
    await agent
      .get(`/auth/yandex/callback?code=bad-code&state=${state}`)
      .expect(401);
    await agent.get('/auth/me').expect(401);
  });
});
