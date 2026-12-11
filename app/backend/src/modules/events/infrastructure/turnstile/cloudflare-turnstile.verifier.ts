import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { TurnstileConfigService } from '../../../../providers/config/turnstile/config.service.js';
import { ITurnstileVerifier } from '../../domain/ports/turnstile-verifier.port.js';

const VERIFY_TIMEOUT_MS = 3000;

// Only the fields we act on; the rest of Cloudflare's body is never kept or logged (P-3).
const SiteverifySchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).optional(),
});

/**
 * Cloudflare siteverify (DR-040 A, BRIEF-101 P-3). Fails closed: anything but `success: true` — a "no",
 * a non-200, a 3 s timeout, a network error, an unreadable body or an empty secret — is false. Never throws.
 */
@Injectable()
export class CloudflareTurnstileVerifier implements ITurnstileVerifier {
  private readonly logger = new Logger(CloudflareTurnstileVerifier.name);

  public constructor(private readonly config: TurnstileConfigService) {}

  public async verify(token: string, ip: string): Promise<boolean> {
    const secret = this.config.secretKey;
    if (secret.length === 0) return this.refuse('secret not configured');
    try {
      const response = await fetch(this.config.verifyUrl, {
        method: 'POST',
        body: this.formBody(secret, token, ip),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });
      return await this.read(response);
    } catch (error) {
      return this.refuse(error instanceof Error ? error.name : 'request failed');
    }
  }

  private formBody(secret: string, token: string, ip: string): URLSearchParams {
    return new URLSearchParams({ secret, response: token, remoteip: ip });
  }

  private async read(response: Response): Promise<boolean> {
    if (response.status !== 200) return this.refuse(`status ${response.status}`);
    const parsed = SiteverifySchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return this.refuse('unreadable body');
    if (parsed.data.success) return true;
    return this.refuse((parsed.data['error-codes'] ?? []).join(',') || 'no error codes');
  }

  private refuse(reason: string): false {
    this.logger.warn(`turnstile.failed reason=${reason}`);
    return false;
  }
}
