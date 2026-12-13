import { ImageUp, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface SlipDropProps {
  busy: boolean;
  onPick: (file: Blob) => void;
}

/** Board drop zone: tap to pick or drop an image; it is sent without another button. */
export function SlipDrop({ busy, onPick }: Readonly<SlipDropProps>) {
  const take = (file: File | undefined) => {
    if (file && !busy) onPick(file);
  };
  return (
    <>
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          take(event.dataTransfer.files[0]);
        }}
        className={cn(
          "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-accent p-4 text-body text-text-muted focus-within:ring-2 focus-within:ring-focus",
          busy && "cursor-default opacity-60",
        )}
      >
        <ImageUp aria-hidden className="size-6" />
        <span>วางรูปสลิป หรือแตะเพื่อเลือก</span>
        <input
          aria-label="รูปสลิป"
          type="file"
          accept="image/jpeg,image/png"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            take(event.target.files?.[0]);
            // The same file can be picked again after a refusal.
            event.target.value = "";
          }}
        />
      </label>
      {busy ? (
        <p className="flex items-center gap-2 text-small text-text-muted">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          <span>กำลังตรวจสลิป… อย่าปิดหน้านี้</span>
        </p>
      ) : null}
    </>
  );
}
