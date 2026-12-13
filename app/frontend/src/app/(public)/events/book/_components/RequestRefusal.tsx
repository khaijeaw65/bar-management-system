import { Alert } from "@heroui/react";
import type { RefusalCopy } from "../../_lib/refusal";
import type { CheckSummary } from "../../_lib/request-form";

/** The one Alert above the send button: the client checks' summary, else why the server refused (P-7). */
export function RequestRefusal({ summary, refusal }: Readonly<{ summary: CheckSummary | null; refusal: RefusalCopy | null }>) {
  const shown = summary ? { status: "danger" as const, title: summary.title, body: summary.body, contact: null } : refusal;
  if (!shown) return null;
  return (
    <Alert status={shown.status} role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{shown.title}</Alert.Title>
        {shown.body ? (
          <Alert.Description>
            {shown.body}
            {shown.contact ? (
              <>
                {" "}
                <a href={shown.contact.href} target="_blank" rel="noreferrer" className="underline">
                  {shown.contact.text.trim()}
                </a>
              </>
            ) : null}
          </Alert.Description>
        ) : null}
      </Alert.Content>
    </Alert>
  );
}
