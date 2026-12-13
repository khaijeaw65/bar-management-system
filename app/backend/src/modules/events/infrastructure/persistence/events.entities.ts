import { EventCategoryEntity } from './event-category.entity.js';
import { EventEntity } from './event.entity.js';
import { ReservationPaymentEntity } from './reservation-payment.entity.js';
import { ReservationSeatEntity } from './reservation-seat.entity.js';
import { ReservationEntity } from './reservation.entity.js';
import { TicketHoldEntity } from './ticket-hold.entity.js';
import { VenuePhotoEntity } from './venue-photo.entity.js';
import { VenueProfileEntity } from './venue-profile.entity.js';

export const eventsEntities = [
  EventCategoryEntity,
  EventEntity,
  VenueProfileEntity,
  VenuePhotoEntity,
  ReservationEntity,
  ReservationSeatEntity,
  ReservationPaymentEntity,
  TicketHoldEntity,
];
