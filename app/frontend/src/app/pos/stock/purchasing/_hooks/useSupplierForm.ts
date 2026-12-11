"use client";

import type { Supplier } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { archiveSupplier, createSupplier, updateSupplier } from "@/lib/api/purchasing";
import { checkSupplier, draftOf, type SupplierDraft } from "../_lib/supplier-form";
import { isRefusal, usePurchasingWrite } from "./usePurchasingWrite";

const NAME_TAKEN = "มีผู้ขายชื่อนี้แล้ว";

/** P-3: the drawer's draft, client checks, save (POST / PATCH) and ปิดใช้งาน (archive after a confirm). */
export function useSupplierForm(supplier: Supplier | null, creditDays: number, onSaved: (saved: Supplier) => void, onClose: () => void) {
  const write = usePurchasingWrite();
  const [draft, setDraft] = useState<SupplierDraft>(() => draftOf(supplier, creditDays));
  const [feedback, setFeedback] = useState<{ tried: boolean; nameTaken: boolean; form: string | null }>({ tried: false, nameTaken: false, form: null });
  const [confirming, setConfirming] = useState(false);
  const check = checkSupplier(draft);

  const saving = useMutation({
    mutationFn: (body: NonNullable<typeof check.body>) => (supplier ? updateSupplier(supplier.id, body) : createSupplier(body)),
    onSuccess: async (saved) => {
      toast.success("บันทึกผู้ขายแล้ว", { description: saved.name });
      onSaved(saved);
      onClose();
      await write.refresh();
    },
    onError: (error) => {
      if (isRefusal(error) && error.code === "SUPPLIER_NAME_TAKEN") setFeedback({ tried: true, nameTaken: true, form: null });
      else if (isRefusal(error) && error.status === 400) setFeedback({ tried: true, nameTaken: false, form: error.message });
      else write.failed(error);
    },
  });

  const archiving = useMutation({
    mutationFn: (id: string) => archiveSupplier(id),
    onSuccess: async (archived) => {
      toast.success(`ปิดใช้งาน ${archived.name} แล้ว`);
      setConfirming(false);
      onClose();
      await write.refresh();
    },
    onError: (error) => {
      setConfirming(false);
      write.failed(error);
    },
  });

  const errors = feedback.tried ? check.errors : {};
  return {
    draft,
    set: (patch: Partial<SupplierDraft>) => {
      setDraft((current) => ({ ...current, ...patch }));
      if (patch.name !== undefined) setFeedback((current) => ({ ...current, nameTaken: false, form: null }));
    },
    errors: { ...errors, name: errors.name ?? (feedback.nameTaken ? NAME_TAKEN : undefined) },
    formError: feedback.form,
    pending: saving.isPending || archiving.isPending,
    save: () => {
      setFeedback((current) => ({ ...current, tried: true }));
      if (check.body) saving.mutate(check.body);
    },
    confirming,
    askArchive: () => setConfirming(true),
    cancelArchive: () => setConfirming(false),
    archive: () => {
      if (supplier) archiving.mutate(supplier.id);
    },
  };
}
