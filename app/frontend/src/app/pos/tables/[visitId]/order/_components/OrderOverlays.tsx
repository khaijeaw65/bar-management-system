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
  disconnected: boolean;
  claim: StockClaimState;
  onCloseSheet: () => void;
  onRemember: (name: string) => void;
  onAdd: (line: NewLine) => void;
  onStay: () => void;
  onDiscard: () => void;
}

export function OrderOverlays({
  sheet,
  names,
  leaving,
  disconnected,
  claim,
  onCloseSheet,
  onRemember,
  onAdd,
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
          onClose={onCloseSheet}
          onRemember={onRemember}
          onAdd={onAdd}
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
