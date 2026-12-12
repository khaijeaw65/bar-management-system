import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { onlyPermissions } from "@/mocks/permissions";
import { server } from "@/mocks/node";
import { renderWithClient } from "@/test/renderWithClient";
import { StockTabs } from "./StockTabs";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(() => push.mockReset());

test("P-1: purchasing:manage adds จัดซื้อ, which opens the PO list", async () => {
  renderWithClient(<StockTabs current="items" />);
  const buy = await screen.findByRole("tab", { name: "จัดซื้อ" });
  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["รายการสต็อก", "นับสต็อก / ของหาย", "จัดซื้อ"]);
  await userEvent.setup({ delay: null }).click(buy);
  expect(push).toHaveBeenCalledWith("/pos/stock/purchasing/orders");
});

test("P-1: without purchasing:manage there is no จัดซื้อ tab", async () => {
  server.use(onlyPermissions("inventory:manage"));
  renderWithClient(<StockTabs current="loss" />);
  expect(await screen.findByRole("tab", { name: "นับสต็อก / ของหาย" })).toBeInTheDocument();
  expect(screen.queryByRole("tab", { name: "จัดซื้อ" })).not.toBeInTheDocument();
});
