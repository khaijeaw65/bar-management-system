import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Payment } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { verifySlip } from '../lib/api/payments';
import { getVisit } from '../lib/api/visits';
import { CAPTURE_FAILED, slipOutcomeForCode, type SlipOutcome } from '../lib/payments/slip-copy';
import { PERMISSIONS_KEY } from './useMyPermissions';
import { TABLES_KEY } from './useTables';
import { visitKey } from './useVisit';

export type SlipBody = { payload: string } | { image: string };
export type SlipMode = 'qr' | 'photo';
export type SlipPhase =
  | { kind: 'scanning' }
  | { kind: 'checking'; source: SlipMode }
  | { kind: 'result'; outcome: SlipOutcome }
  | { kind: 'done'; part: Payment };

/**
 * The part, if the server already confirmed it by slip (the 200 was lost on the way back — F5 / Q-409).
 * A failed re-read rejects: the caller shows the network row, never a guess.
 */
async function confirmedBySlip(visitId: string, paymentId: string): Promise<Payment | null> {
  const visit = await getVisit(visitId);
  const part = visit.payments.flatMap((attempt) => attempt.parts).find((item) => item.id === paymentId);
  return part?.status === 'completed' && part.confirmedVia === 'slip_verify' ? part : null;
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
    lastBody.current = null;
    void queryClient.invalidateQueries({ queryKey: visitKey(visitId) });
    void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    setPhase({ kind: 'done', part });
  };

  const show = (code: string) => {
    const outcome = slipOutcomeForCode(code);
    if (outcome.refetchTables) void queryClient.invalidateQueries({ queryKey: TABLES_KEY });
    if (outcome.refetchPermissions) void queryClient.invalidateQueries({ queryKey: PERMISSIONS_KEY });
    setPhase({ kind: 'result', outcome });
  };

  // Q-409: re-read once; a failed re-read is the network row, whose "ลองอีกครั้ง" resends the same body.
  const settleLostResponse = async () => {
    let recovered: Payment | null;
    try {
      recovered = await confirmedBySlip(visitId, paymentId);
    } catch {
      return show('NETWORK_ERROR');
    }
    if (recovered) return finish(recovered);
    show('INVALID_STATE_TRANSITION');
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
      if (code === 'INVALID_STATE_TRANSITION') return settleLostResponse();
      show(code);
    }
  };

  const release = () => {
    lock.current = false;
    lastBody.current = null;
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
