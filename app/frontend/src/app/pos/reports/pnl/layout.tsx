import { Suspense, type ReactNode } from "react";

// P-1: one page family under /pos/reports/pnl. Suspense: the pages read the shared month from useSearchParams (P-2).
export default function PnlLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <Suspense fallback={null}>{children}</Suspense>
    </section>
  );
}
