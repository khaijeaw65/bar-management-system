import type { PublicTicketSale } from "@bar/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { FormEvent, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { server } from "@/mocks/node";
import { useBuyTicket } from "./useBuyTicket";

// P-2: one Idempotency-Key per submit, sent again only when the same request had no answer.

const sale: PublicTicketSale = {
  price: "300.00",
  earlyBirdPrice: null,
  earlyBirdUntil: null,
  maxPerOrder: 6,
  maxPerPhone: 6,
  available: 8,
};

const refused = () =>
  HttpResponse.json({ status: 409, code: "PROMPTPAY_NOT_SET", message: "x", data: null }, { status: 409 });

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

it("reuses the key after no answer, and takes a new one after a refusal or a changed request", async () => {
  const keys: (string | null)[] = [];
  const answers = [() => HttpResponse.error(), () => HttpResponse.error(), () => HttpResponse.error(), refused, refused];
  server.use(
    http.post("*/api/public/events/:id/holds", ({ request }) => {
      keys.push(request.headers.get("idempotency-key"));
      const answer = answers[keys.length - 1];
      return answer ? answer() : refused();
    }),
  );
  const { result } = renderHook(
    () => useBuyTicket({ eventId: "e1500000-0000-4000-8000-000000000002", sale, widget: { current: null }, onHeld: vi.fn() }),
    { wrapper },
  );
  const submit = async () => {
    const sent = keys.length;
    act(() => result.current.onToken("token"));
    act(() => result.current.submit({ preventDefault: () => undefined } as FormEvent<HTMLFormElement>));
    await waitFor(() => expect(keys).toHaveLength(sent + 1));
    await waitFor(() => expect(result.current.isSending).toBe(false));
  };
  act(() => result.current.change({ name: "บี", phone: "0812345678", consent: true }));

  await submit(); // no answer
  await submit(); // the same request again
  act(() => result.current.change({ qty: 2 }));
  await submit(); // another request, no answer
  await submit(); // the same again: refused, so the key is spent
  await submit();

  const [first, retried, changed, again, afterRefusal] = keys;
  expect(retried).toBe(first);
  expect(changed).not.toBe(first);
  expect(again).toBe(changed);
  expect(afterRefusal).not.toBe(again);
});

describe("the refusal", () => {
  it("counts no request while a field is wrong", async () => {
    const keys: string[] = [];
    server.use(
      http.post("*/api/public/events/:id/holds", () => {
        keys.push("sent");
        return refused();
      }),
    );
    const { result } = renderHook(
      () => useBuyTicket({ eventId: "e1500000-0000-4000-8000-000000000002", sale, widget: { current: null }, onHeld: vi.fn() }),
      { wrapper },
    );
    act(() => result.current.submit({ preventDefault: () => undefined } as FormEvent<HTMLFormElement>));
    expect(result.current.notice).toMatchObject({ status: "danger", title: "ยังซื้อไม่ได้ — แก้ 4 จุด" });
    expect(keys).toHaveLength(0);
  });
});
