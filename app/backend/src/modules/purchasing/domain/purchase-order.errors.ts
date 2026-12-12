export const SUPPLIER_NOT_ACTIVE_MESSAGE = 'ผู้ขายไม่พบหรือปิดใช้งานแล้ว';
export const ITEM_NOT_ACTIVE_MESSAGE = 'สินค้าไม่พบหรือปิดใช้งานแล้ว';

export class InvalidPoCursorError extends Error {
  public constructor(message = 'Unknown purchase order cursor') {
    super(message);
    this.name = 'InvalidPoCursorError';
  }
}
