"use client";

import type { PublicVenue } from "@bar/contracts";
import { useSwipeIndex } from "../_hooks/useSwipeIndex";

const HEADING_ID = "public-about-heading";

export function AboutSection({ aboutText, photos }: Readonly<Pick<PublicVenue, "aboutText" | "photos">>) {
  if (aboutText === null && photos.length === 0) return null;
  return (
    <section id="about" aria-labelledby={HEADING_ID} className="flex scroll-mt-20 flex-col gap-3">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        เกี่ยวกับร้าน
      </h2>
      {aboutText ? <p className="whitespace-pre-line text-body text-text-muted">{aboutText}</p> : null}
      {photos.length > 0 ? <Gallery photos={photos} /> : null}
    </section>
  );
}

/** Up to 8 photos: a wrapped grid on a wide screen, a swipe row on a phone. */
function Gallery({ photos }: Readonly<{ photos: PublicVenue["photos"] }>) {
  const swipe = useSwipeIndex(photos.length);
  return (
    <>
      <ul onScroll={swipe.onScroll} className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-4 md:px-0">
        {photos.map((photo, index) => (
          <li key={photo.id} className="w-40 shrink-0 snap-start md:w-auto">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 URL (P-1) */}
            <img src={photo.url} alt={`รูปบรรยากาศร้าน ${index + 1}`} className="aspect-4/3 w-full rounded-card object-cover" />
          </li>
        ))}
      </ul>
      <p className="text-small text-text-faint md:hidden">
        ปัดดูรูป · {swipe.index} / {photos.length}
      </p>
    </>
  );
}
