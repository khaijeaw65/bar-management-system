import type { SlipCheck } from '../../payment/domain/ports/slip-verifier.port.js';

/** One public slip call as the controller hands it over (BRIEF-142 P-1): the body parsed, the hold id a uuid. */
export interface ITicketSlipCommand {
  holdId: string;
  slip: SlipCheck;
  ip: string;
}
