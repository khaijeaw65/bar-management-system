import { Card } from "@heroui/react";
import type { ReactNode } from "react";

export function EditorSection({ title, note, children }: Readonly<{ title: string; note?: string; children: ReactNode }>) {
  return (
    <Card>
      <Card.Header>
        <Card.Title className="text-heading">
          {title}
          {note ? <small className="ml-2 text-small font-normal text-text-muted">{note}</small> : null}
        </Card.Title>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">{children}</Card.Content>
    </Card>
  );
}
