import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TurnstileConfigService {
  public constructor(private readonly configService: ConfigService) {}

  /** Empty when not configured: the verifier then fails every check (fail closed). */
  public get secretKey(): string {
    return this.configService.getOrThrow('turnstile.secretKey');
  }

  public get verifyUrl(): string {
    return this.configService.getOrThrow('turnstile.verifyUrl');
  }
}
