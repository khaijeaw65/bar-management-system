import { Card } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import type { Line, Tile, Tone } from "../_lib/report-view";

const TONES: Record<Tone, string> = { up: "text-success-fg", down: "text-text-danger", neutral: "text-text-muted" };

function Amount({ line, className }: Readonly<{ line: Line; className: string }>) {
  return (
    <span data-tone={line.tone} className={cn(className, line.tone && TONES[line.tone])}>
      {line.text}
    </span>
  );
}

// Local, not reports/_components/StatTile: that one only takes a numeric % delta.
export function ReportTile({ tile }: Readonly<{ tile: Tile }>) {
  return (
    <li aria-label={tile.label} className="min-w-0">
      <Card className="h-full p-2.5 md:p-4">
        <Card.Content className="flex flex-col gap-1">
          <span className="text-small text-text-muted">{tile.label}</span>
          <Amount line={tile.value} className="text-subhead font-bold tabular-nums lg:text-title" />
          {tile.detail === null ? null : <Amount line={tile.detail} className="text-small text-text-muted tabular-nums" />}
        </Card.Content>
      </Card>
    </li>
  );
}
