export class EventCategoryNameTakenError extends Error {
  public constructor(message = 'Event category name already taken by an active category') {
    super(message);
    this.name = 'EventCategoryNameTakenError';
  }
}
