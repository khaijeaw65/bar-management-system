import { Injectable } from '@nestjs/common';
import { DomainException } from '../../../../common/domain-exception.js';
import { promptPayPayload } from '../../../payment/application/promptpay-payload.js';
import { VenueSettingsService } from '../../../venue/application/venue-settings.service.js';
import type { VenuePaymentAccount } from '../../../venue/domain/venue.repository.js';
import { IPromptPayQr, type IReadyPromptPay } from '../../domain/ports/promptpay-qr.port.js';

/** Reads the venue payment account under `FOR SHARE` and builds an amount-locked PromptPay QR (BRIEF-105 P-2, P-6). */
@Injectable()
export class PromptPayQrAdapter implements IPromptPayQr {
  public constructor(private readonly venueSettingsService: VenueSettingsService) {}

  public async payloadFor(amount: string): Promise<string> {
    const account = await this.venueSettingsService.lockedPaymentAccount();
    const destination = this.requirePromptPay(account);
    return promptPayPayload(destination.id, destination.idType, amount);
  }

  private requirePromptPay(account: VenuePaymentAccount): IReadyPromptPay {
    if (account.paymentMode === 'gateway') {
      throw new DomainException('PAYMENT_MODE_UNAVAILABLE', 'โหมดการชำระเงินนี้ยังไม่พร้อม', 409);
    }
    if (!account.promptpayId || !account.promptpayIdType) {
      throw new DomainException('PROMPTPAY_NOT_SET', 'ยังไม่ได้ตั้งพร้อมเพย์', 409);
    }
    return { id: account.promptpayId, idType: account.promptpayIdType };
  }
}
