import { describe, it, expect } from 'vitest';
import {
  CSRF_COOKIE_NAME,
  CSRF_FORM_FIELD,
  CSRF_HEADER,
} from '../src/csrf';
import {
  generateCsrfToken,
  ensureCsrfToken,
  verifyCsrfFromRequest,
} from '../src/csrf-server';
import { createCookies } from '../src/cookies';

describe('generateCsrfToken', () => {
  it('returns a base64url string of at least 32 characters', () => {
    const token = generateCsrfToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    // 32 bytes → 43 base64url chars (no padding).
    expect(token.length).toBeGreaterThanOrEqual(32);
  });

  it('returns a different value on each call', () => {
    const a = generateCsrfToken();
    const b = generateCsrfToken();
    expect(a).not.toBe(b);
  });
});

describe('ensureCsrfToken', () => {
  it('mints a fresh token and queues a Set-Cookie when the cookie is missing', () => {
    const cookies = createCookies(null);
    const token = ensureCsrfToken(cookies);
    expect(token).toBeTruthy();

    const [setCookie] = cookies.outgoing();
    expect(setCookie).toBeDefined();
    expect(setCookie).toContain(`${CSRF_COOKIE_NAME}=${token}.`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
  });

  it('returns an existing signed cookie value without re-issuing', () => {
    const outgoing = createCookies(null);
    const existing = ensureCsrfToken(outgoing);
    const inbound = createCookies(cookieNameValuePair(outgoing.outgoing()[0]!));
    const token = ensureCsrfToken(inbound);
    expect(token).toBe(existing);
    expect(inbound.outgoing()).toHaveLength(0);
  });

  it('regenerates attacker-chosen unsigned cookie values', () => {
    const existing = 'a'.repeat(32);
    const cookies = createCookies(`${CSRF_COOKIE_NAME}=${existing}`);
    const token = ensureCsrfToken(cookies);
    expect(token).not.toBe(existing);
    expect(cookies.outgoing()).toHaveLength(1);
  });

  it('regenerates when the stored value is too short to be a real token', () => {
    const cookies = createCookies(`${CSRF_COOKIE_NAME}=oops`);
    const token = ensureCsrfToken(cookies);
    expect(token).not.toBe('oops');
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(cookies.outgoing()).toHaveLength(1);
  });

  it('respects a custom cookie name', () => {
    const cookies = createCookies(null);
    const token = ensureCsrfToken(cookies, { cookieName: 'my_csrf' });
    const [setCookie] = cookies.outgoing();
    expect(setCookie).toContain(`my_csrf=${token}.`);
  });

  it('merges caller-supplied cookie options over the defaults', () => {
    const cookies = createCookies(null);
    ensureCsrfToken(cookies, { cookie: { secure: true, sameSite: 'strict' } });
    const [setCookie] = cookies.outgoing();
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Strict');
    // HttpOnly stays as a default since caller didn't override it.
    expect(setCookie).toContain('HttpOnly');
  });
});

describe('verifyCsrfFromRequest', () => {
  function formRequest(body: string): Request {
    return new Request('http://x/post', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
  }

  function signedCookie(): { token: string; header: string } {
    const cookies = createCookies(null);
    const token = ensureCsrfToken(cookies);
    return { token, header: cookieNameValuePair(cookies.outgoing()[0]!) };
  }

  it('returns true when header token matches the cookie', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: { [CSRF_HEADER]: token },
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(true);
  });

  it('returns true when form field token matches the cookie', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    const body = `${CSRF_FORM_FIELD}=${token}&name=ada`;
    expect(await verifyCsrfFromRequest(formRequest(body), cookies)).toBe(true);
  });

  it('returns false when the cookie is missing entirely', async () => {
    const token = 'b'.repeat(32);
    const cookies = createCookies(null);
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: { [CSRF_HEADER]: token },
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(false);
  });

  it('returns false when the header token does not match', async () => {
    const { header } = signedCookie();
    const cookies = createCookies(header);
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: { [CSRF_HEADER]: 'c'.repeat(32) },
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(false);
  });

  it('returns false when neither header nor form field is supplied', async () => {
    const { header } = signedCookie();
    const cookies = createCookies(header);
    const body = 'name=ada';
    expect(await verifyCsrfFromRequest(formRequest(body), cookies)).toBe(false);
  });

  it('prefers header over form field (avoids touching the body)', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    // Header matches cookie; form field would *not* — header must win.
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        [CSRF_HEADER]: token,
      },
      body: `${CSRF_FORM_FIELD}=wrong-value`,
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(true);
    // Body wasn't consumed — the action can still read formData.
    const form = await req.formData();
    expect(form.get(CSRF_FORM_FIELD)).toBe('wrong-value');
  });

  it('leaves the request body readable after verifying via form field', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    const body = `${CSRF_FORM_FIELD}=${token}&name=ada`;
    const req = formRequest(body);
    await verifyCsrfFromRequest(req, cookies);
    const form = await req.formData();
    expect(form.get('name')).toBe('ada');
  });

  it('returns false for a non-form content type without a header', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ _csrf: token }),
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(false);
  });

  it('differentiates same-length mismatched tokens (constant-time)', async () => {
    const { token, header } = signedCookie();
    const cookies = createCookies(header);
    const mismatch = `${token[0] === 'a' ? 'b' : 'a'}${token.slice(1)}`;
    const req = new Request('http://x/post', {
      method: 'POST',
      headers: { [CSRF_HEADER]: mismatch },
    });
    expect(await verifyCsrfFromRequest(req, cookies)).toBe(false);
  });
});

function cookieNameValuePair(setCookie: string): string {
  return setCookie.split(';')[0]!;
}

describe('CSRF signing secret', () => {
  function issue(options: { secret?: string } = {}) {
    const cookies = createCookies(null);
    const token = ensureCsrfToken(cookies, options);
    // `name=value; Path=/; ...` → echo it back as a request Cookie header.
    const cookieHeader = cookies.outgoing()[0]!.split(';')[0]!;
    return { token, cookieHeader };
  }

  function submit(token: string, cookieHeader: string): Request {
    return new Request('https://example.test/form', {
      method: 'POST',
      headers: { [CSRF_HEADER]: token, cookie: cookieHeader },
    });
  }

  it('verifies a token issued by another instance sharing the secret', async () => {
    const { token, cookieHeader } = issue({ secret: 'shared' });
    const ok = await verifyCsrfFromRequest(
      submit(token, cookieHeader),
      createCookies(cookieHeader),
      { secret: 'shared' },
    );
    expect(ok).toBe(true);
  });

  it('rejects a token signed with a different secret', async () => {
    const { token, cookieHeader } = issue({ secret: 'one' });
    const ok = await verifyCsrfFromRequest(
      submit(token, cookieHeader),
      createCookies(cookieHeader),
      { secret: 'two' },
    );
    expect(ok).toBe(false);
  });

  it('reads MIKATA_CSRF_SECRET when no option is passed', async () => {
    const prev = process.env.MIKATA_CSRF_SECRET;
    process.env.MIKATA_CSRF_SECRET = 'from-env';
    try {
      const { token, cookieHeader } = issue();
      const ok = await verifyCsrfFromRequest(
        submit(token, cookieHeader),
        createCookies(cookieHeader),
        { secret: 'from-env' },
      );
      expect(ok).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.MIKATA_CSRF_SECRET;
      else process.env.MIKATA_CSRF_SECRET = prev;
    }
  });
});
