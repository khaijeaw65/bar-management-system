import type { PublicEvent } from "@bar/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useSyncExternalStore } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { server } from "@/mocks/node";
import { publicEventsFixture } from "@/mocks/public-site";
import { renderWithClient } from "@/test/renderWithClient";
import { DoorScreen } from "./DoorScreen";

// BRIEF-147 P-3 / P-6: the states the acceptance spec does not reach. The URL is held in state, as the router would.
const router = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    eventId: null as string | null,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    go: (eventId: string | null) => {
      state.eventId = eventId;
      for (const listener of listeners) listener();
    },
  };
  return state;
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: (url: string) => router.go(new URL(url, "http://localhost").searchParams.get("event")),
  }),
  useSearchParams: () => new URLSearchParams(router.eventId === null ? "" : { event: router.eventId }),
}));

// The door's public fixture event starts 12 Dec 20:00 Bangkok.
vi.useFakeTimers({ now: new Date("2026-12-12T13:30:00Z"), toFake: ["Date"] });

function Page() {
  useSyncExternalStore(router.subscribe, () => router.eventId);
  return <DoorScreen />;
}

const vinyl = publicEventsFixture[1]!;
const jazz: PublicEvent = {
  ...vinyl,
  id: "e1500000-0000-4000-8000-000000000009",
  title: "Jazz & Gin",
  startsAt: "2026-12-19T13:00:00.000Z",
  endsAt: "2026-12-19T18:00:00.000Z",
};
const events = (data: PublicEvent[]) =>
  http.get("*/api/public/events", () => HttpResponse.json({ status: 200, code: "", message: "success", data }));

const codeField = () => screen.getByRole("textbox", { name: "รหัสตั๋ว" });
const counter = () => screen.getByRole("group", { name: "เข้างาน / ขาย" });

afterEach(() => router.go(null));

test("P-3: a failed event list shows the retry in place of the card, and recovers", async () => {
  server.use(
    http.get("*/api/public/events", () => HttpResponse.json({ status: 503, code: "SERVICE_UNAVAILABLE", message: "x", data: null }, { status: 503 }), {
      once: true,
    }),
  );
  const user = userEvent.setup();
  renderWithClient(<Page />);
  expect(await screen.findByRole("alert")).toHaveTextContent("โหลดข้อมูลไม่สำเร็จ");
  expect(screen.queryByRole("textbox", { name: "รหัสตั๋ว" })).not.toBeInTheDocument();
  expect(counter()).toHaveTextContent("—");

  await user.click(screen.getByRole("button", { name: "ลองอีกครั้ง" }));
  await waitFor(() => expect(codeField()).toBeEnabled());
});

test("P-3: no ticketed event says so, with the inputs disabled", async () => {
  server.use(events([publicEventsFixture[0]!]));
  renderWithClient(<Page />);
  expect(await screen.findByText("ยังไม่มีอีเวนต์ขายตั๋วที่ตรวจได้")).toBeInTheDocument();
  expect(codeField()).toBeDisabled();
  expect(screen.getByRole("button", { name: "ตรวจ" })).toBeDisabled();
  expect(counter()).toHaveTextContent("—");
});

test("P-3 / P-6: the mode switch keeps the result and the search term; changing the event clears them", async () => {
  server.use(events([vinyl, jazz]));
  const user = userEvent.setup();
  renderWithClient(<Page />);
  await waitFor(() => expect(codeField()).toBeEnabled());
  await user.type(codeField(), "k7q2md{Enter}");
  const result = await screen.findByRole("status", { name: "ผลตรวจ" });
  expect(within(result).getByText("ใช้ได้")).toBeInTheDocument();

  await user.click(screen.getByRole("radio", { name: "ค้นชื่อ / เบอร์" }));
  await user.type(screen.getByRole("searchbox", { name: "ค้นชื่อ / เบอร์" }), "บี");
  expect(await screen.findByRole("list", { name: "ผลค้นหา" })).toBeInTheDocument();
  await user.click(screen.getByRole("radio", { name: "ตรวจรหัส" }));
  expect(screen.getByRole("status", { name: "ผลตรวจ" })).toBeInTheDocument();
  await user.click(screen.getByRole("radio", { name: "ค้นชื่อ / เบอร์" }));
  expect(screen.getByRole("searchbox", { name: "ค้นชื่อ / เบอร์" })).toHaveValue("บี");

  await user.click(screen.getByRole("button", { name: /งานวันนี้/ }));
  await user.click(await screen.findByRole("option", { name: /^Jazz & Gin/ }));
  await waitFor(() => expect(screen.getByRole("searchbox", { name: "ค้นชื่อ / เบอร์" })).toHaveValue(""));
  await user.click(screen.getByRole("radio", { name: "ตรวจรหัส" }));
  expect(screen.queryByRole("status", { name: "ผลตรวจ" })).not.toBeInTheDocument();
  expect(codeField()).toHaveValue("");
});
