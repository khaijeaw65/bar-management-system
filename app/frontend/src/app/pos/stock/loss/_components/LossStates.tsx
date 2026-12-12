export function LossEmpty() {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-surface-card px-6 py-12 text-center">
      <p className="text-subhead">ยังไม่มีการเปิดของใหม่ในช่วงนี้</p>
      <p className="max-w-120 text-small text-text-muted">
        ให้บาร์กด เปิดของใหม่ ที่รายการสต็อกทุกครั้งที่เปิดขวด ถัง หรือแพ็คใหม่ — ระบบจะเทียบกับยอดขายให้เอง
      </p>
    </div>
  );
}
