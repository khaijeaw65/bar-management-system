import { Chip } from "@heroui/react";

// รอตรวจทาน (warning) / ตรวจทานแล้ว (success), the board's dot Badge.
export function ReviewBadge({ isReviewed }: Readonly<{ isReviewed: boolean }>) {
  return (
    <Chip size="sm" variant="soft" color={isReviewed ? "success" : "warning"} className="shrink-0">
      {isReviewed ? "ตรวจทานแล้ว" : "รอตรวจทาน"}
    </Chip>
  );
}
