import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const DEFAULT_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// An empty secret is allowed at boot: every bot check then fails closed (DR-040, BRIEF-101 P-3).
const TurnstileEnvSchema = z.object({
  TURNSTILE_SECRET_KEY: z.string(),
  TURNSTILE_VERIFY_URL: z.url(),
});

function parseTurnstileEnv(source: Record<string, unknown>) {
  const secret = source.TURNSTILE_SECRET_KEY;
  const url = source.TURNSTILE_VERIFY_URL;
  const result = TurnstileEnvSchema.safeParse({
    TURNSTILE_SECRET_KEY: typeof secret === 'string' ? secret : '',
    TURNSTILE_VERIFY_URL: typeof url === 'string' && url.length > 0 ? url : DEFAULT_VERIFY_URL,
  });
  if (!result.success) {
    throw new Error(`Validate turnstile config error: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const turnstileConfiguration = registerAs('turnstile', () => {
  const env = parseTurnstileEnv(process.env);
  return {
    secretKey: env.TURNSTILE_SECRET_KEY,
    verifyUrl: env.TURNSTILE_VERIFY_URL,
  };
});

export default turnstileConfiguration;
