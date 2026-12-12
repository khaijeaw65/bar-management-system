"use client";

import type { VenuePhoto } from "@bar/contracts";
import { Button } from "@heroui/react";
import { ArrowLeft, ArrowRight, GripVertical, ImageIcon, Trash2 } from "lucide-react";
import { Button as DragHandle } from "react-aria-components";

export function GalleryTile({
  photo,
  position,
  first,
  last,
  onMove,
  onRemove,
}: Readonly<{ photo: VenuePhoto; position: number; first: boolean; last: boolean; onMove: (direction: -1 | 1) => void; onRemove: () => void }>) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex aspect-4/3 items-center justify-center overflow-hidden rounded-card bg-surface-input text-text-faint">
        {photo.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL, not optimisable
          <img src={photo.url} alt={`รูปแกลเลอรี ${position}`} className="size-full object-cover" />
        ) : (
          <ImageIcon role="img" aria-label={`รูปแกลเลอรี ${position}`} className="size-6" />
        )}
      </div>
      <div className="flex items-center justify-between">
        <DragHandle slot="drag" aria-label={`ลากเพื่อย้ายรูป ${position}`} className="flex size-8 cursor-grab items-center justify-center text-text-muted">
          <GripVertical size={16} aria-hidden />
        </DragHandle>
        <Button isIconOnly size="sm" variant="ghost" aria-label={`ย้ายรูป ${position} ไปซ้าย`} isDisabled={first} onPress={() => onMove(-1)}>
          <ArrowLeft size={14} aria-hidden />
        </Button>
        <Button isIconOnly size="sm" variant="ghost" aria-label={`ย้ายรูป ${position} ไปขวา`} isDisabled={last} onPress={() => onMove(1)}>
          <ArrowRight size={14} aria-hidden />
        </Button>
        <Button isIconOnly size="sm" variant="ghost" aria-label={`ลบรูป ${position}`} onPress={onRemove}>
          <Trash2 size={14} aria-hidden />
        </Button>
      </div>
    </div>
  );
}
