import type { StockListItem } from "@bar/contracts";
import { Button, SearchField } from "@heroui/react";
import { Plus } from "lucide-react";

interface RestockSearchProps {
  query: string;
  results: StockListItem[];
  isDisabled: boolean;
  onQuery: (value: string) => void;
  onAdd: (id: string) => void;
}

const LABEL = "เพิ่มรายการ (ค้นหาชื่อสต็อก)";

// ③ "เพิ่มรายการ": any item of the same stock list by name; the chosen one joins the list ticked (AC 9).
export function RestockSearch({ query, results, isDisabled, onQuery, onAdd }: Readonly<RestockSearchProps>) {
  return (
    <div className="flex min-w-0 flex-1 basis-50 flex-col gap-1.5">
      <SearchField aria-label={LABEL} value={query} onChange={onQuery} isDisabled={isDisabled}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={LABEL} />
        </SearchField.Group>
      </SearchField>
      {results.length > 0 ? (
        <ul aria-label="ผลการค้นหา" className="flex flex-col gap-1">
          {results.map((item) => (
            <li key={item.id}>
              <Button variant="ghost" size="sm" aria-label={`เพิ่ม ${item.name}`} className="w-full justify-start" onPress={() => onAdd(item.id)}>
                <Plus aria-hidden size={14} />
                <span className="truncate">{item.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
