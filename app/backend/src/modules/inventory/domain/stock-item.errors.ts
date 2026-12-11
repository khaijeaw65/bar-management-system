export class StockItemNameTakenError extends Error {
  public constructor(message = 'An active stock item already has this name') {
    super(message);
    this.name = 'StockItemNameTakenError';
  }
}
