import { Alert } from "@heroui/react";
import { failureOf } from "../../_lib/failure";
import type { DraftErrors } from "../../_lib/form";

// cms·6 / ·7: the fields still in error, or why the server refused.
export function EditorAlert({ errors, failure }: Readonly<{ errors: DraftErrors; failure: { error: unknown } | null }>) {
  const messages = Object.values(errors);
  let shown = failure ? failureOf(failure.error) : null;
  if (messages.length > 0) shown = { title: `ยังบันทึกไม่ได้ — แก้ ${messages.length} จุด`, body: messages.join(" · ") };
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
