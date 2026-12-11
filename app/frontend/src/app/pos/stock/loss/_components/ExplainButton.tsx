"use client";

import { Button } from "@heroui/react";
import { MessageSquarePlus } from "lucide-react";
import type { ExplainTarget } from "../_lib/loss-detail";

export function ExplainButton({ target, onExplain }: Readonly<{ target: ExplainTarget; onExplain: (target: ExplainTarget) => void }>) {
  return (
    <Button size="sm" variant="ghost" onPress={() => onExplain(target)}>
      <MessageSquarePlus aria-hidden size={16} />
      ใส่เหตุผล
    </Button>
  );
}
