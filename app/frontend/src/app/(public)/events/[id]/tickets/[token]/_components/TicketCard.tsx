import type { TicketView } from "@bar/contracts";
import { Chip } from "@heroui/react";
import { QRCodeSVG } from "qrcode.react";
import { cn } from "@/lib/utils/cn";
import { bangkokMoment } from "../../../../_lib/bangkok";

interface TicketCardProps {
  ticket: TicketView;
  position: number;
  total: number;
}

/** One ticket: its door code as a QR and in large type; a used one fades (board `TK`). */
export function TicketCard({ ticket, position, total }: Readonly<TicketCardProps>) {
  const used = ticket.checkedInAt;
  return (
    <article
      aria-label={`ตั๋ว ${ticket.shortCode}`}
      className={cn(
        "flex flex-col items-center gap-3 rounded-card border border-line-hairline bg-surface-card p-4 text-center",
        used !== null && "opacity-60",
      )}
    >
      <span className="text-small text-text-muted">
        ใบที่ {position} / {total}
      </span>
      {/* P-9 / DR-042: the staff app scans the 6-character code itself. */}
      <div className="border-2 border-line-accent bg-qr-bg p-2 text-qr-ink">
        <QRCodeSVG
          value={ticket.shortCode}
          size={176}
          marginSize={4}
          bgColor="var(--qr-bg)"
          fgColor="var(--qr-ink)"
          role="img"
          aria-label={`QR ตั๋ว ${ticket.shortCode}`}
        />
      </div>
      <span className="text-heading tracking-caps text-text-body tabular-nums">{ticket.shortCode}</span>
      <Chip size="sm" variant="soft" color={used === null ? "success" : "default"}>
        {used === null ? "ใช้ได้" : `ใช้แล้ว ${bangkokMoment(used).clock}`}
      </Chip>
      <span className="text-small text-text-muted">แสดง QR นี้ที่ประตู · สแกนไม่ได้ให้บอกรหัส 6 ตัว</span>
    </article>
  );
}
