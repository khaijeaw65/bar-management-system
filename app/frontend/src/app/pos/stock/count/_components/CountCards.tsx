import type { useCountSheet } from "../_hooks/useCountSheet";
import { entryOf, type SheetRow } from "../_lib/count-sheet";
import { ContainersField, RestField } from "./CountRowFields";

// phone · 390 count draft: one card per item, the two inputs side by side.
export function CountCards({ rows, sheet }: Readonly<{ rows: SheetRow[]; sheet: ReturnType<typeof useCountSheet> }>) {
  return (
    <ul aria-label="นับสต็อก" className="flex flex-col gap-2">
      {rows.map((row) => {
        const props = {
          row,
          entry: entryOf(sheet.entries, row.item.id),
          check: sheet.check.rows.get(row.item.id),
          onChange: (field: "containers" | "rest", value: string) => sheet.change(row.item.id, field, value),
        };
        return (
          <li key={row.item.id} className="flex flex-col gap-2 rounded-card border border-line bg-surface-card px-3 py-2.5">
            <span className="flex items-center justify-between gap-2">
              <span className="text-body-strong">{row.item.name}</span>
              <span className="text-small text-text-muted">{row.container}</span>
            </span>
            <span className="grid grid-cols-2 gap-2">
              <ContainersField {...props} />
              {row.restUnit === null ? null : <RestField {...props} />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
