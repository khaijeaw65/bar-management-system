"use client";

import type { Event, EventCategory } from "@bar/contracts";
import { GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import type { CategoryActions } from "../../_hooks/useCategoryActions";
import { movedIds } from "../../_lib/reorder";
import { CategoryRow } from "./CategoryRow";

interface CategoryListProps {
  categories: EventCategory[];
  events: Event[];
  actions: CategoryActions;
}

export function CategoryList({ categories, events, actions }: Readonly<CategoryListProps>) {
  const ids = categories.map((category) => category.id);
  const move = (id: string, target: string, after: boolean) => actions.reorder(categories, movedIds(ids, id, target, after));
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": String(key) })),
    onReorder: (event) => {
      const [moved] = [...event.keys];
      if (moved !== undefined) move(String(moved), String(event.target.key), event.target.dropPosition === "after");
    },
  });
  const step = (index: number, direction: -1 | 1) => {
    const id = ids[index];
    const target = ids[index + direction];
    if (id && target) move(id, target, direction === 1);
  };

  return (
    <GridList aria-label="หมวดอีเวนต์" items={categories} dependencies={[events, categories, actions.busy]} dragAndDropHooks={dragAndDropHooks} className="flex flex-col gap-2">
      {(category) => (
        <GridListItem id={category.id} textValue={category.name} className="outline-none">
          <CategoryRow
            category={category}
            count={events.filter((event) => event.categoryId === category.id).length}
            first={ids[0] === category.id}
            last={ids.at(-1) === category.id}
            actions={actions}
            onMove={(direction) => step(ids.indexOf(category.id), direction)}
          />
        </GridListItem>
      )}
    </GridList>
  );
}
