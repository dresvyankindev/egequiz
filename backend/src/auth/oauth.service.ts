import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { AuthConfig } from './auth.config.js';
import { SessionService } from './session.service.js';

const OAUTH_NAME_MAX = 32;

const providers = {
  google: {
    accountProvider: 'GOOGLE',
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    keys: createRemoteJWKSet(
      new URL('https://www.googleapis.com/oauth2/v3/certs'),
    ),
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  },
  yandex: {
    accountProvider: 'YANDEX',
    authorizationUrl: 'https://oauth.yandex.ru/authorize',
    tokenUrl: 'https://oauth.yandex.ru/token',
    userInfoUrl: 'https://login.yandex.ru/info?format=json',
  },
} as const;

type Provider = keyof typeof providers;

export interface OAuthIdentity {
  provider: (typeof providers)[Provider]['accountProvider'];
  subject: string;
  firstName: string;
  lastName: string | null;
}

function trimName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return Array.from(trimmed).slice(0, OAUTH_NAME_MAX).join('');
}

function extractNames(
  given: unknown,
  family: unknown,
  fallbacks: unknown[],
  defaultFirstName: string,
): { firstName: string; lastName: string | null } {
  const givenName = trimName(given);
  const familyName = trimName(family);
  const rawName = fallbacks.find(
    (value): value is string =>
      typeof value === 'string' && Boolean(value.trim()),
  );
  const parts = rawName ? rawName.trim().split(/\s+/) : [];
  const firstName =
    givenName ||
    trimName(parts[0]) ||
    defaultFirstName;
  const lastName =
    familyName ||
    (parts.length > 1 ? trimName(parts.slice(1).join(' ')) ?? null : null);

  return { firstName, lastName };
}

@Injectable()
export class OAuthService {
  constructor(
    private readonly config: AuthConfig,
    private readonly sessions: SessionService,
  ) {}

  async authorize(request: Request, providerName: string): Promise<string> {
    const provider = this.provider(providerName);
    const { clientId, redirectUri } = this.credentials(provider);
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const nonce =
      provider === 'google' ? randomBytes(32).toString('base64url') : undefined;

    await this.sessions.limit('oauth-start', request.ip ?? 'unknown', 30);
    await this.sessions.startOAuth(request, state, {
      provider,
      verifier,
      nonce,
    });

    const url = new URL(providers[provider].authorizationUrl);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    if (provider === 'google') {
      params.set('scope', 'openid profile');
    }
    if (nonce) params.set('nonce', nonce);
    url.search = params.toString();
    return url.href;
  }

