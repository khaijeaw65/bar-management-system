"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import type { TurnstileApi } from "./turnstile";

// P-6: Cloudflare's script, added once per page and shared by every widget; no npm package.
const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_LOAD_TIMEOUT_MS = 10_000;

let loading: Promise<TurnstileApi> | null = null;

/** Resolves with `window.turnstile`; a page that already has it (e.g. another screen loaded it) adds no script. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    // A failed load clears the shared promise, so the next widget tries again.
    const fail = (reason: string) => {
      window.clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error(reason));
    };
    const timer = window.setTimeout(() => fail("Turnstile script timed out"), TURNSTILE_LOAD_TIMEOUT_MS);
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail("Turnstile script loaded without window.turnstile");
    };
    script.onerror = () => fail("Turnstile script failed to load");
    document.head.append(script);
  });
  return loading;
}

export interface TurnstileHandle {
  /** Clears the token and asks the guest to tick again (a token is single-use). */
  reset: () => void;
}

export type TurnstileStatus = "loading" | "ready" | "unavailable";

interface TurnstileWidgetProps {
  ref?: Ref<TurnstileHandle>;
  onToken: (token: string | null) => void;
  onStatus?: (status: TurnstileStatus) => void;
  /** The venue's LINE link for the not-ready text. */
  lineOaUrl?: string | null;
}

/** P-6: Cloudflare Turnstile, rendered explicitly; shared with the ticket buy page (T⑤). */
export function TurnstileWidget({ ref, onToken, onStatus, lineOaUrl = null }: Readonly<TurnstileWidgetProps>) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null);
  const [status, setStatus] = useState<TurnstileStatus>("loading");
  // The latest callbacks, read by Turnstile's long-lived handlers.
  const callbacks = useRef({ onToken, onStatus });
  useLayoutEffect(() => {
    callbacks.current = { onToken, onStatus };
  });

  useImperativeHandle(ref, () => ({
    reset() {
      callbacks.current.onToken(null);
      if (widget.current) widget.current.api.reset(widget.current.id);
    },
  }));

  useEffect(() => {
    const report = (next: TurnstileStatus) => {
      setStatus(next);
      callbacks.current.onStatus?.(next);
    };
    // Next inlines only a literal process.env read; "" counts as missing.
    const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    if (!sitekey) {
      report("unavailable");
      return;
    }
    let active = true;
    const clear = () => callbacks.current.onToken(null);
    loadTurnstile().then(
      (api) => {
        if (!active || !container.current) return;
        const id = api.render(container.current, {
          sitekey,
          callback: (token) => callbacks.current.onToken(token),
          "expired-callback": clear,
          "timeout-callback": clear,
          "error-callback": () => {
            clear();
            report("unavailable");
          },
          language: "th",
        });
        widget.current = { api, id };
        report("ready");
      },
      () => {
        if (active) report("unavailable");
      },
    );
    return () => {
      active = false;
      if (widget.current) widget.current.api.remove(widget.current.id);
      widget.current = null;
    };
  }, []);

  return (
    <div className="flex min-h-16 flex-col gap-1">
      <div ref={container} />
      {status === "unavailable" ? <NotReady lineOaUrl={lineOaUrl} /> : null}
    </div>
  );
}

function NotReady({ lineOaUrl }: Readonly<{ lineOaUrl: string | null }>) {
  return (
    <p role="alert" className="text-small text-text-danger">
      ระบบยืนยันบอทยังไม่พร้อม —{" "}
      {lineOaUrl ? (
        <a href={lineOaUrl} target="_blank" rel="noreferrer" className="underline">
          ทักทาง LINE
        </a>
      ) : (
        "ทักทาง LINE"
      )}
    </p>
  );
}
