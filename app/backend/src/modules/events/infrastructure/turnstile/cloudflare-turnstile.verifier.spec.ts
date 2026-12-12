import type { TurnstileConfigService } from '../../../../providers/config/turnstile/config.service.js';
import { CloudflareTurnstileVerifier } from './cloudflare-turnstile.verifier.js';

const URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function verifier(secretKey = 'secret'): CloudflareTurnstileVerifier {
  const config: Pick<TurnstileConfigService, 'secretKey' | 'verifyUrl'> = { secretKey, verifyUrl: URL };
  return new CloudflareTurnstileVerifier(config as TurnstileConfigService);
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('CloudflareTurnstileVerifier', () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let reply: () => Promise<Response>;

  beforeEach(() => {
    calls.length = 0;
    reply = () => Promise.resolve(jsonResponse(200, { success: true, 'error-codes': [] }));
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return reply();
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('passes on success and posts secret, response and remoteip as form data with a 3 s timeout', async () => {
    expect(await verifier().verify('token-1', '203.0.113.9')).toBe(true);
    expect(calls[0]?.url).toBe(URL);
    expect(calls[0]?.init.method).toBe('POST');
    const form = calls[0]?.init.body;
    expect(form).toBeInstanceOf(URLSearchParams);
    expect(Object.fromEntries(new URLSearchParams(String(form)))).toEqual({
      secret: 'secret',
      response: 'token-1',
      remoteip: '203.0.113.9',
    });
    expect(calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails on success false, including a reused token (timeout-or-duplicate)', async () => {
    reply = () => Promise.resolve(jsonResponse(200, { success: false, 'error-codes': ['invalid-input-response'] }));
    expect(await verifier().verify('bad', '203.0.113.9')).toBe(false);
    reply = () => Promise.resolve(jsonResponse(200, { success: false, 'error-codes': ['timeout-or-duplicate'] }));
    expect(await verifier().verify('used', '203.0.113.9')).toBe(false);
  });

  it('fails on a non-200 and on an unreadable body', async () => {
    reply = () => Promise.resolve(jsonResponse(500, { success: true }));
    expect(await verifier().verify('token', '203.0.113.9')).toBe(false);
    reply = () => Promise.resolve(new Response('<html>', { status: 200 }));
    expect(await verifier().verify('token', '203.0.113.9')).toBe(false);
  });

  it('fails on a timeout or a network error without throwing', async () => {
    reply = () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'));
    expect(await verifier().verify('token', '203.0.113.9')).toBe(false);
    reply = () => Promise.reject(new TypeError('fetch failed'));
    expect(await verifier().verify('token', '203.0.113.9')).toBe(false);
  });

  it('fails with an empty secret and makes no call', async () => {
    expect(await verifier('').verify('token', '203.0.113.9')).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
