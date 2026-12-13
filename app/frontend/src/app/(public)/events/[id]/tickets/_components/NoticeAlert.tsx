import { Alert } from "@heroui/react";
import type { ReactNode } from "react";
import type { RefusalNotice } from "../_lib/ticket-refusal";

interface NoticeAlertProps {
  notice: RefusalNotice;
  /** Under the text, e.g. the venue's contact links. */
  children?: ReactNode;
}

export function NoticeAlert({ notice, children }: Readonly<NoticeAlertProps>) {
  return (
    <Alert status={notice.status} role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{notice.title}</Alert.Title>
        {notice.body ? <Alert.Description>{notice.body}</Alert.Description> : null}
        {children}
      </Alert.Content>
    </Alert>
  );
}
