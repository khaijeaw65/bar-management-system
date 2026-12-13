"use client";

import type { ExpenseCategory } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { FinanceDialogFrame } from "../../_components/FinanceDialogFrame";
import { FinanceField } from "../../_components/FinanceField";

interface CategoryNameDialogProps {
  category: ExpenseCategory | null;
  pending: boolean;
  serverErrors: string[];
  onSave: (name: string) => void;
  onClose: () => void;
}

// recurring·5: add a category (เพิ่มหมวด) or rename one (เปลี่ยนชื่อหมวด).
export function CategoryNameDialog({ category, pending, serverErrors, onSave, onClose }: Readonly<CategoryNameDialogProps>) {
  const [name, setName] = useState(category ? category.name : "");
  const [error, setError] = useState<string | null>(null);
  const save = () => (name.trim() === "" ? setError("กรอกชื่อหมวด") : onSave(name.trim()));
  const actions = (
    <>
      <Button variant="secondary" fullWidth isDisabled={pending} onPress={onClose}>ยกเลิก</Button>
      <Button fullWidth isPending={pending} onPress={save}>
        {category ? <Check aria-hidden size={16} /> : <Plus aria-hidden size={16} />}
        {category ? "บันทึก" : "เพิ่มหมวด"}
      </Button>
    </>
  );
  return (
    <FinanceDialogFrame heading={category ? "เปลี่ยนชื่อหมวด" : "เพิ่มหมวด"} actions={actions} onClose={onClose}>
      {serverErrors.length > 0 ? (
        <Alert status="danger" role="alert"><Alert.Content><Alert.Title>{serverErrors.join(" · ")}</Alert.Title></Alert.Content></Alert>
      ) : null}
      <FinanceField label="ชื่อหมวด" value={name} error={error} placeholder="เช่น ค่าการตลาด" onChange={(text) => { setName(text); setError(null); }} />
    </FinanceDialogFrame>
  );
}
