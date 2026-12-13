"use client";

import type { useCheckIn } from "../_hooks/useCheckIn";
import { CardHead } from "./CardHead";
import { CodeForm } from "./CodeForm";
import { InfoLine } from "./InfoLine";
import { ResultCard } from "./ResultCard";

interface CodeCardProps {
  checkIn: ReturnType<typeof useCheckIn>;
  /** No event to check against (loading, or none on sale). */
  disabled: boolean;
  /** The line under the form while there is no result. */
  hint: string;
  onSearch: () => void;
}

export function CodeCard({ checkIn, disabled, hint, onSearch }: Readonly<CodeCardProps>) {
  return (
    <section aria-label="ตรวจรหัส" className="flex flex-col gap-3 rounded-card bg-surface-card p-4">
      <CardHead title="ตรวจรหัส" sub="พิมพ์รหัส 6 ตัวจากหน้าจอลูกค้า" />
      <CodeForm
        code={checkIn.code}
        error={checkIn.codeError}
        pending={checkIn.pending}
        disabled={disabled}
        inputRef={checkIn.inputRef}
        onType={checkIn.type}
        onSubmit={checkIn.submit}
      />
      {checkIn.result === null ? (
        <InfoLine text={hint} />
      ) : (
        <ResultCard result={checkIn.result} onNext={checkIn.submit} onSearch={onSearch} />
      )}
    </section>
  );
}
