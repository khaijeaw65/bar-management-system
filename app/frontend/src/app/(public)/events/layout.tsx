import { PublicShell } from "./_components/PublicShell";

// P-1: the public venue site has its own shell — no POS rail, no session gate.
export default function PublicEventsLayout({ children }: LayoutProps<"/events">) {
  return <PublicShell>{children}</PublicShell>;
}
