"use client";

import { SearchField } from "@heroui/react";
import { SearchX } from "lucide-react";
import { useTicketSearch } from "../_hooks/useTicketSearch";
import { CardHead } from "./CardHead";
import { InfoLine } from "./InfoLine";
import { SearchRow } from "./SearchRow";

interface SearchCardProps {
  eventId: string | undefined;
  term: string;
  /** A check-in is in flight. */
  pending: boolean;
  onTerm: (term: string) => void;
  onCheckIn: (code: string) => void;
}

function SearchResults({ eventId, term, pending, onCheckIn }: Readonly<Omit<SearchCardProps, "onTerm">>) {
  const { q, active, query } = useTicketSearch(eventId, term);
  if (!active) return null;
  if (query.isError) return <p role="alert" className="text-small text-text-danger">ค้นไม่สำเร็จ — ลองอีกครั้ง</p>;
  if (!query.data) return null;
  if (query.data.length === 0) {
    return <InfoLine icon={SearchX} text={`ไม่พบผู้ซื้อชื่อ "${q}" ในงานนี้ — ลองเบอร์โทร หรือให้ลูกค้าเปิดลิงก์ตั๋ว`} />;
  }
  return (
    <ul aria-label="ผลค้นหา" className="overflow-hidden rounded-card border border-line">
      {query.data.map((row) => (
        <SearchRow key={row.shortCode} row={row} disabled={pending} onCheckIn={onCheckIn} />
      ))}
    </ul>
  );
}

// door·6–7: when the code cannot be typed.
export function SearchCard({ eventId, term, pending, onTerm, onCheckIn }: Readonly<SearchCardProps>) {
  return (
    <section aria-label="ค้นชื่อ / เบอร์" className="flex flex-col gap-3 rounded-card bg-surface-card p-4">
      <CardHead title="ค้นชื่อ / เบอร์" sub="เมื่อพิมพ์รหัสไม่ได้" />
      <SearchField aria-label="ค้นชื่อ / เบอร์" value={term} onChange={onTerm} isDisabled={eventId === undefined} autoFocus>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="ชื่อ หรือ 4 ตัวท้ายของเบอร์" maxLength={50} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      <SearchResults eventId={eventId} term={term} pending={pending} onCheckIn={onCheckIn} />
    </section>
  );
}
