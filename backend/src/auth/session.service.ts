import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { RedisStore } from 'connect-redis';
import type { Request, Response } from 'express';
import session from 'express-session';
import { createClient } from 'redis';
import { AuthConfig } from './auth.config.js';

const COOKIE_NAME = 'quiz.sid';
const SESSION_PREFIX = 'quiz:sessions:';
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_LIFETIME_SECONDS = Math.floor(SESSION_LIFETIME_MS / 1000);
const OAUTH_ATTEMPT_SECONDS = 10 * 60;

export interface OAuthAttempt {
  provider: string;
  verifier: string;
  nonce?: string;
}

@Injectable()
export class SessionService implements OnModuleDestroy {
  private readonly redis: ReturnType<typeof createClient>;
  private readonly logger = new Logger(SessionService.name);

  constructor(private readonly config: AuthConfig) {
    this.redis = createClient({
      url: config.redisUrl,
      disableOfflineQueue: true,
      socket: { connectTimeout: 5000 },
    });
    this.redis.on('error', (error: Error) => this.logger.error(error.message));
  }

  private get cookie() {
    return {
      path: '/',
      httpOnly: true,
      sameSite: this.config.sameSite,
      secure: this.config.secureCookie,
      ...(this.config.cookieDomain ? { domain: this.config.cookieDomain } : {}),
    };
  }

  async middleware() {
    await this.redis.connect();
    return session({
      name: COOKIE_NAME,
      secret: this.config.cookieSecret,
      store: new RedisStore({ client: this.redis, prefix: SESSION_PREFIX }),
      resave: false,
      saveUninitialized: false,
      cookie: { ...this.cookie, maxAge: SESSION_LIFETIME_MS },
    });
  }

  async onModuleDestroy() {
    if (this.redis.isOpen) await this.redis.close();
  }

  async signIn(request: Request, userId: number) {
    const previousUserId = request.session?.userId;
    const previousSid = request.sessionID;

    await this.finish((done) => request.session.regenerate(done));
    request.session.userId = userId;
    try {
      await this.finish((done) => request.session.save(done));
    } catch (error) {
      delete request.session.userId;
      throw error;
    }

    if (previousUserId !== undefined && previousSid) {
      await this.untrackSession(previousUserId, previousSid);
    }
    await this.trackSession(userId, request.sessionID);
  }

  async signOut(request: Request, response: Response) {
    const userId = request.session?.userId;
    const sid = request.sessionID;

    await this.finish((done) => request.session.destroy(done));
    if (userId !== undefined && sid) {
      await this.untrackSession(userId, sid);
    }
    response.clearCookie(COOKIE_NAME, this.cookie);
  }

  async revokeOtherSessions(userId: number, currentSessionId: string) {
    const key = this.userSessionsKey(userId);
    const sids = await this.redis.sMembers(key);
    const others = sids.filter((sid) => sid !== currentSessionId);
    if (!others.length) return;

    await this.redis.del(others.map((sid) => `${SESSION_PREFIX}${sid}`));
    await this.redis.sRem(key, others);
  }

  async revokeAllSessions(userId: number) {
    const key = this.userSessionsKey(userId);
    const sids = await this.redis.sMembers(key);
    const keysToDelete = [
      key,
      ...sids.map((sid) => `${SESSION_PREFIX}${sid}`),
    ];
    await this.redis.del(keysToDelete);
  }

  async startOAuth(request: Request, state: string, attempt: OAuthAttempt) {
    if (request.session.userId === undefined && !request.session.oauthStarted) {
      request.session.oauthStarted = true;
      await this.finish((done) => request.session.save(done));
    }
    await this.redis.set(
      this.oauthKey(request, state),
      JSON.stringify(attempt),
      {
        expiration: { type: 'EX', value: OAUTH_ATTEMPT_SECONDS },
      },
    );
  }

  async consumeOAuth(
    request: Request,
    state: string,
  ): Promise<OAuthAttempt | undefined> {
    const attempt = await this.redis.getDel(this.oauthKey(request, state));
    return attempt ? (JSON.parse(attempt) as OAuthAttempt) : undefined;
  }

  async limit(action: string, ip: string, max: number) {
    const key = `quiz:auth-limit:${action}:${ip}`;
    const [count] = await this.redis
      .multi()
      .incr(key)
      .expire(key, 60, 'NX')
      .exec();
    if (Number(count) > max) {
      throw new HttpException(
        'Слишком много попыток. Повторите позже.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private oauthKey(request: Request, state: string) {
    return `quiz:oauth:${request.sessionID}:${state}`;
  }

  private userSessionsKey(userId: number) {
    return `quiz:user-sessions:${userId}`;
  }

  private async trackSession(userId: number, sessionId: string) {
    try {
      const key = this.userSessionsKey(userId);
      await this.redis.sAdd(key, sessionId);
      await this.redis.expire(key, SESSION_LIFETIME_SECONDS);
    } catch (error) {
      this.logger.warn(
        `Failed to track session: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async untrackSession(userId: number, sessionId: string) {
    try {
      await this.redis.sRem(this.userSessionsKey(userId), sessionId);
    } catch (error) {
      this.logger.warn(
        `Failed to untrack session: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private finish(
    action: (done: (error?: unknown) => void) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      action((error) => {
        if (error) {
          this.logger.error('Session storage operation failed');
          reject(
            new ServiceUnavailableException('Хранилище сессий недоступно.'),
          );
        } else {
          resolve();
        }
      });
    });
  }
}
