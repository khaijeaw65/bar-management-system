import { Alert } from "@heroui/react";
import type { BookingErrors } from "@/lib/reservations/form";
import { failureOf } from "@/lib/reservations/failure";

// AC 7 / P-10: how many fields are still in error (each message sits under its field), or why the server refused.
export function BookingAlert({ errors, failure }: Readonly<{ errors: BookingErrors; failure: { error: unknown } | null }>) {
  const count = Object.keys(errors).length;
  let shown = failure ? failureOf(failure.error) : null;
  if (count > 0) shown = { title: `ยังบันทึกไม่ได้ — แก้ ${count} จุด`, body: null };
  if (!shown) return null;

  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{shown.title}</Alert.Title>
        {shown.body ? <Alert.Description>{shown.body}</Alert.Description> : null}
      </Alert.Content>
    </Alert>
  );
}
