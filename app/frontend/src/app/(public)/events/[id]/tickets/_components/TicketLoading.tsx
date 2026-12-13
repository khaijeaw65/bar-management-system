import { Spinner } from "@heroui/react";

export function TicketLoading() {
  return (
    <div role="status" aria-label="กำลังโหลด" className="flex justify-center py-16">
      <Spinner size="lg" />
    </div>
  );
}
