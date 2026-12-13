"use client";

import type { ReservationPaymentKind } from "@bar/contracts";
import { Button, toast } from "@heroui/react";
import { Copy, Share2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useRef, useState } from "react";

// P-4: CSS variables do not survive an SVG → image copy, so a hidden canvas is drawn with the token colours read once.
function readQrColors() {
  const style = getComputedStyle(document.documentElement);
  return { bg: style.getPropertyValue("--qr-bg").trim(), ink: style.getPropertyValue("--qr-ink").trim() };
}

/** [แชร์] only where the browser can share an image file (headless Chromium cannot). */
function canShareImage(): boolean {
  return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([], "qr.png", { type: "image/png" })] });
}

async function pngOf(canvas: HTMLCanvasElement | null): Promise<Blob> {
  if (!canvas) throw new Error("no canvas");
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("png");
  return blob;
}

const isCancelledShare = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

export function QrShare({ payload, kind }: Readonly<{ payload: string; kind: ReservationPaymentKind }>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [colors] = useState(readQrColors);
  const [shareable] = useState(canShareImage);

  const copy = () => {
    pngOf(canvas.current)
      .then((blob) => navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]))
      .then(
        () => toast.success("คัดลอกรูป QR แล้ว"),
        () => toast.danger("คัดลอกไม่ได้ — ใช้ แชร์ หรือให้ลูกค้าสแกนจากจอ"),
      );
  };
  const share = () => {
    const title = kind === "deposit" ? "QR มัดจำ" : "QR ค่าเหมาร้าน";
    pngOf(canvas.current)
      .then((blob) => navigator.share({ files: [new File([blob], "qr.png", { type: "image/png" })], title }))
      .catch((error: unknown) => {
        if (!isCancelledShare(error)) toast.danger("แชร์ไม่ได้ — คัดลอกรูป หรือให้ลูกค้าสแกนจากจอ");
      });
  };

  return (
    <div className="flex flex-wrap gap-2">
      <QRCodeCanvas ref={canvas} value={payload} size={480} marginSize={4} bgColor={colors.bg} fgColor={colors.ink} className="hidden" aria-hidden />
      <Button variant="secondary" className="min-h-11" onPress={copy}>
        <Copy aria-hidden size={16} />
        คัดลอกรูป QR
      </Button>
      {shareable ? (
        <Button variant="secondary" className="min-h-11" onPress={share}>
          <Share2 aria-hidden size={16} />
          แชร์
        </Button>
      ) : null}
    </div>
  );
}