  async identify(
    request: Request,
    providerName: string,
  ): Promise<OAuthIdentity> {
    const provider = this.provider(providerName);
    const { clientId, clientSecret, redirectUri } = this.credentials(provider);
    const { state, code, iss, error } = request.query;

    if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(state)) {
      throw new BadRequestException('Недействительный запрос OAuth.');
    }
    const attempt = await this.sessions.consumeOAuth(request, state);
    if (!attempt || attempt.provider !== provider) {
      throw new BadRequestException('Запрос OAuth истёк или недействителен.');
    }
    if (error !== undefined) {
      throw new UnauthorizedException('Вход через провайдера не завершён.');
    }
    if (
      typeof code !== 'string' ||
      !code ||
      code.length > 4096 ||
      (provider === 'google' &&
        iss !== undefined &&
        !providers.google.issuers.some((issuer) => issuer === iss))
    ) {
      throw new BadRequestException('Недействительный ответ OAuth.');
    }

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: attempt.verifier,
    });
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (provider === 'yandex') {
      headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    } else {
      body.set('client_secret', clientSecret);
    }

    const tokenData = await this.exchange(
      providers[provider].tokenUrl,
      body,
      headers,
    );

    if (provider === 'yandex') {
      return this.identifyYandex(tokenData);
    }

    return this.identifyGoogle(tokenData, clientId, attempt.nonce);
  }

  private async identifyGoogle(
    tokenData: Record<string, unknown>,
    clientId: string,
    expectedNonce: string | undefined,
  ): Promise<OAuthIdentity> {
    if (
      typeof tokenData.id_token !== 'string' ||
      tokenData.id_token.length > 16384
    ) {
      throw new UnauthorizedException('Недействительный ответ провайдера.');
    }

    const claims = await this.verifyGoogleIdToken(tokenData.id_token, clientId);
    if (
      typeof claims.sub !== 'string' ||
      !claims.sub.trim() ||
      claims.sub.length > 255 ||
      !expectedNonce ||
      claims.nonce !== expectedNonce ||
      (claims.azp !== undefined && claims.azp !== clientId) ||
      (Array.isArray(claims.aud) &&
        claims.aud.length > 1 &&
        claims.azp !== clientId)
    ) {
      throw new UnauthorizedException('Недействительный ID-токен.');
    }

    const { firstName, lastName } = extractNames(
      claims.given_name,
      claims.family_name,
      [claims.name, claims.preferred_username],
      'Google',
    );

    return {
      provider: providers.google.accountProvider,
      subject: claims.sub,
      firstName,
      lastName,
    };
  }

  private async identifyYandex(
    tokenData: Record<string, unknown>,
  ): Promise<OAuthIdentity> {
    if (
      typeof tokenData.access_token !== 'string' ||
      !tokenData.access_token ||
      tokenData.access_token.length > 16384
    ) {
      throw new UnauthorizedException('Недействительный ответ провайдера.');
    }

    const info = await this.fetchJson(providers.yandex.userInfoUrl, {
      method: 'GET',
      headers: {
        Authorization: `OAuth ${tokenData.access_token}`,
        Accept: 'application/json',
      },
    });

    if (
      typeof info.id !== 'string' ||
      !info.id.trim() ||
      info.id.length > 255
    ) {
      throw new UnauthorizedException('Недействительный ответ провайдера.');
    }

    const { firstName, lastName } = extractNames(
      info.first_name,
      info.last_name,
      [info.real_name, info.display_name, info.login],
      'Yandex',
    );

    return {
      provider: providers.yandex.accountProvider,
      subject: info.id.trim(),
      firstName,
      lastName,
    };
  }

  private provider(name: string): Provider {
    if (name === 'google' || name === 'yandex') return name;
    throw new BadRequestException('Неизвестный провайдер входа.');
  }

  private credentials(provider: Provider) {
    const prefix = providers[provider].accountProvider;
    const clientId = process.env[`${prefix}_CLIENT_ID`]?.trim();
    const clientSecret = process.env[`${prefix}_CLIENT_SECRET`]?.trim();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'Вход через этого провайдера не настроен.',
      );
    }
    const redirectUri = new URL(`/auth/${provider}/callback`, this.config.api)
      .href;
    return { clientId, clientSecret, redirectUri };
  }

  private exchange(
    url: string,
    body: URLSearchParams,
    headers: Record<string, string>,
  ) {
    return this.fetchJson(url, { method: 'POST', body, headers });
  }

  private async fetchJson(
    url: string,
    init: Pick<RequestInit, 'method' | 'body' | 'headers'>,
  ): Promise<Record<string, unknown>> {
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new ServiceUnavailableException('Провайдер входа недоступен.');
    }
    if (response.status >= 500 || response.status === 429) {
      throw new ServiceUnavailableException('Провайдер входа недоступен.');
    }
    if (!response.ok)
      throw new UnauthorizedException('Провайдер не подтвердил вход.');

    const data: unknown = await response.json().catch(() => undefined);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new UnauthorizedException('Недействительный ответ провайдера.');
    }
    return data as Record<string, unknown>;
  }

  private async verifyGoogleIdToken(token: string, clientId: string) {
    const { keys, issuers } = providers.google;
    try {
      const { payload } = await jwtVerify(token, keys, {
        algorithms: ['RS256'],
        issuer: [...issuers],
        audience: clientId,
        requiredClaims: ['sub', 'iat', 'exp'],
        maxTokenAge: '10 minutes',
        clockTolerance: 30,
      });
      return payload;
    } catch (error) {
      if (
        error instanceof errors.JWKSTimeout ||
        error instanceof errors.JWKSInvalid ||
        error instanceof TypeError
      ) {
        throw new ServiceUnavailableException('Провайдер входа недоступен.');
      }
      throw new UnauthorizedException('Недействительный ID-токен.');
    }
  }
}
