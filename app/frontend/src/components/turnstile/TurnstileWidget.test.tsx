import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnstileApi, TurnstileRenderOptions } from "./turnstile";
import type { TurnstileHandle, TurnstileStatus } from "./TurnstileWidget";

// P-6. Cloudflare's script and `window.turnstile` are the external boundary; the widget is real.
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const NOT_READY = /ระบบยืนยันบอทยังไม่พร้อม/;

interface FakeTurnstile extends TurnstileApi {
  options: TurnstileRenderOptions[];
  resets: number;
  removed: string[];
}

function fakeTurnstile(): FakeTurnstile {
  const fake: FakeTurnstile = {
    options: [],
    resets: 0,
    removed: [],
    render: (_container, options) => {
      fake.options.push(options);
      return `w${fake.options.length}`;
    },
    reset: () => {
      fake.resets += 1;
    },
    remove: (id) => {
      if (id) fake.removed.push(id);
    },
  };
  return fake;
}

const scripts = () => [...document.querySelectorAll(`script[src="${SCRIPT}"]`)];

async function mountWidget(props: { lineOaUrl?: string | null } = {}) {
  const { TurnstileWidget } = await import("./TurnstileWidget");
  const tokens: (string | null)[] = [];
  const statuses: TurnstileStatus[] = [];
  const ref = createRef<TurnstileHandle>();
  const view = render(
    <TurnstileWidget ref={ref} onToken={(token) => tokens.push(token)} onStatus={(status) => statuses.push(status)} {...props} />,
  );
  return { view, ref, tokens, statuses };
}

/** Loads the script the widget added, with `window.turnstile` defined as Cloudflare's script would. */
function finishLoad(api: TurnstileApi) {
  window.turnstile = api;
  const script = scripts()[0];
  if (!(script instanceof HTMLScriptElement) || !script.onload) throw new Error("no pending script");
  act(() => script.onload?.(new Event("load")));
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  delete window.turnstile;
  for (const script of scripts()) script.remove();
});

describe("TurnstileWidget", () => {
  it("adds Cloudflare's script once for two widgets, then renders each with the site key in Thai", async () => {
    const first = await mountWidget();
    const second = await mountWidget();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]).toHaveProperty("async", true);

    const api = fakeTurnstile();
    finishLoad(api);
    await vi.waitFor(() => expect(api.options).toHaveLength(2));
    expect(api.options[0]).toMatchObject({ sitekey: "1x00000000000000000000AA", language: "th" });
    expect(first.statuses.at(-1)).toBe("ready");
    expect(second.statuses.at(-1)).toBe("ready");
  });

  it("adds no script when window.turnstile already exists", async () => {
    const api = fakeTurnstile();
    window.turnstile = api;
    await mountWidget();
    await vi.waitFor(() => expect(api.options).toHaveLength(1));
    expect(scripts()).toHaveLength(0);
  });

  it("passes the token on, and expiry or timeout clears it", async () => {
    const api = fakeTurnstile();
    window.turnstile = api;
    const { tokens } = await mountWidget();
    await vi.waitFor(() => expect(api.options).toHaveLength(1));
    const options = api.options[0];
    if (!options) throw new Error("not rendered");

    act(() => options.callback("token-1"));
    act(() => options["expired-callback"]?.());
    act(() => options.callback("token-2"));
    act(() => options["timeout-callback"]?.());
    expect(tokens).toEqual(["token-1", null, "token-2", null]);
  });

  it("an error clears the token and shows the not-ready text with the LINE link", async () => {
    const api = fakeTurnstile();
    window.turnstile = api;
    const { tokens, statuses } = await mountWidget({ lineOaUrl: "https://line.me/R/ti/p/@theloftbar" });
    await vi.waitFor(() => expect(api.options).toHaveLength(1));

    act(() => api.options[0]?.["error-callback"]?.());
    expect(tokens).toEqual([null]);
    expect(statuses.at(-1)).toBe("unavailable");
    expect(screen.getByRole("alert")).toHaveTextContent(NOT_READY);
    expect(screen.getByRole("link", { name: "ทักทาง LINE" })).toHaveAttribute("href", "https://line.me/R/ti/p/@theloftbar");
  });

  it("reset clears the token and resets the widget; unmount removes it", async () => {
    const api = fakeTurnstile();
    window.turnstile = api;
    const { ref, tokens, view } = await mountWidget();
    await vi.waitFor(() => expect(api.options).toHaveLength(1));

    act(() => ref.current?.reset());
    expect(tokens).toEqual([null]);
    expect(api.resets).toBe(1);
    view.unmount();
    expect(api.removed).toEqual(["w1"]);
  });

  it.each(["", undefined])("a missing site key (%j) shows the not-ready text and adds no script", async (key) => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", key);
    const { statuses } = await mountWidget();
    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_READY);
    expect(statuses).toEqual(["unavailable"]);
    expect(scripts()).toHaveLength(0);
  });

  it("a script that has not loaded after 10 s is not ready; the next widget tries again", async () => {
    vi.useFakeTimers();
    const first = await mountWidget();
    expect(scripts()).toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(first.statuses.at(-1)).toBe("unavailable");
    expect(screen.getByRole("alert")).toHaveTextContent(NOT_READY);
    expect(scripts()).toHaveLength(0);
    first.view.unmount();

    await mountWidget();
    expect(scripts()).toHaveLength(1);
  });

  it("a script error is not ready at once", async () => {
    const { statuses } = await mountWidget();
    const script = scripts()[0];
    if (!(script instanceof HTMLScriptElement) || !script.onerror) throw new Error("no pending script");
    await act(async () => {
      script.onerror?.(new Event("error"));
      await Promise.resolve();
    });
    expect(statuses.at(-1)).toBe("unavailable");
  });
});
