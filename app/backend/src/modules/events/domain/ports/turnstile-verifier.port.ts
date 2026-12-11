/**
 * Cloudflare Turnstile bot check (DR-040 A, BRIEF-101 P-3). True only on a confirmed pass; every failure
 * (a "no", a timeout, a network error, an empty secret) resolves false — the adapter never throws.
 */
export abstract class ITurnstileVerifier {
  public abstract verify(token: string, ip: string): Promise<boolean>;
}
