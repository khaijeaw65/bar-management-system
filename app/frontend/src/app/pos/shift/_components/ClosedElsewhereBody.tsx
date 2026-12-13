import Link from "next/link";

// ·14 body: "ยอดด้านล่างเป็นยอดก่อนปิด" stays first (BRIEF-130 locked lines match it by regex); the summary's place is a link (BRIEF-133 P-6).
export function ClosedElsewhereBody() {
  return (
    <>
      ยอดด้านล่างเป็นยอดก่อนปิด · สรุปอยู่ที่{" "}
      <Link href="/pos/reports/shifts" className="underline underline-offset-2">
        รายงาน › ประวัติกะ
      </Link>
    </>
  );
}
