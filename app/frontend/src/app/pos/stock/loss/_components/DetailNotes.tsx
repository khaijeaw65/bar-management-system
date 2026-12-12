// CD-17 detail footer: the claims these opens settled, and the card of known causes (no comp / void card — §8).
export function DetailNotes({ explained, overrides }: Readonly<{ explained: string[]; overrides: string[] }>) {
  return (
    <>
      {overrides.length > 0 ? (
        <ul aria-label="ยังมีของ" className="flex flex-col gap-1 text-small text-text-muted">
          {overrides.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
        </ul>
      ) : null}
      <section aria-label="ตัดออกมีเหตุผล" className="flex flex-col gap-1.5 rounded-card border border-line bg-surface-card p-4">
        <h2 className="text-label text-text-muted">ตัดออกมีเหตุผล</h2>
        {explained.length === 0 ? <p className="text-small text-text-muted">ยังไม่มี — กด ใส่เหตุผล ที่ภาชนะที่รู้สาเหตุ</p> : null}
        {explained.map((line, index) => (
          <p key={`${index}-${line}`} className="text-small tabular-nums text-text-body">{line}</p>
        ))}
      </section>
    </>
  );
}
