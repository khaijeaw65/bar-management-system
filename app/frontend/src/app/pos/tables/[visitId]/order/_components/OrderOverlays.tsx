"use client";

import type { MenuItem } from "@bar/contracts";
import type { NewLine } from "@/lib/order/cart";
import type { useStockClaim } from "../_hooks/useStockClaim";
import { ItemSheet } from "./ItemSheet";
import { LeaveDialog } from "./LeaveDialog";
import { StockClaimModal } from "./StockClaimModal";

type StockClaimState = ReturnType<typeof useStockClaim>;

interface OrderOverlaysProps {
  sheet: MenuItem | null;
  names: readonly string[];
  leaving: boolean;
  canClaim: boolean;
  disconnected: boolean;
  claim: StockClaimState;
  onCloseSheet: () => void;
  onRemember: (name: string) => void;
  onAdd: (line: NewLine) => void;
  onClaimSheet: (item: MenuItem) => void;
  onStay: () => void;
  onDiscard: () => void;
}

export function OrderOverlays({
  sheet,
  names,
  leaving,
  canClaim,
  disconnected,
  claim,
  onCloseSheet,
  onRemember,
  onAdd,
  onClaimSheet,
  onStay,
  onDiscard,
}: Readonly<OrderOverlaysProps>) {
  return (
    <>
      {sheet ? (
        <ItemSheet
          key={sheet.id}
          item={sheet}
          names={names}
          canClaim={canClaim}
          disconnected={disconnected}
          onClose={onCloseSheet}
          onRemember={onRemember}
          onAdd={onAdd}
          onClaim={onClaimSheet}
        />
      ) : null}
      {leaving ? <LeaveDialog onStay={onStay} onDiscard={onDiscard} /> : null}
      {claim.item ? (
        <StockClaimModal
          item={claim.item}
          blockers={claim.blockers}
          isMulti={claim.isMulti}
          qty={claim.qty}
          fieldError={claim.fieldError}
          alert={claim.alert}
          disconnected={disconnected}
          pending={claim.pending}
          onChangeQty={claim.changeQty}
          onStepQty={claim.stepQty}
          onClose={claim.close}
          onSubmit={claim.submit}
        />
      ) : null}
    </>
  );
}
