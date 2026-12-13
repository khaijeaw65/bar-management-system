import { Alert } from "@heroui/react";
import type { ReportAlert } from "../_lib/report-view";

export function ReportAlerts({ alerts }: Readonly<{ alerts: ReportAlert[] }>) {
  return alerts.map((alert) => (
    <Alert key={alert.title} status={alert.status} role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{alert.title}</Alert.Title>
        {alert.body === null ? null : <Alert.Description>{alert.body}</Alert.Description>}
      </Alert.Content>
    </Alert>
  ));
}
