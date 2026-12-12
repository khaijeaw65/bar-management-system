"use client";

import { StockSubNav } from "../../_components/StockSubNav";
import { useIsPhone } from "../../_hooks/useIsPhone";
import { useStockItems } from "../../_hooks/useStockItems";
import { useHistory, useHistoryFilter } from "../_hooks/useHistory";
import { HistoryBody } from "./HistoryBody";
import { ItemSearch } from "./ItemSearch";
import { TypeChips } from "./TypeChips";

// CD-17 history: every stock movement, newest first, filtered by item and type (P-9).
export function HistoryScreen() {
  const { filter, change } = useHistoryFilter();
  const history = useHistory(filter);
  const stock = useStockItems();
  const phone = useIsPhone();

  return (
    <div className="flex flex-col gap-4">
      <StockSubNav current="history" />
      <h1 className="sr-only">ประวัติสต็อก</h1>
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Keyed on the list load, so a deep link ?itemId=… shows the item name once the names arrive. */}
        <ItemSearch key={stock.isSuccess ? "loaded" : "loading"} items={stock.data ? stock.data : []} itemId={filter.itemId} onItem={(itemId) => change({ ...filter, itemId })} />
        <TypeChips type={filter.type} onType={(type) => change({ ...filter, type })} />
      </div>
      <HistoryBody history={history} stock={stock} phone={phone} />
    </div>
  );
}
