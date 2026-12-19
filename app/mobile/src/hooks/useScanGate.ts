import { useRef } from 'react';

const SAME_TEXT_MS = 3000;

/**
 * De-duplicates camera reads (P-5): one read at a time — busy from `tryStart` until `release` — and after a release
 * the same text is ignored for 3 s (the QR is still in front of the camera).
 */
export function useScanGate() {
  const busy = useRef(false);
  const last = useRef<{ text: string; at: number } | null>(null);

  const tryStart = (text: string): boolean => {
    if (busy.current) return false;
    if (last.current?.text === text && Date.now() - last.current.at < SAME_TEXT_MS) return false;
    busy.current = true;
    last.current = { text, at: Date.now() };
    return true;
  };

  const release = (): void => {
    busy.current = false;
    if (last.current) last.current = { ...last.current, at: Date.now() };
  };

  return { tryStart, release };
}
