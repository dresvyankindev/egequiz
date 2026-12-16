import { Injectable } from '@nestjs/common';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function httpUrl(value: string, name: string): URL {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(`${name} must be an HTTP(S) URL without credentials`);
  }
  return url;
}

function origin(value: string, name: string): URL {
  const url = httpUrl(value, name);
  if (url.href !== `${url.origin}/`) {
    throw new Error(`${name} must contain only an origin`);
  }
  return url;
}

@Injectable()
export class AuthConfig {
  readonly redisUrl = required('REDIS_URL');
  readonly cookieSecret = required('COOKIE_SECRET');
  readonly api = origin(required('PUBLIC_API_URL'), 'PUBLIC_API_URL');
  readonly frontend = origin(required('FRONTEND_URL'), 'FRONTEND_URL');
  readonly successUrl = httpUrl(
    process.env.AUTH_SUCCESS_URL || this.frontend.href,
    'AUTH_SUCCESS_URL',
  );
  readonly cookieSameSite = process.env.AUTH_COOKIE_SAME_SITE || 'lax';
  readonly cookieDomain = process.env.AUTH_COOKIE_DOMAIN?.trim() || undefined;
  readonly secureCookie = this.api.protocol === 'https:';
  readonly trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);

  constructor() {
    if (Buffer.byteLength(this.cookieSecret) < 32) {
      throw new Error('COOKIE_SECRET must be at least 32 bytes');
    }
    if (
      this.successUrl.origin !== this.frontend.origin ||
      this.successUrl.hash
    ) {
      throw new Error(
        'AUTH_SUCCESS_URL must be on FRONTEND_URL and have no fragment',
      );
    }
    if (this.cookieSameSite !== 'lax' && this.cookieSameSite !== 'none') {
      throw new Error('AUTH_COOKIE_SAME_SITE must be lax or none');
    }
    if (this.cookieSameSite === 'none' && !this.secureCookie) {
      throw new Error(
        'AUTH_COOKIE_SAME_SITE=none requires an HTTPS PUBLIC_API_URL',
      );
    }
    if (
      process.env.NODE_ENV === 'production' &&
      (!this.secureCookie || this.frontend.protocol !== 'https:')
    ) {
      throw new Error('Authentication requires HTTPS in production');
    }
    if (!Number.isSafeInteger(this.trustProxyHops) || this.trustProxyHops < 0) {
      throw new Error('TRUST_PROXY_HOPS must be a nonnegative integer');
    }
    if (this.cookieDomain) {
      const normalized = this.cookieDomain.replace(/^\./, '').toLowerCase();
      const apiHost = this.api.hostname.toLowerCase();
      const feHost = this.frontend.hostname.toLowerCase();
      const matches = (host: string) =>
        host === normalized || host.endsWith(`.${normalized}`);
      if (!normalized || !matches(apiHost) || !matches(feHost)) {
        throw new Error(
          'AUTH_COOKIE_DOMAIN must cover both PUBLIC_API_URL and FRONTEND_URL',
        );
      }
    }
  }

  get sameSite(): 'lax' | 'none' {
    return this.cookieSameSite === 'none' ? 'none' : 'lax';
  }
}
