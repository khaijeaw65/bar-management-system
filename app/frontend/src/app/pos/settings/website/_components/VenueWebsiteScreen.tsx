"use client";

import { Skeleton } from "@heroui/react";
import { LoadError } from "@/components/ui/LoadError";
import { useVenueProfile } from "../_hooks/useVenueProfile";
import { GalleryGrid } from "./GalleryGrid";
import { VenueProfileForm } from "./VenueProfileForm";

export function VenueWebsiteScreen() {
  const profile = useVenueProfile();

  if (profile.isPending) {
    return (
      <div aria-busy="true" aria-label="กำลังโหลดหน้าเว็บร้าน" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Skeleton className="h-96 w-full rounded-card lg:col-span-2" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }
  if (profile.isError) return <LoadError onRetry={() => void profile.refetch()} />;

  return <VenueProfileForm profile={profile.data} gallery={<GalleryGrid photos={profile.data.photos} />} />;
}
