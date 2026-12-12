"use client";

import { useQuery } from "@tanstack/react-query";
import { getStockLoss } from "@/lib/api/inventory";
import { lossQuery, periodText } from "../_lib/loss-period";
import { useLossBasics } from "./useLossBasics";
import { useLossPeriod } from "./useLossPeriod";

/** P-4 / P-6: tiles and the ต้องดู count read the whole period; the rows read the flagged query when ต้องดู is on. */
export function useLossList() {
  const basics = useLossBasics();
  const periodState = useLossPeriod();
  const { period } = periodState;
  const today = basics.today;
  const allQuery = today ? lossQuery(period, today, false) : null;
  const rowsQuery = today ? lossQuery(period, today, true) : null;
  const all = useQuery({
    queryKey: ["inventory", "loss", allQuery],
    queryFn: () => getStockLoss(allQuery ?? {}),
    enabled: allQuery !== null,
    retry: false,
  });
  const flagged = useQuery({
    queryKey: ["inventory", "loss", rowsQuery],
    queryFn: () => getStockLoss(rowsQuery ?? {}),
    enabled: rowsQuery !== null && period.flagged,
    retry: false,
  });
  const rows = period.flagged ? flagged : all;

  return {
    ...periodState,
    basics,
    today,
    periodText: today ? periodText(period, today) : "",
    all,
    rows,
    isPending: basics.isPending || all.isPending || rows.isPending,
    isError: basics.isError || all.isError || rows.isError,
    retry: () => {
      basics.retry();
      void all.refetch();
      if (period.flagged) void flagged.refetch();
    },
  };
}
