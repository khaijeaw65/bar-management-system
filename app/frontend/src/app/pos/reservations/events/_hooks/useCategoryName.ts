"use client";

import { CreateEventCategorySchema } from "@bar/contracts";
import { useRef, useState } from "react";
import { failureOf } from "../_lib/failure";

// One name input: validated by the contract, the server's refusal shown under it, never sent twice.
export function useCategoryName(initial: string, save: (name: string) => Promise<unknown>, onUnchanged: () => void) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  const change = (next: string) => {
    setValue(next);
    setError(null);
  };

  const submit = async () => {
    const parsed = CreateEventCategorySchema.safeParse({ name: value });
    if (!parsed.success) return setError(parsed.error.issues.map((issue) => issue.message).join(" · "));
    if (parsed.data.name === initial) return onUnchanged();
    if (sending.current) return;
    sending.current = true;
    try {
      await save(parsed.data.name);
      setValue(initial);
    } catch (refused) {
      setError(failureOf(refused).title);
    } finally {
      sending.current = false;
    }
  };

  return { value, error, change, submit: () => void submit() };
}
