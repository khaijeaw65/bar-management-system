import { ArrowRightLeft } from "lucide-react";

// The drawer's "what happens" line (board .info): the effect, or how many fields still need fixing.
export function EffectLine({ text }: Readonly<{ text: string }>) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-surface-raised px-3 py-2 text-small tabular-nums text-text-body">
      <ArrowRightLeft aria-hidden size={16} className="mt-0.5 shrink-0 text-text-muted" />
      <span>{text}</span>
    </p>
  );
}
