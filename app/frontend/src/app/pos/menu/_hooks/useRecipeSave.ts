"use client";

import type { MenuItem } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { replaceVariantRecipe } from "@/lib/api/menu";
import type { MenuDraft } from "../_lib/draft";
import { changedVariants, linesOf, requestOf, savedVariantId, type RecipeDraft } from "../_lib/recipe";

interface RecipeJob {
  variantId: string | null;
  variantName: string;
  body: ReturnType<typeof requestOf>;
}

export interface RecipeFailure {
  variantName: string;
  reason: string;
}

function reasonOf(error: unknown): string {
  if (!(error instanceof ApiError) || error.status === 0) return "เชื่อมต่อไม่ได้";
  if (error.code === "INVENTORY_ITEM_ARCHIVED") return "เพิ่มรายการที่ปิดใช้งานแล้วไม่ได้";
  if (error.code === "NOT_FOUND") return "ไม่พบตัวเลือกหรือรายการสต็อก";
  return error.message;
}

/**
 * P-9 / P-12: after the menu save, one PUT per changed option, one at a time in form order. A failure stops the run;
 * retry resumes from that option (the menu is never sent again; PUT is safe to repeat).
 */
export function useRecipeSave({ menu, base, draft }: Readonly<{ menu: MenuDraft; base: RecipeDraft; draft: RecipeDraft }>) {
  const router = useRouter();
  const [remaining, setRemaining] = useState<{ saved: MenuItem; jobs: RecipeJob[] } | null>(null);
  const [failure, setFailure] = useState<RecipeFailure | null>(null);
  const [running, setRunning] = useState(false);

  const stop = (saved: MenuItem, jobs: RecipeJob[], failed: RecipeFailure) => {
    setRemaining({ saved, jobs });
    setFailure(failed);
    setRunning(false);
  };

  const run = async (saved: MenuItem, jobs: RecipeJob[]) => {
    setRunning(true);
    setFailure(null);
    for (const [index, job] of jobs.entries()) {
      if (job.variantId === null) return stop(saved, jobs.slice(index), { variantName: job.variantName, reason: "ไม่พบตัวเลือก" });
      try {
        await replaceVariantRecipe(job.variantId, job.body);
      } catch (error) {
        return stop(saved, jobs.slice(index), { variantName: job.variantName, reason: reasonOf(error) });
      }
    }
    setRemaining(null);
    setRunning(false);
    // The last step of the whole Save: menu stored, every changed recipe sent.
    toast.success("บันทึกเมนูแล้ว", { description: `${saved.name} · ${saved.variants.length} ตัวเลือก` });
    router.push(`/pos/menu?highlight=${saved.id}`);
  };

  return {
    failure,
    running,
    unfinished: remaining !== null,
    start: (saved: MenuItem) =>
      void run(
        saved,
        changedVariants(menu, base, draft).map((variant) => ({
          variantId: savedVariantId(variant, saved, menu),
          variantName: variant.name.trim(),
          body: requestOf(linesOf(draft, variant.key)),
        })),
      ),
    retry: () => {
      if (remaining && !running) void run(remaining.saved, remaining.jobs);
    },
  };
}
