"use client";

import { usePublicVenue } from "../_hooks/usePublicSite";
import { PrivacyDialog } from "./PrivacyDialog";

/** 20+ notice always; the privacy notice and the © line once the venue is loaded. */
export function PublicFooter() {
  const venue = usePublicVenue();
  const data = venue.data;
  return (
    <footer className="border-t border-line-hairline bg-surface-bar">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-small text-text-muted md:px-8">
        <p className="flex items-center gap-2">
          <span className="rounded-pill border border-line-strong px-2 py-0.5 text-label text-text-body">20+</span>
          สำหรับผู้มีอายุ 20 ปีขึ้นไป
        </p>
        {data?.privacyNotice ? <PrivacyDialog notice={data.privacyNotice} /> : null}
        {data ? <p>{data.address ? `© ${data.name} · ${data.address}` : `© ${data.name}`}</p> : null}
      </div>
    </footer>
  );
}
