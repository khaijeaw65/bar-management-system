export class SupplierNameTakenError extends Error {
  public constructor(message = 'Supplier name already taken') {
    super(message);
    this.name = 'SupplierNameTakenError';
  }
}
