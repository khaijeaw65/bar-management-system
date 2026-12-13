import {
  EventCategoryListSchema,
  EventCategorySchema,
  EventListSchema,
  EventReportSchema,
  EventSchema,
  ImageUploadUrlSchema,
  type EventWrite,
  type ImageContentType,
  type UpdateEventCategory,
} from "@bar/contracts";
import { apiGet, apiPatch, apiPost } from "./client";

export function getEvents() {
  return apiGet("/events", EventListSchema);
}

export function getEventReport(id: string) {
  return apiGet(`/events/${id}/report`, EventReportSchema);
}

export function createEvent(body: EventWrite, idempotencyKey: string) {
  return apiPost("/events", body, EventSchema, { idempotencyKey });
}

export function updateEvent(id: string, body: EventWrite) {
  return apiPatch(`/events/${id}`, body, EventSchema);
}

export function publishEvent(id: string) {
  return apiPost(`/events/${id}/publish`, {}, EventSchema);
}

export function getEventCategories() {
  return apiGet("/event-categories", EventCategoryListSchema);
}

export function createEventCategory(name: string) {
  return apiPost("/event-categories", { name }, EventCategorySchema);
}

export function updateEventCategory(id: string, body: UpdateEventCategory) {
  return apiPatch(`/event-categories/${id}`, body, EventCategorySchema);
}

export function presignEventImage(contentType: ImageContentType) {
  return apiPost("/venue-profile/image-upload-url", { contentType }, ImageUploadUrlSchema);
}
