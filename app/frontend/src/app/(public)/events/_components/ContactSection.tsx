import type { PublicVenue } from "@bar/contracts";
import { buttonVariants } from "@heroui/react";
import { Map as MapIcon, MapPin, MessageCircle, Phone, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { HoursCard } from "./HoursCard";

const HEADING_ID = "public-contact-heading";
const linkClass = "text-text-accent underline";
const buttonClass = cn(buttonVariants({ variant: "secondary", size: "sm" }), "min-h-11");

/** "ติดต่อ & เดินทาง": the contact card and the opening hours, in one row on a wide screen (board `PH.contact`). */
export function ContactSection({ venue, now }: Readonly<{ venue: PublicVenue; now: Date }>) {
  return (
    <section id="contact" aria-labelledby={HEADING_ID} className="flex scroll-mt-20 flex-col gap-3">
      <h2 id={HEADING_ID} className="text-title text-text-body">
        ติดต่อ & เดินทาง
      </h2>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
        <ContactCard venue={venue} />
        <HoursCard hours={venue.hours} now={now} />
      </div>
    </section>
  );
}

function ContactCard({ venue }: Readonly<{ venue: PublicVenue }>) {
  const { address, gettingHereNote, phone, lineOaUrl, mapUrl, socials } = venue;
  const hasSocials = Boolean(socials?.instagram || socials?.facebook);
  if (!address && !phone && !lineOaUrl && !mapUrl && !hasSocials) return null;
  return (
    <div className="flex flex-col rounded-card border border-line-hairline bg-surface-card lg:min-w-0 lg:flex-1">
      <ul className="flex flex-col divide-y divide-line-hairline">
        {address ? (
          <Row icon={<MapPin aria-hidden className="size-5" />}>
            <p className="text-body text-text-body">{address}</p>
            {gettingHereNote ? <p className="text-small text-text-muted">{gettingHereNote}</p> : null}
          </Row>
        ) : null}
        {phone ? (
          <Row icon={<Phone aria-hidden className="size-5" />}>
            <p className="text-body text-text-body tabular-nums">{phone}</p>
          </Row>
        ) : null}
        {lineOaUrl ? (
          <Row icon={<MessageCircle aria-hidden className="size-5" />}>
            <p className="text-body text-text-body">LINE</p>
            <p className="text-small text-text-muted">จองโต๊ะ / ถามอีเวนต์</p>
          </Row>
        ) : null}
        <Socials socials={socials} />
      </ul>
      <Actions mapUrl={mapUrl} phone={phone} lineOaUrl={lineOaUrl} />
    </div>
  );
}

/** The card's buttons, held at its foot when the hours card is the taller one. */
function Actions({ mapUrl, phone, lineOaUrl }: Readonly<Pick<PublicVenue, "mapUrl" | "phone" | "lineOaUrl">>) {
  if (!mapUrl && !phone && !lineOaUrl) return null;
  return (
    <div className="mt-auto flex flex-wrap gap-2 p-4">
      {mapUrl ? (
        <a href={mapUrl} target="_blank" rel="noreferrer" className={buttonClass}>
          <MapIcon aria-hidden className="size-4" />
          เปิดแผนที่
        </a>
      ) : null}
      {phone ? (
        <a href={`tel:${phone}`} className={buttonClass}>
          <Phone aria-hidden className="size-4" />
          โทร {phone}
        </a>
      ) : null}
      {lineOaUrl ? (
        <a href={lineOaUrl} target="_blank" rel="noreferrer" className={buttonClass}>
          <MessageCircle aria-hidden className="size-4" />
          LINE
        </a>
      ) : null}
    </div>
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
