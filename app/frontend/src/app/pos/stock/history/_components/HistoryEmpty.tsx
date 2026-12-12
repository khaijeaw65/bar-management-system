export function HistoryEmpty() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <p className="text-subhead">ไม่มีรายการ</p>
      <p className="max-w-120 text-small text-text-muted">ยังไม่มีการเคลื่อนไหวของสต็อกในตัวกรองนี้</p>
    </div>
  );
}
