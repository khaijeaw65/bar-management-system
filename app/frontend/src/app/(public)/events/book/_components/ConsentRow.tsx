import { Checkbox, Label } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import { PrivacyDialog } from "../../_components/PrivacyDialog";

const CONSENT = "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อติดต่อเรื่องการจองนี้ · ลบเบอร์โทรภายใน 30 วันหลังวันจอง";

interface ConsentRowProps {
  checked: boolean;
  error?: string;
  privacyNotice: string | null;
  onChange: (consent: boolean) => void;
}

/** R16 / P-9 / P-13: a labelled, unticked consent with the privacy notice beside it. */
export function ConsentRow({ checked, error, privacyNotice, onChange }: Readonly<ConsentRowProps>) {
  return (
    <div className="flex flex-col gap-1">
      <Checkbox isSelected={checked} isInvalid={error !== undefined} onChange={onChange}>
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label className={cn("text-small", error ? "text-text-danger" : "text-text-muted")}>{CONSENT}</Label>
        </Checkbox.Content>
      </Checkbox>
      {error ? <p className="pl-7 text-small text-text-danger">{error}</p> : null}
      {privacyNotice ? (
        <div className="pl-7">
          <PrivacyDialog notice={privacyNotice} />
        </div>
      ) : null}
    </div>
  );
}
