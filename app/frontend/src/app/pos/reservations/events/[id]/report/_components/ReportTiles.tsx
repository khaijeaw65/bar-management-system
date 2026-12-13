import type { Tile } from "../_lib/report-view";
import { ReportTile } from "./ReportTile";

export function ReportTiles({ tiles }: Readonly<{ tiles: Tile[] }>) {
  return (
    <ul aria-label="ตัวเลขช่วงงาน" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
      {tiles.map((tile) => (
        <ReportTile key={tile.label} tile={tile} />
      ))}
    </ul>
  );
}
