const thb = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
});

export function formatTHB(decimalString: string): string {
  return thb.format(Number(decimalString));
}

/** PS7: staff screens see the last 4 digits only; null once the number is purged. */
export function maskedPhone(last4: string | null): string {
  return last4 === null ? "ลบแล้ว (PDPA)" : `•••• ${last4}`;
}
