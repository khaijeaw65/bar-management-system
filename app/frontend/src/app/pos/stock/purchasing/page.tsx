import { redirect } from "next/navigation";

// BRIEF-107 P-1: จัดซื้อ opens on its PO list.
export default function PurchasingPage() {
  redirect("/pos/stock/purchasing/orders");
}
