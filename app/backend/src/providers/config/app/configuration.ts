import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const AppEnvSchema = z.object({
  NODE_ENV: z.enum(['local', 'test', 'production']),
  PORT: z.coerce.number().int().positive(),
  FRONTEND_URL: z.string().min(1),
  DEMO_LOGIN_ENABLED: z.enum(['true', 'false']),
});

function parseAppEnv(source: Record<string, unknown>) {
  const result = AppEnvSchema.safeParse({
    NODE_ENV: source.NODE_ENV,
    PORT: source.PORT === undefined || source.PORT === '' ? 3011 : source.PORT,
    FRONTEND_URL: source.FRONTEND_URL,
    DEMO_LOGIN_ENABLED:
      source.DEMO_LOGIN_ENABLED === undefined ||
      source.DEMO_LOGIN_ENABLED === ''
        ? 'false'
        : source.DEMO_LOGIN_ENABLED,
  });
  if (!result.success) {
    throw new Error(
      `Validate app config error: ${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

export const appConfiguration = registerAs('app', () => {
  const env = parseAppEnv(process.env);
  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    frontendUrl: env.FRONTEND_URL,
    demoLoginEnabled: env.DEMO_LOGIN_ENABLED === 'true',
  };
});

export default appConfiguration;
