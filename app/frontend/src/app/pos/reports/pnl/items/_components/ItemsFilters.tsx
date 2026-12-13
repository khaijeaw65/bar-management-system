"use client";

import type { PnlItem } from "@bar/contracts";
import { Button, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { ITEM_SORTS, RECIPE_FILTERS, type ItemSort, type RecipeFilter } from "../_lib/items-view";

interface ItemsFiltersProps {
  items: readonly PnlItem[];
  filter: RecipeFilter;
  sort: ItemSort;
  onFilter: (filter: RecipeFilter) => void;
  onSort: (sort: ItemSort) => void;
}

// AC 6 (items·1–3): single-select chips with counts, and the sort.
export function ItemsFilters({ items, filter, sort, onFilter, onSort }: Readonly<ItemsFiltersProps>) {
  const chooseSort = (key: string) => {
    const next = ITEM_SORTS.find((entry) => entry.key === key);
    if (next) onSort(next.key);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div role="group" aria-label="กรองสูตร" className="flex flex-wrap gap-1.5">
        {RECIPE_FILTERS.map((chip) => {
          const pressed = chip.key === filter;
          return (
            <Button key={chip.key} size="sm" variant={pressed ? "primary" : "secondary"} aria-pressed={pressed} onPress={() => onFilter(chip.key)}>
              {chip.label}{" "}
              <span className="text-small tabular-nums opacity-80">{items.filter(chip.matches).length}</span>
            </Button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-small text-text-faint">เรียงตาม</span>
        <ToggleButtonGroup
          aria-label="เรียงตาม"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[sort]}
          onSelectionChange={(keys) => keys.forEach((key) => chooseSort(String(key)))}
        >
          {ITEM_SORTS.map((entry) => (
            <ToggleButton key={entry.key} id={entry.key}>
              {entry.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
    </div>
  );
}
