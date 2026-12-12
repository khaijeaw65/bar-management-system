"use client";

import type { VenueProfile } from "@bar/contracts";
import { Alert, Button } from "@heroui/react";
import type { ReactNode } from "react";
import { SettingsSection } from "../../_components/SettingsSection";
import { useVenueProfileForm } from "../_hooks/useVenueProfileForm";
import { BookingFields } from "./BookingFields";
import { HoursField } from "./HoursField";
import { ProfileFields } from "./ProfileFields";
import { VenueCoverField } from "./VenueCoverField";

function Problem({ text }: Readonly<{ text: string }>) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Content>
        <Alert.Description>{text}</Alert.Description>
      </Alert.Content>
    </Alert>
  );
}

// cms ·10 / ·18: photos + profile on the left, hours + booking on the right; one บันทึก for everything but the gallery (P-5).
export function VenueProfileForm({ profile, gallery }: Readonly<{ profile: VenueProfile; gallery: ReactNode }>) {
  const form = useVenueProfileForm(profile);
  const { draft, errors } = form;
  const setText = (key: Parameters<typeof form.set>[0], value: string) => form.set(key, value);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <SettingsSection title="รูปปก + แกลเลอรี">
          <VenueCoverField
            preview={draft.coverPreview}
            onUploaded={({ key, preview }) => form.setCover(key, preview)}
            onRemove={() => form.setCover(null, null)}
          />
          {gallery}
          <p className="text-small text-text-muted">
            หลีกเลี่ยงภาพขวด / ฉลากเครื่องดื่มแอลกอฮอล์ · ไม่มีโปรโมชันและเมนูเครื่องดื่มบนหน้าเว็บ (กฎหมายโฆษณาเครื่องดื่มแอลกอฮอล์)
          </p>
        </SettingsSection>
        <SettingsSection title="ข้อมูลร้านบนหน้าเว็บ">
          <p className="text-small text-text-muted">แสดงบนหน้าเว็บสาธารณะ</p>
          <ProfileFields draft={draft} errors={errors} onChange={setText} />
        </SettingsSection>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <SettingsSection title="เวลาเปิด">
          <p className="text-small text-text-muted">แสดงต่อวันบนหน้าเว็บ</p>
          <HoursField hours={draft.hours} error={errors.hours} onChange={(hours) => form.set("hours", hours)} />
        </SettingsSection>
        <SettingsSection title="ตั้งค่าการจอง">
          <p className="text-small text-text-muted">ใช้กับคำขอจองจากเว็บ</p>
          <BookingFields draft={draft} errors={errors} onChange={setText} />
        </SettingsSection>
        {form.invalidCount > 0 ? <Problem text={`ยังบันทึกไม่ได้ — แก้ ${form.invalidCount} จุด`} /> : null}
        {form.failure ? <Problem text={form.failure} /> : null}
        <Button size="lg" isPending={form.pending} onPress={form.save}>
          บันทึก
        </Button>
      </div>
    </div>
  );
}
