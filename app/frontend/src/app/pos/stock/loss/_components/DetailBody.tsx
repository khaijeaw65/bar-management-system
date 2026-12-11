import { Alert } from "@heroui/react";
import type { ExplainTarget, LossDetailView } from "../_lib/loss-detail";
import { ContainerCards } from "./ContainerCards";
import { ContainerTable } from "./ContainerTable";
import { DetailNotes } from "./DetailNotes";
import { LossEmpty } from "./LossStates";

// CD-17 detail·6 / ·7: the period line and sums, the sold-beyond warning, the containers, then the notes.
export function DetailBody({ view, phone, onExplain }: Readonly<{ view: LossDetailView; phone: boolean; onExplain: (target: ExplainTarget) => void }>) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-body tabular-nums text-text-muted">
        <span>{view.periodLine}</span>
        <span>{view.sumOpened}</span>
        <span className="text-body-strong text-text-body">{view.sumMissing}</span>
      </div>
      {view.alert ? (
        <Alert status="warning" role="alert">
          <Alert.Content>
            <Alert.Title>{view.alert.title}</Alert.Title>
            <Alert.Description>{view.alert.body}</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}
      {view.rows.length === 0 ? <LossEmpty /> : null}
      {view.rows.length > 0 && phone ? <ContainerCards rows={view.rows} onExplain={onExplain} /> : null}
      {view.rows.length > 0 && !phone ? <ContainerTable rows={view.rows} onExplain={onExplain} /> : null}
      <DetailNotes explained={view.explained} overrides={view.overrides} />
    </div>
  );
}
