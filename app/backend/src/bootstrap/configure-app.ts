import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { HttpExceptionFilter } from '../common/filters/http-exception/http-exception.filter.js';
import { TransformResponseInterceptor } from '../common/interceptors/transform-response/transform-response.interceptor.js';
import { setupOpenApi } from '../common/openapi/setup-openapi.js';
import { RedisIoAdapter } from '../modules/notifications/redis-io.adapter.js';
import { AppConfigService } from '../providers/config/app/config.service.js';
import { OpenApiConfigService } from '../providers/config/openapi/config.service.js';
import { RedisService } from '../providers/redis/redis.service.js';

export function configureApp(app: INestApplication): void {
  // 2mb so a decoded image just over 1MB (base64 is ~4/3) still reaches VerifySlipSchema and returns 400.
  (app as NestExpressApplication).useBodyParser('json', { limit: '2mb' });
  // One proxy hop — the ALB (docs/infra.md): request.ip is the address it appended to X-Forwarded-For.
  // Another proxy in front (CloudFront) or a changed X-Forwarded-For mode needs this changed (BRIEF-101 P-6).
  (app as NestExpressApplication).set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  app.use(cookieParser());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformResponseInterceptor());
  attachSocketAdapter(app);
  enableFrontendCors(app);
  enableOpenApi(app);
}

function attachSocketAdapter(app: INestApplication): void {
  const redis = findRedis(app);
  const frontendUrl = findFrontendUrl(app);
  if (!redis || !frontendUrl) return;
  app.useWebSocketAdapter(
    new RedisIoAdapter(
      app,
      redis.client,
      redis.createSubscriber(),
      frontendUrl,
    ),
  );
}

function findFrontendUrl(app: INestApplication): string | undefined {
  try {
    return app.get(AppConfigService).frontendUrl;
  } catch {
    return undefined;
  }
}

function findRedis(app: INestApplication): RedisService | undefined {
  try {
    return app.get(RedisService);
  } catch {
    return undefined;
  }
}

function enableFrontendCors(app: INestApplication): void {
  try {
    const frontendUrl = app.get(AppConfigService).frontendUrl;
    app.enableCors({
      origin: (
        origin: string | undefined,
        callback: (err: Error | null, allow?: boolean) => void,
      ) => {
        if (
          !origin ||
          origin === frontendUrl ||
          (process.env.NODE_ENV !== 'production' &&
            (origin.includes('ngrok') || origin.includes('192.168.')))
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('origin not allowed'));
      },
      credentials: true,
      // A cross-origin browser reads only the headers listed here; the public forms show the 429 wait (P-12).
      exposedHeaders: ['Retry-After'],
    });
  } catch {
    // Controller specs boot without app config. The full app always has it.
  }
}

function enableOpenApi(app: INestApplication): void {
  const openApi = findOpenApiConfig(app);
  if (openApi?.enabled) setupOpenApi(app);
}

function findOpenApiConfig(
  app: INestApplication,
): OpenApiConfigService | undefined {
  // Nest's get() throws when the provider is absent, even with strict: false.
  try {
    return app.get(OpenApiConfigService);
  } catch {
    return undefined;
  }
}
