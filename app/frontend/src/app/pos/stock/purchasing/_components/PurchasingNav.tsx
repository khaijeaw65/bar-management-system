import { StockTabs } from "../../_components/StockTabs";
import { PurchasingSubTabs, type PurchasingTab } from "./PurchasingSubTabs";

/** The stock tabs on จัดซื้อ, then the purchasing sub-tabs (board `showNav`). */
export function PurchasingNav({ current }: Readonly<{ current: PurchasingTab }>) {
  return (
    <div className="flex flex-col gap-2.5">
      <StockTabs current="buy" />
      <PurchasingSubTabs current={current} />
    </div>
  );
}
