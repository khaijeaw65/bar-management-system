// The hold timer (boards `PY` default / near / expired). Seconds round up, so "00:00" is never shown while open.

const NEAR_MS = 120_000;

export interface Countdown {
  phase: "open" | "near" | "expired";
  label: string;
}

const two = (value: number) => String(value).padStart(2, "0");

export function countdown(expiresAt: string, now: number): Countdown {
  const left = Date.parse(expiresAt) - now;
  if (left <= 0) return { phase: "expired", label: "หมดเวลาถือที่" };
  const seconds = Math.ceil(left / 1000);
  const clock = `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
  if (left < NEAR_MS) return { phase: "near", label: `เหลือ ${clock}` };
  return { phase: "open", label: `ถือที่ เหลือ ${clock}` };
}
