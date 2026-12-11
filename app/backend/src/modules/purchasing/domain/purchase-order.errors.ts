export class InvalidPoCursorError extends Error {
  public constructor(message = 'Unknown purchase order cursor') {
    super(message);
    this.name = 'InvalidPoCursorError';
  }
}
