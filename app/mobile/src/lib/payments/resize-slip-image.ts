import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const SLIP_MAX_SIDE = 1280;
export const SLIP_JPEG_QUALITY = 0.8;

/**
 * Capture → longest side ≤ 1280 px (never upscaled), JPEG 0.8, raw base64 for `verify-slip { image }`
 * (same rule as the web `resize-slip-image.ts`). Both temp files are deleted before returning; the capture is
 * deleted even when the resize fails. Any failure rejects — the caller shows "ถ่ายรูปไม่สำเร็จ", sends nothing.
 */
export async function resizeSlipImage(uri: string, width: number, height: number): Promise<string> {
  let resizedUri: string | null = null;
  try {
    const context = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > SLIP_MAX_SIDE) {
      context.resize(height >= width ? { height: SLIP_MAX_SIDE } : { width: SLIP_MAX_SIDE });
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: SLIP_JPEG_QUALITY, base64: true });
    resizedUri = saved.uri;
    if (!saved.base64) throw new Error('resize produced no base64');
    return saved.base64.replace(/^data:[^,]*,/, '');
  } finally {
    try {
      new File(uri).delete();
    } finally {
      if (resizedUri !== null) new File(resizedUri).delete();
    }
  }
}
