import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { posMockControls } from "@/mocks/handlers";
import { server } from "@/mocks/node";
import { onlyPermissions } from "@/mocks/permissions";
import { PosRail } from "./PosRail";

vi.mock("next/navigation", () => ({
  usePathname: () => "/pos/menu",
}));

vi.mock("socket.io-client", () => ({
  io: () => ({ on() {}, off() {}, connect() {}, disconnect() {}, removeAllListeners() {} }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function render(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const labels = ["โต๊ะ", "ออเดอร์", "ชำระเงิน", "การจอง", "เมนู", "สต็อก", "แขก", "รายงาน", "ตั้งค่า"];

test("renders the nine items in order", async () => {
  render(<PosRail />);
  const nav = screen.getByRole("navigation", { name: "เมนูหลัก" });
  await waitFor(() => expect(Array.from(nav.children).map((item) => item.textContent)).toEqual(labels));
});

test("marks เมนู active and links โต๊ะ to the floor", async () => {
  render(<PosRail />);
  const menu = await screen.findByRole("link", { name: "เมนู" });
  expect(menu).toHaveAttribute("href", "/pos/menu");
  expect(menu).toHaveAttribute("aria-current", "page");

  const tables = screen.getByRole("link", { name: "โต๊ะ" });
  expect(tables).toHaveAttribute("href", "/pos/tables");
  expect(tables).not.toHaveAttribute("aria-current");
  await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(8));
  expect(screen.getByRole("link", { name: "การจอง" })).toHaveAttribute("href", "/pos/reservations");
  expect(screen.getByRole("link", { name: "ชำระเงิน" })).toHaveAttribute("href", "/pos/payment");
  expect(screen.getByRole("link", { name: "สต็อก" })).toHaveAttribute("href", "/pos/stock");
  expect(screen.getByRole("link", { name: /ตั้งค่า/ })).toHaveAttribute("href", "/pos/settings");
  expect(screen.getByRole("link", { name: "รายงาน" })).toHaveAttribute("href", "/pos/reports");

  const soon = screen.getAllByTitle("เร็ว ๆ นี้");
  expect(soon.map((item) => item.textContent)).toEqual(labels.filter((label) => !["การจอง", "เมนู", "สต็อก", "โต๊ะ", "ออเดอร์", "ชำระเงิน", "รายงาน", "ตั้งค่า"].includes(label)));
  for (const item of soon) {
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item.tagName).toBe("SPAN");
  }
});

test("shows the pending ticket count on ออเดอร์", async () => {
  render(<PosRail />);
  expect(await screen.findByLabelText("รอรับ 1 ออเดอร์")).toHaveTextContent("1");
  expect(screen.getByRole("link", { name: /ออเดอร์/ })).toHaveAttribute("href", "/pos/orders");
});

test("พนักงาน sees only โต๊ะ, ออเดอร์, ชำระเงิน, การจอง, เมนู and สต็อก (BRIEF-102 P-5, BRIEF-116 P-1)", async () => {
  posMockControls.setRole("staff");
  render(<PosRail />);
  expect(await screen.findByRole("link", { name: "เมนู" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "โต๊ะ" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /ออเดอร์/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "ชำระเงิน" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "รายงาน" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "ตั้งค่า" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "สต็อก" })).toHaveAttribute("href", "/pos/stock");
  expect(screen.queryByTitle("เร็ว ๆ นี้")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "การจอง" })).toHaveAttribute("href", "/pos/reservations");
  expect(screen.getAllByRole("link")).toHaveLength(6);
});

test("BRIEF-116 AC 2: an event:manage-only holder still sees การจอง", async () => {
  server.use(onlyPermissions("event:manage"));
  render(<PosRail />);
  expect(await screen.findByRole("link", { name: "การจอง" })).toHaveAttribute("href", "/pos/reservations");
  expect(screen.getAllByRole("link")).toHaveLength(1);
});

test("ผู้จัดการ keeps every rail item", async () => {
  posMockControls.setRole("manager");
  render(<PosRail />);
  const nav = screen.getByRole("navigation", { name: "เมนูหลัก" });
  await waitFor(() => expect(Array.from(nav.children).map((item) => item.textContent)).toEqual(labels));
});

test("shows no rail items while the permission set is loading", () => {
  render(<PosRail />);
  expect(screen.getByRole("navigation", { name: "เมนูหลัก" }).children).toHaveLength(0);
});

test("BRIEF-130 P-2: with shift close on, กะ sits right after สต็อก and links to /pos/shift", async () => {
  posMockControls.venue.set({ shiftCloseEnabled: true });
  render(<PosRail />);
  const link = await screen.findByRole("link", { name: "กะ" });
  expect(link).toHaveAttribute("href", "/pos/shift");
  const nav = screen.getByRole("navigation", { name: "เมนูหลัก" });
  const shown = Array.from(nav.children).map((item) => item.textContent);
  expect(shown.slice(shown.indexOf("สต็อก"), shown.indexOf("สต็อก") + 3)).toEqual(["สต็อก", "กะ", "แขก"]);
});

test("BRIEF-130 P-2: with shift close off there is no กะ", async () => {
  render(<PosRail />);
  expect(await screen.findByRole("link", { name: "สต็อก" })).toBeInTheDocument();
  await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(8));
  expect(screen.queryByRole("link", { name: "กะ" })).not.toBeInTheDocument();
});

test("BRIEF-130 P-2: without shift:manage the rail never reads the venue", async () => {
  posMockControls.venue.set({ shiftCloseEnabled: true });
  posMockControls.setRole("menu_writer");
  const venueReads: string[] = [];
  server.events.on("request:start", ({ request }) => {
    if (new URL(request.url).pathname === "/api/venue") venueReads.push(request.url);
  });
  render(<PosRail />);
  expect(await screen.findByRole("link", { name: "เมนู" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "กะ" })).not.toBeInTheDocument();
  expect(venueReads).toEqual([]);
  server.events.removeAllListeners("request:start");
});
