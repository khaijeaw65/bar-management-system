"use client";

import { toast } from "@heroui/react";
import type { MenuItem } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getVisit } from "@/lib/api/visits";
import type { CartLine, NewLine } from "@/lib/order/cart";
import { lineFrom } from "@/lib/order/catalog";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { quickVariant } from "../catalog";
import { useCart } from "../_hooks/useCart";
import { useMenuSync } from "../_hooks/useMenuSync";
import { useOrderMenu } from "../_hooks/useOrderMenu";
import { useStockClaim } from "../_hooks/useStockClaim";
import { OrderColumns } from "./OrderColumns";
import { OrderHeader } from "./OrderHeader";
import { OrderOverlays } from "./OrderOverlays";

function countsOf(lines: readonly CartLine[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of lines) counts.set(line.itemId, (counts.get(line.itemId) ?? 0) + line.quantity);
  return counts;
}

function menuStatus(pending: boolean, failed: boolean): "loading" | "error" | "ready" {
  if (pending) return "loading";
  if (failed) return "error";
  return "ready";
}

export function OrderScreen({ visitId }: Readonly<{ visitId: string }>) {
  const router = useRouter();
  const visit = useQuery({ queryKey: ["visits", visitId], queryFn: () => getVisit(visitId), retry: false });
  const menu = useOrderMenu();
  const { state, dispatch } = useCart();
  const { can } = usePermissions();
  // BRIEF-114 P-7: keep only the item id so the item sheet re-renders live after a menu refetch.
  const [sheetItemId, setSheetItemId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const items = menu.items.data?.items;
  const sheet = sheetItemId ? (items?.find((entry) => entry.id === sheetItemId) ?? null) : null;
  const canClaim = can("menu:toggle_availability");
  const refetchMenuItems = menu.items.refetch;
  const refetchItems = useCallback(() => refetchMenuItems().then((result) => result.data), [refetchMenuItems]);
  const claim = useStockClaim({ items, disconnected: menu.disconnected, refetchItems, dispatch });
  const stockVoidCount = state.lines.filter((line) => line.unavailable === "out_of_stock").length;
  useMenuSync(items, state.lines, dispatch);

  useEffect(() => {
    if (stockVoidCount > 0) void refetchMenuItems();
  }, [stockVoidCount, refetchMenuItems]);

  useEffect(() => {
    const visitState = visit.data?.state;
    if (visitState === "closed" || visitState === "abandoned") dispatch({ type: "closed" });
  }, [visit.data?.state, dispatch]);

  function leave(): void {
    router.push(`/pos/tables?visit=${visitId}`);
  }

  function back(): void {
    if (state.closed || state.notice !== null || state.lines.length === 0) {
      leave();
      return;
    }
    setLeaving(true);
  }

  function pick(item: MenuItem): void {
    if (state.pending || state.closed || state.notice !== null) return;
    const variant = quickVariant(item);
    if (!variant) {
      setSheetItemId(item.id);
      return;
    }
    dispatch({ type: "add", line: lineFrom(item, variant, [], null, null, 1) });
    toast.success(`เพิ่ม ${item.name} แล้ว`, {
      actionProps: { children: "เลิกทำ", className: "mr-8", onPress: () => dispatch({ type: "undo" }) },
    });
  }

  function addFromSheet(line: NewLine): void {
    dispatch({ type: "add", line });
    setSheetItemId(null);
  }

  const status = menuStatus(
    menu.items.isPending || menu.categories.isPending,
    menu.items.isError || menu.categories.isError,
  );
  const held = state.pending || state.closed || state.notice !== null;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <OrderHeader label={visit.data?.seatLabel ?? "…"} onBack={back} />
      <OrderColumns
        visitId={visitId}
        label={visit.data?.seatLabel ?? ""}
        items={items ?? []}
        categories={menu.categories.data?.items ?? []}
        counts={countsOf(state.lines)}
        query={menu.query}
        categoryId={menu.categoryId}
        status={status}
        disconnected={menu.disconnected}
        locked={held}
        canClaim={canClaim}
        onQuery={menu.setQuery}
        onCategory={menu.setCategoryId}
        onRetry={menu.refetch}
        onPick={pick}
        onClaimTile={(item) => claim.open(item, "tile")}
        onClaimVoid={(item) => claim.open(item, "void")}
        state={state}
        dispatch={dispatch}
        onLeave={leave}
      />
      <OrderOverlays
        sheet={sheet}
        names={state.names}
        leaving={leaving}
        canClaim={canClaim}
        disconnected={menu.disconnected}
        claim={claim}
        onCloseSheet={() => setSheetItemId(null)}
        onRemember={(name) => dispatch({ type: "rememberName", name })}
        onAdd={addFromSheet}
        onClaimSheet={(item) => claim.open(item, "sheet")}
        onStay={() => setLeaving(false)}
        onDiscard={leave}
      />
    </section>
  );
}
