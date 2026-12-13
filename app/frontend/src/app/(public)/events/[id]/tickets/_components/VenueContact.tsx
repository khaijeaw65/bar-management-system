// P-6: the venue's LINE link and phone, each left out when the venue has none.

interface VenueContactProps {
  lineOaUrl: string | null;
  phone: string | null;
}

/** "0812340000" → "081-234-0000"; any other shape is shown as written. */
const phoneLabel = (phone: string) =>
  /^0\d{9}$/.test(phone) ? `${phone.slice(0, 3)}-${phone.slice(3, 6)}-${phone.slice(6)}` : phone;

export function VenueContact({ lineOaUrl, phone }: Readonly<VenueContactProps>) {
  return (
    <p className="flex flex-wrap gap-3 text-small">
      {lineOaUrl ? (
        <a href={lineOaUrl} target="_blank" rel="noreferrer" className="underline">
          LINE
        </a>
      ) : null}
      {phone ? (
        <a href={`tel:${phone}`} className="underline tabular-nums">
          {phoneLabel(phone)}
        </a>
      ) : null}
    </p>
  );
}
