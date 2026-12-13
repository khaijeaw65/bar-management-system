"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { usePermissions } from "@/lib/permissions/usePermissions";

// P-1: the page opens for reservation:write or event:manage; a person with only event:manage goes on to อีเวนต์.
export function useBookingsAccess(): boolean {
  const router = useRouter();
  const { status, can } = usePermissions();
  const allowed = status === "ready" && can("reservation:write");
  const sendOn = status === "ready" && !allowed;

  useEffect(() => {
    if (sendOn) router.replace("/pos/reservations/events");
  }, [router, sendOn]);

  return allowed;
}
