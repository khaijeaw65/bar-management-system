export function CardHead({ title, sub }: Readonly<{ title: string; sub: string }>) {
  return (
    <div className="flex flex-col gap-0.5">
      <h2 className="text-subhead">{title}</h2>
      <p className="text-small text-text-muted">{sub}</p>
    </div>
  );
}
