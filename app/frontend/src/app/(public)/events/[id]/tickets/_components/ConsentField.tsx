import { Checkbox, Label } from "@heroui/react";
import { cn } from "@/lib/utils/cn";
import { PrivacyDialog } from "../../../_components/PrivacyDialog";

const CONSENT = "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อออกตั๋วและตรวจที่ประตู · ลบเบอร์โทร 30 วันหลังวันงาน";

interface ConsentFieldProps {
  checked: boolean;
  invalid: boolean;
  privacyNotice: string | null;
  onChange: (consent: boolean) => void;
}

/** P-6: the ticket consent, unticked, with the venue's privacy notice beside it. */
export function ConsentField({ checked, invalid, privacyNotice, onChange }: Readonly<ConsentFieldProps>) {
  return (
    <div className="flex flex-col gap-1">
      <Checkbox isSelected={checked} isInvalid={invalid} onChange={onChange}>
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label className={cn("text-small", invalid ? "text-text-danger" : "text-text-muted")}>{CONSENT}</Label>
        </Checkbox.Content>
      </Checkbox>
      {privacyNotice ? (
        <div className="pl-7">
          <PrivacyDialog notice={privacyNotice} />
        </div>
      ) : null}
    </div>
  );
}
