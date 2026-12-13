import { Alert } from "@heroui/react";
import { depositRefusals } from "./deposit";
import type { CheckoutFault } from "./useCheckout";

// P-6: every notice carries role="alert" — HeroUI `Alert` sets none (precedent SessionBody.tsx:61).
function Notice({ status, title, description }: Readonly<{ status: "warning" | "danger"; title?: string; description: string }>) {
  return (
    <Alert status={status} role="alert">
      <Alert.Content>
        {title ? <Alert.Title>{title}</Alert.Title> : null}
        <Alert.Description>{description}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

export function CheckoutNotice({ fault }: Readonly<{ fault: CheckoutFault }>) {
  if (fault === null) return null;
  if (typeof fault === "object") return <Notice status="danger" description={fault.invalid} />;
  if (fault === "promptpay") return <Notice status="warning" description="ยังไม่ได้ตั้งพร้อมเพย์ — ใช้เงินสด หรือตั้งค่าก่อน" />;
  if (fault === "network") {
    return <Notice status="danger" title="สร้าง QR ไม่สำเร็จ ลองอีกครั้ง" description="ยังไม่ได้ล็อกยอด — กดสร้าง QR อีกครั้งได้ ระบบไม่สร้างซ้ำ" />;
  }
  if (fault === "failed") return <Notice status="danger" description="ชำระเงินไม่สำเร็จ ลองอีกครั้ง" />;
  return <Notice status="warning" {...depositRefusals[fault]} />;
}
