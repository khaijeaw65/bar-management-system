import {
  ImageUploadUrlSchema,
  RemovedVenuePhotoSchema,
  VenuePhotoListSchema,
  VenuePhotoSchema,
  VenueProfileSchema,
  type ImageContentType,
  type VenueProfileWrite,
} from "@bar/contracts";
import { apiDelete, apiGet, apiPost, apiPut } from "./client";

// ตั้งค่า › หน้าเว็บร้าน (BRIEF-112). Gallery calls save at once; the profile PUT carries the rest of the form (P-5).
export function getVenueProfile() {
  return apiGet("/venue-profile", VenueProfileSchema);
}

export function saveVenueProfile(body: VenueProfileWrite) {
  return apiPut("/venue-profile", body, VenueProfileSchema);
}

/** P-6: BRIEF-111 had not merged, so the venue presign lives here. */
export function presignVenueImage(contentType: ImageContentType) {
  return apiPost("/venue-profile/image-upload-url", { contentType }, ImageUploadUrlSchema);
}

export function addVenuePhoto(key: string, idempotencyKey: string) {
  return apiPost("/venue-profile/photos", { key }, VenuePhotoSchema, { idempotencyKey });
}

export function removeVenuePhoto(id: string) {
  return apiDelete(`/venue-profile/photos/${id}`, RemovedVenuePhotoSchema);
}

export function reorderVenuePhotos(ids: string[]) {
  return apiPut("/venue-profile/photos/order", { ids }, VenuePhotoListSchema);
}
