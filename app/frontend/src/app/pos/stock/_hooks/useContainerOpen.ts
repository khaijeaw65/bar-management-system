"use client";

import type { ContainerOpenResult, StockListItem } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api/errors";
import { openContainer, undoContainerOpen } from "@/lib/api/inventory";
import {
  OPEN_FAILED,
  openedToast,
  openRefused,
  UNDO_REFUSED,
  undoneToast,
  type ToastCopy,
  type WithContainer,
} from "../_lib/open-copy";

type ToastOptions = Parameters<typeof toast.success>[1];

export type OpenableItem = WithContainer<StockListItem>;

// P-7: the toasts that carry เลิกทำ stay 5 s — the server's undo window (BRIEF-094 P-4).
const UNDO_TIMEOUT_MS = 5000;

function show(copy: ToastCopy, options: ToastOptions = {}): string {
  const withBody = { ...options, description: copy.description };
  if (copy.tone === "success") return toast.success(copy.title, withBody);
  if (copy.tone === "warning") return toast.warning(copy.title, withBody);
  if (copy.tone === "info") return toast.info(copy.title, withBody);
  return toast.danger(copy.title, withBody);
}

// A lost connection, a server fault or an unreadable answer may or may not have saved: the same clientKey makes a
// retry safe (BRIEF-094 P-1). Only a refusal the server explained (another 4xx) is final.
function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

/** P-8: one clientKey per tap, the row locked while its POST runs, toast + refetch after, undo by DELETE. */
export function useContainerOpen() {
  const client = useQueryClient();
  const inFlight = useRef(new Set<string>());
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const opening = useMutation({
    mutationFn: (input: { id: string; clientKey: string }) => openContainer(input.id, input.clientKey),
  });
  const undoing = useMutation({ mutationFn: (openId: string) => undoContainerOpen(openId) });

  const refresh = () => client.invalidateQueries({ queryKey: ["inventory", "items"] });

  async function undo(item: OpenableItem, openId: string): Promise<void> {
    try {
      await undoing.mutateAsync(openId);
      show(undoneToast(item));
    } catch {
      // P-7: any undo error (409 window passed, 403 not the opener, network) reads the same to the bartender.
      show(UNDO_REFUSED);
    }
    await refresh();
  }

  function announce(item: OpenableItem, result: ContainerOpenResult): void {
    setFreshId(item.id);
    const key = show(openedToast(item, result), {
      timeout: UNDO_TIMEOUT_MS,
      actionProps: {
        children: "เลิกทำ",
        onPress: () => {
          toast.close(key);
          void undo(item, result.id);
        },
      },
      onClose: () => setFreshId((current) => (current === item.id ? null : current)),
    });
  }

  async function fail(item: OpenableItem, clientKey: string, error: unknown): Promise<void> {
    if (isRefusal(error)) {
      show(openRefused(error.message));
      await refresh();
      return;
    }
    const key = show(OPEN_FAILED, {
      actionProps: {
        children: "ลองอีกครั้ง",
        onPress: () => {
          toast.close(key);
          void send(item, clientKey);
        },
      },
    });
  }

  async function send(item: OpenableItem, clientKey: string): Promise<void> {
    if (inFlight.current.has(item.id)) return;
    inFlight.current.add(item.id);
    setPendingId(item.id);
    try {
      announce(item, await opening.mutateAsync({ id: item.id, clientKey }));
      await refresh();
    } catch (error) {
      await fail(item, clientKey, error);
    } finally {
      inFlight.current.delete(item.id);
      setPendingId((current) => (current === item.id ? null : current));
    }
  }

  return {
    open: (item: OpenableItem) => void send(item, crypto.randomUUID()),
    pendingId,
    freshId,
  };
}

export type ContainerOpener = ReturnType<typeof useContainerOpen>;
