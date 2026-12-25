/**
 * Server-side CSRF helpers — token minting + verification.
 *
 * Split from `csrf.ts` so the browser bundle of `<Form>` doesn't pull
 * in `node:crypto`. Importers here are server-only: `server.ts` and
 * user code that wants to guard a custom route.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Cookies, CookieOptions } from './cookies';
import {
  CSRF_COOKIE_NAME,
  CSRF_FORM_FIELD,
  CSRF_HEADER,
  type CsrfTokenOptions,
} from './csrf';

/**
 * Generate a fresh 32-byte random token, base64url-encoded. `randomBytes`
 * is cryptographically strong; 32 bytes gives 256 bits of entropy, well
 * past any practical guess attack.
 */
export function generateCsrfToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Fallback signing key when neither `options.secret` nor
 * `MIKATA_CSRF_SECRET` is set. Only valid while every request hits this
 * one process, so production gets a one-time warning.
 */
let processSecret: Buffer | null = null;
let warnedProcessSecret = false;

function resolveSigningSecret(options: CsrfTokenOptions): string | Buffer {
  if (options.secret) return options.secret;
  const env =
    typeof process !== 'undefined' ? process.env?.MIKATA_CSRF_SECRET : undefined;
  if (env) return env;
  if (
    !warnedProcessSecret &&
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    warnedProcessSecret = true;
    console.warn(
      '[mikata/kit] No CSRF secret configured; using a per-process random key. ' +
        'Form submissions will fail with 403 after a restart or when served by ' +
        'more than one instance. Set MIKATA_CSRF_SECRET (or the `csrf.secret` option).',
    );
  }
  return (processSecret ??= randomBytes(32));
}

/**
 * Read the CSRF token from the request cookies, or mint + queue a new
 * one if the cookie is missing. Returns the token so the render tree
 * can embed it.
 *
 * Tokens are *not* rotated per request. Rotation would race with any
 * form currently displayed in another tab: submit from the stale tab
 * would fail verification. A single stable per-session token keeps the
 * UX simple while the `HttpOnly` + `SameSite=Lax` cookie flags carry
 * the security weight.
 */
export function ensureCsrfToken(
  cookies: Cookies,
  options: CsrfTokenOptions = {},
): string {
  const name = options.cookieName ?? CSRF_COOKIE_NAME;
  const secret = resolveSigningSecret(options);
  const existing = cookies.get(name);
  const verified = existing ? verifySignedToken(existing, secret) : null;
  if (verified) return verified;

  const token = generateCsrfToken();
  const cookieOptions: CookieOptions = {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    ...options.cookie,
  };
  cookies.set(name, signToken(token, secret), cookieOptions);
  return token;
}

/**
 * Verify a request's CSRF token against the cookie. Returns `true` only
 * when the cookie's signature is valid and its token equals the submitted
 * one. Header wins over form field when both are supplied — it's the path
 * enhanced submit uses and avoids reading the request body when not needed.
 *
 * When verification needs the body, the request is cloned first so the
 * caller's `request.formData()` still works in the route action.
 */
export async function verifyCsrfFromRequest(
  request: Request,
  cookies: Cookies,
  options: CsrfTokenOptions = {},
): Promise<boolean> {
  const name = options.cookieName ?? CSRF_COOKIE_NAME;
  const raw = cookies.get(name);
  const expected = raw ? verifySignedToken(raw, resolveSigningSecret(options)) : null;
  if (!expected) return false;

  const submitted = await extractSubmittedToken(request);
  if (!submitted) return false;

  return safeCompare(expected, submitted);
}

async function extractSubmittedToken(
  request: Request,
): Promise<string | null> {
  const headerToken = request.headers.get(CSRF_HEADER);
  if (headerToken) return headerToken;

  const contentType = request.headers.get('content-type') ?? '';
  const isForm =
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data');
  if (!isForm) return null;

  try {
    // Clone so the action can still read `request.formData()` itself —
    // Request bodies are single-use streams.
    const clone = request.clone();
    const form = await clone.formData();
    const value = form.get(CSRF_FORM_FIELD);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Constant-time string comparison. Length check first (cheap), then
 * `timingSafeEqual` on equal-length buffers. Wrapping in try/catch
 * handles exotic inputs that `Buffer.from` might choke on.
 */
function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    return false;
  }
}

function signToken(token: string, secret: string | Buffer): string {
  return `${token}.${createHmac('sha256', secret).update(token).digest('base64url')}`;
}

function verifySignedToken(value: string, secret: string | Buffer): string | null {
  const dot = value.lastIndexOf('.');
  if (dot <= 0) return null;
  const token = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  return safeCompare(signToken(token, secret).slice(dot + 1), sig) ? token : null;
}
