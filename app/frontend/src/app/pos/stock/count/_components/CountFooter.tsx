import { Info } from "lucide-react";
import type { ReactNode } from "react";

// The sheet's and the variance's bottom bar: a note on the left, the actions on the right (full width on a phone).
export function CountFooter({ note, children }: Readonly<{ note: string; children: ReactNode }>) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
      <span className="flex min-w-0 flex-1 basis-full items-center gap-1.5 text-small text-text-faint md:basis-auto">
        <Info aria-hidden className="size-4 shrink-0" />
        {note}
      </span>
      <div className="grid w-full grid-cols-2 gap-2 md:w-96">{children}</div>
    </div>
  );
}
