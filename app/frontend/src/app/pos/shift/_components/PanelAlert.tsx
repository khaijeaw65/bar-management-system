import { Alert, Button } from "@heroui/react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface PanelAlertProps {
  status: "danger" | "warning";
  title: string;
  body: ReactNode;
  action: string;
  icon: LucideIcon;
  isPending?: boolean;
  onAction: () => void;
}

// ·13 / ·14: an Alert inside the step panel with one action under it.
export function PanelAlert({ status, title, body, action, icon: Icon, isPending = false, onAction }: Readonly<PanelAlertProps>) {
  return (
    <div className="flex flex-col items-start gap-2.5">
      <Alert status={status} className="w-full">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{title}</Alert.Title>
          <Alert.Description>{body}</Alert.Description>
        </Alert.Content>
      </Alert>
      <Button variant="secondary" isPending={isPending} isDisabled={isPending} onPress={onAction}>
        <Icon aria-hidden size={16} />
        {action}
      </Button>
    </div>
  );
}
