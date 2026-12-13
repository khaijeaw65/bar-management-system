import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { server } from "@/mocks/node";
import { onlyPermissions } from "@/mocks/permissions";
import ReservationsPage from "./page";

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/pos/reservations",
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
}));

afterEach(() => {
  nav.replace.mockReset();
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<ReservationsPage />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

test("BRIEF-116 AC 2: an event:manage-only holder is sent on to อีเวนต์ and sees no bookings", async () => {
  server.use(onlyPermissions("event:manage"));
  renderPage();
  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/pos/reservations/events"));
  expect(screen.queryByRole("heading", { name: /^การจอง/ })).not.toBeInTheDocument();
});

test("a reservation:write holder stays on the bookings page", async () => {
  server.use(onlyPermissions("reservation:write", "venue:read"));
  renderPage();
  expect(await screen.findByRole("heading", { level: 1, name: /^การจอง/ })).toBeInTheDocument();
  expect(nav.replace).not.toHaveBeenCalled();
});
