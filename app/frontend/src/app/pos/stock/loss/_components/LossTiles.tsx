import type { LossTile } from "../_lib/loss-copy";

export function LossTiles({ tiles }: Readonly<{ tiles: LossTile[] }>) {
  return (
    <div role="group" aria-label="สรุปของหาย" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((tile) => (
        <article key={tile.label} className="flex min-w-0 flex-col gap-1 rounded-card bg-surface-card p-4">
          <span className="text-small text-text-muted">{tile.label}</span>
          <span className="truncate text-title tabular-nums">{tile.value}</span>
          {tile.sub ? <span className="truncate text-small text-text-muted">{tile.sub}</span> : null}
        </article>
      ))}
    </div>
  );
}
