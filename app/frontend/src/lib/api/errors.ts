export type AuthPhase = "first-load" | "mid-use";

export interface ApiErrorExtras {
  authPhase?: AuthPhase;
  /** Whole seconds from a `Retry-After` header (429); null when the header is missing or not a number. */
  retryAfterSeconds?: number | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data: unknown;
  readonly authPhase?: AuthPhase;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, code: string, message: string, data: unknown, extras: ApiErrorExtras = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
    this.authPhase = extras.authPhase;
    this.retryAfterSeconds = extras.retryAfterSeconds ?? null;
  }
}

/** A 403 that names the permissions the person lacks; the app already toasts it, so callers skip their own error toast. */
export function isPermissionDenied(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 403) return false;
  const data = error.data;
  return typeof data === "object" && data !== null && Array.isArray((data as { missing?: unknown }).missing);
}
