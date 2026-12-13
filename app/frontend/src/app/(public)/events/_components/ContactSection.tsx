import type { PublicVenue } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import { MapPin, MessageCircle, Phone, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

const HEADING_ID = "public-contact-heading";
const linkClass = "text-text-accent underline";

export function ContactSection({ venue }: Readonly<{ venue: PublicVenue }>) {
  return (
    <section id="contact" aria-labelledby={HEADING_ID} className="flex scroll-mt-20 flex-col gap-3">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        ติดต่อ & เดินทาง
      </h2>
      <ul className="flex flex-col divide-y divide-line-hairline rounded-card border border-line-hairline bg-surface-card">
        {venue.address ? (
          <Row icon={<MapPin aria-hidden className="size-5" />}>
            <p className="text-body text-text-body">{venue.address}</p>
            {venue.gettingHereNote ? <p className="text-small text-text-muted">{venue.gettingHereNote}</p> : null}
            {venue.mapUrl ? (
              <a href={venue.mapUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-1 min-h-11 w-fit")}>
                เปิดแผนที่
              </a>
            ) : null}
          </Row>
        ) : null}
        {venue.phone ? (
          <Row icon={<Phone aria-hidden className="size-5" />}>
            <a href={`tel:${venue.phone}`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "min-h-11 w-fit")}>
              โทร {venue.phone}
            </a>
          </Row>
        ) : null}
        {venue.lineOaUrl ? (
          <Row icon={<MessageCircle aria-hidden className="size-5" />}>
            <a href={venue.lineOaUrl} target="_blank" rel="noreferrer" className={linkClass}>
              LINE — จองโต๊ะ / ถามอีเวนต์
            </a>
          </Row>
        ) : null}
        <Socials socials={venue.socials} />
      </ul>
    </section>
  );
}

function Socials({ socials }: Readonly<{ socials: PublicVenue["socials"] }>) {
  if (!socials?.instagram && !socials?.facebook) return null;
  return (
    <Row icon={<Share2 aria-hidden className="size-5" />}>
      <div className="flex flex-wrap gap-4">
        {socials.instagram ? (
          <a href={socials.instagram} target="_blank" rel="noreferrer" className={linkClass}>
            Instagram
          </a>
        ) : null}
        {socials.facebook ? (
          <a href={socials.facebook} target="_blank" rel="noreferrer" className={linkClass}>
            Facebook
          </a>
        ) : null}
      </div>
    </Row>
  );
}

function Row({ icon, children }: Readonly<{ icon: ReactNode; children: ReactNode }>) {
  return (
    <li className="flex gap-3 p-4">
      <span className="mt-0.5 shrink-0 text-text-muted">{icon}</span>
      <div className="flex min-w-0 flex-col gap-1">{children}</div>
    </li>
  );
}
