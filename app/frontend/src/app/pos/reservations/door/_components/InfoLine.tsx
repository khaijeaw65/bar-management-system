import { Info, type LucideIcon } from "lucide-react";

export function InfoLine({ text, icon: Icon = Info }: Readonly<{ text: string; icon?: LucideIcon }>) {
  return (
    <p className="flex items-start gap-2 rounded-card bg-info-bg px-3 py-2.5 text-small text-info-fg">
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{text}</span>
    </p>
  );
}
