import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Payment } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { verifySlip } from '../lib/api/payments';
import { getVisit } from '../lib/api/visits';
import { CAPTURE_FAILED, slipOutcomeForCode, type SlipOutcome } from '../lib/payments/slip-copy';
import { TABLES_KEY } from './useTables';
import { visitKey } from './useVisit';

export type SlipBody = { payload: string } | { image: string };
export type SlipMode = 'qr' | 'photo';
export type SlipPhase =
  | { kind: 'scanning' }
  | { kind: 'checking'; source: SlipMode }
  | { kind: 'result'; outcome: SlipOutcome }
  | { kind: 'done'; part: Payment };

/** The part, if the server already confirmed it by slip (the 200 was lost on the way back — F5 / Q-409). */
async function confirmedBySlip(visitId: string, paymentId: string): Promise<Payment | null> {
  try {
    const visit = await getVisit(visitId);
    const part = visit.payments.flatMap((attempt) => attempt.parts).find((item) => item.id === paymentId);
    return part?.status === 'completed' && part.confirmedVia === 'slip_verify' ? part : null;
  } catch {
    // the re-read failed too: show the "already paid or cancelled — see the POS" row, never a guess
    return null;
  }
}

/**
 * One slip check at a time: the first QR read takes `lock` (same tick, a ref — the camera fires several reads
 * before React re-renders) and only "สแกนใหม่" / "ลองใหม่" release it. Slip bodies are never logged or kept
 * beyond the retry of the same attempt.
 */
export function useSlipScanner(paymentId: string, visitId: string) {
  const queryClient = useQueryClient();
  const lock = useRef(false);
  const lastBody = useRef<SlipBody | null>(null);
  const [phase, setPhase] = useState<SlipPhase>({ kind: 'scanning' });
  const [mode, setMode] = useState<SlipMode>('qr');

  const finish = (part: Payment) => {
    void queryClient.invalidateQueries({ queryKey: visitKey(visitId) });
    void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    setPhase({ kind: 'done', part });
  };

  const send = async (body: SlipBody) => {
    if (lock.current) return;
    lock.current = true;
    lastBody.current = body;
    setPhase({ kind: 'checking', source: 'payload' in body ? 'qr' : 'photo' });
    try {
      const part = await verifySlip(paymentId, body);
      if (part.status === 'completed') return finish(part);
      setPhase({ kind: 'result', outcome: slipOutcomeForCode('INVALID_STATE_TRANSITION') });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'NETWORK_ERROR';
      const recovered = code === 'INVALID_STATE_TRANSITION' ? await confirmedBySlip(visitId, paymentId) : null;
      if (recovered) return finish(recovered);
      const outcome = slipOutcomeForCode(code);
      if (outcome.refetchTables) void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
      setPhase({ kind: 'result', outcome });
    }
  };

  const release = () => {
    lock.current = false;
    setPhase({ kind: 'scanning' });
  };
  const retry = () => {
    const body = lastBody.current;
    lock.current = false;
    if (body) void send(body);
  };
  const captureFailed = () => {
    lock.current = true;
    setPhase({ kind: 'result', outcome: CAPTURE_FAILED });
  };

  return { phase, mode, setMode, send, release, retry, captureFailed, checking: phase.kind === 'checking' };
}
