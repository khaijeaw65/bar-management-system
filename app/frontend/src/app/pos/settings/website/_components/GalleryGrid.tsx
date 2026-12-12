"use client";

import type { VenuePhoto } from "@bar/contracts";
import { useState } from "react";
import { GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { movedIds } from "@/app/pos/menu/_hooks/useCategories";
import { GALLERY_LIMIT, useGallery } from "../_hooks/useGallery";
import { AddPhotoTile } from "./AddPhotoTile";
import { GalleryTile } from "./GalleryTile";

// P-8: 8 slots — photos, then one add tile while there is room; drag or the arrow buttons reorder.
export function GalleryGrid({ photos }: Readonly<{ photos: VenuePhoto[] }>) {
  const gallery = useGallery(photos);
  const [removing, setRemoving] = useState<string | null>(null);
  const ids = photos.map((photo) => photo.id);
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": String(key) })),
    onReorder: (event) => {
      const [moved] = [...event.keys];
      if (moved !== undefined) gallery.move(movedIds(ids, String(moved), String(event.target.key), event.target.dropPosition === "after"));
    },
  });
  const step = (id: string, direction: -1 | 1) => {
    const target = ids[ids.indexOf(id) + direction];
    if (target) gallery.move(movedIds(ids, id, target, direction === 1));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="text-label text-text-muted">แกลเลอรี · สูงสุด 8 รูป · ลากเพื่อเรียง</span>
        <span className="text-small tabular-nums text-text-muted">{`${photos.length} / ${GALLERY_LIMIT}`}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <GridList aria-label="แกลเลอรี" layout="grid" items={photos} dragAndDropHooks={dragAndDropHooks} className="contents">
          {(photo) => (
            <GridListItem id={photo.id} textValue={`รูปแกลเลอรี ${ids.indexOf(photo.id) + 1}`} className="outline-none">
              <GalleryTile
                photo={photo}
                position={ids.indexOf(photo.id) + 1}
                first={ids[0] === photo.id}
                last={ids.at(-1) === photo.id}
                onMove={(direction) => step(photo.id, direction)}
                onRemove={() => setRemoving(photo.id)}
              />
            </GridListItem>
          )}
        </GridList>
        {gallery.full ? null : <AddPhotoTile busy={gallery.busy} onPick={gallery.pick} />}
      </div>
      <p className="text-small text-text-muted">รูปในแกลเลอรีบันทึกทันที</p>
      {removing ? (
        <ConfirmDialog
          title="ลบรูปนี้?"
          confirmLabel="ลบ"
          danger
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            gallery.remove(removing);
            setRemoving(null);
          }}
        />
      ) : null}
    </div>
  );
}
