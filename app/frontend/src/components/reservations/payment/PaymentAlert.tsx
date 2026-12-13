import { Alert } from "@heroui/react";

/** A danger Alert in the sheet / dialog: a refusal and what to do about it. */
export function PaymentAlert({ title, body }: Readonly<{ title: string; body?: string }>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {body ? <Alert.Description>{body}</Alert.Description> : null}
      </Alert.Content>
    </Alert>
  );
}
