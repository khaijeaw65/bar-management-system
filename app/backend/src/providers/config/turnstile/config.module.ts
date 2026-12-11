import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import turnstileConfiguration from './configuration.js';
import { TurnstileConfigService } from './config.service.js';

@Module({
  imports: [ConfigModule.forFeature(turnstileConfiguration)],
  providers: [TurnstileConfigService],
  exports: [TurnstileConfigService],
})
export class TurnstileConfigModule {}
