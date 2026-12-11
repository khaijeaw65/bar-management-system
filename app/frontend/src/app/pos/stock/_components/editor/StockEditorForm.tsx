"use client";

import type { StockListItem } from "@bar/contracts";
import { Alert } from "@heroui/react";
import type { StockDraft, StockErrors } from "../../_lib/draft";
import { AlertSection } from "./AlertSection";
import { ContainerSection } from "./ContainerSection";
import { PurchaseSection } from "./PurchaseSection";
import { StockBasicsSection } from "./StockBasicsSection";
import { UntrackedNote } from "./UntrackedNote";

export function StockEditorForm({
  item,
  draft,
  errors,
  unitLocked,
  onChange,
}: Readonly<{
  item?: StockListItem;
  draft: StockDraft;
  errors: StockErrors;
  unitLocked: boolean;
  onChange: (changes: Partial<StockDraft>) => void;
}>) {
  const errorCount = Object.keys(errors).length;
  const tracked = draft.category !== "C";

  return (
    <>
      {errorCount > 0 ? (
        <Alert status="danger" role="alert">
          <Alert.Content>
            <Alert.Title>ยังบันทึกไม่ได้ — แก้ {errorCount} จุดที่ทำเครื่องหมายไว้</Alert.Title>
          </Alert.Content>
        </Alert>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        <StockBasicsSection draft={draft} errors={errors} isNew={!item} unitLocked={unitLocked} onChange={onChange} />
        {tracked ? <ContainerSection item={item} draft={draft} errors={errors} onChange={onChange} /> : <UntrackedNote />}
        {tracked ? (
          <div className="flex flex-col gap-4">
            <AlertSection draft={draft} errors={errors} onChange={onChange} />
            <PurchaseSection draft={draft} errors={errors} onChange={onChange} />
          </div>
        ) : null}
      </div>
    </>
  );
}
