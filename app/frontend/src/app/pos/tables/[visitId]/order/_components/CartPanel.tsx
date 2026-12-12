"use client";

import { Alert } from "@heroui/react";
import type { MenuItem } from "@bar/contracts";
import { distinctBlockers } from "@/lib/stock/claim";
import { orderedLines, previewOf, type CartAction, type CartLine, type CartState } from "@/lib/order/cart";
import { CartFooter } from "./CartFooter";
import { CartLineRow } from "./CartLine";
import { usePlaceOrder } from "../_hooks/usePlaceOrder";

function alertCopy(state: CartState, canClaim: boolean): { title: string; body: string } | null {
  const blocked = state.lines.filter((line) => line.unavailable).length;
  if (state.notice === "network" && blocked > 0) {
    return { title: "ส่งออเดอร์ไม่สำเร็จ", body: "มีรายการหมดระหว่างรอ — ส่งตะกร้านี้ซ้ำไม่ได้ ทิ้งตะกร้าแล้วสั่งใหม่" };
  }
  if (blocked > 0 && canClaim && state.lines.some((line) => line.unavailable === "out_of_stock")) {
    return { title: `มีรายการที่หมดแล้ว ${blocked} รายการ`, body: "ลบออก หรือกด ยังมีของ ถ้ามีของที่ชั้นจริง" };
  }
  if (blocked > 0) return { title: `มีรายการที่สั่งไม่ได้ ${blocked} รายการ`, body: "ลบออกก่อนจึงจะส่งได้" };
  if (state.closed) return { title: "โต๊ะนี้ถูกปิดแล้ว", body: "ออเดอร์ไม่ถูกส่ง — กลับไปที่โต๊ะแล้วเลือกใหม่" };
  if (state.forbidden) {
    return { title: "บัญชีนี้ไม่มีสิทธิ์ส่งออเดอร์แล้ว", body: "ตะกร้ายังอยู่ — ให้ผู้จัดการตรวจสิทธิ์ หรือให้พนักงานอื่นส่งแทน" };
  }
  if (state.notice === "network") return { title: "ส่งออเดอร์ไม่สำเร็จ", body: "ตะกร้ายังอยู่ครบ — ส่งซ้ำจะไม่เกิดออเดอร์ซ้ำ" };
  if (state.notice === "reused") return { title: "ออเดอร์นี้อาจถูกส่งไปแล้ว", body: "ตรวจที่โต๊ะก่อนสั่งเพิ่ม" };
  return null;
}

function CartLinesBody({
  alert,
  lines,
  items,
  locked,
  canClaim,
  disconnected,
  dispatch,
  onClaim,
}: Readonly<{
  alert: { title: string; body: string } | null;
  lines: readonly CartLine[];
  items: readonly MenuItem[];
  locked: boolean;
  canClaim: boolean;
  disconnected: boolean;
  dispatch: (action: CartAction) => void;
  onClaim?: (item: MenuItem) => void;
}>) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5">
      {alert ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>{alert.title}</Alert.Title>
            <Alert.Description>{alert.body}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {lines.length === 0 ? <p className="py-6 text-text-muted">ยังไม่มีรายการ — แตะเมนูเพื่อเพิ่ม</p> : null}
      <ul>
        {lines.map((line) => {
          const menuItem = items.find((entry) => entry.id === line.itemId);
          return (
            <CartLineRow
              key={line.id}
              line={line}
              locked={locked}
              blockers={menuItem ? distinctBlockers(menuItem) : []}
              canClaim={canClaim}
              disconnected={disconnected}
              onQty={(quantity) => dispatch({ type: "qty", id: line.id, quantity })}
              onRemove={() => dispatch({ type: "remove", id: line.id })}
              onClaim={menuItem && onClaim ? () => onClaim(menuItem) : undefined}
            />
          );
        })}
      </ul>
    </div>
  );
}

export function CartPanel({
  visitId,
  items = [],
  canClaim = false,
  disconnected = false,
  state,
  dispatch,
  onSent,
  onLeave,
  onClaim,
}: Readonly<{
  visitId: string;
  items?: readonly MenuItem[];
  canClaim?: boolean;
  disconnected?: boolean;
  state: CartState;
  dispatch: (action: CartAction) => void;
  onSent: (count: number) => void;
  onLeave: () => void;
  onClaim?: (item: MenuItem) => void;
}>) {
  const place = usePlaceOrder(visitId, state, dispatch, onSent);
  const preview = previewOf(state.lines);
  const blocked = state.lines.some((line) => line.unavailable);
  const locked = state.pending || state.closed || state.notice !== null;

  return (
    <aside className="flex w-90 shrink-0 flex-col border-l border-line bg-surface-overlay" aria-label="ตะกร้า">
      <header className="flex items-center justify-between px-5 py-4">
        <h2 className="text-heading">ตะกร้า</h2>
        <span className="text-small text-text-muted">{preview.count} รายการ</span>
      </header>
      <CartLinesBody
        alert={alertCopy(state, canClaim)}
        lines={orderedLines(state.lines)}
        items={items}
        locked={locked}
        canClaim={canClaim}
        disconnected={disconnected}
        dispatch={dispatch}
        onClaim={onClaim}
      />
      <CartFooter
        total={preview.total}
        pending={place.pending}
        sendDisabled={blocked || state.pending || state.closed || state.forbidden || preview.count === 0}
        blocked={blocked}
        notice={state.notice}
        onSend={place.send}
        onLeave={onLeave}
      />
    </aside>
  );
}
