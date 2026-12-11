import type { ISupplier, ISupplierFields } from '../purchasing.types.js';

export abstract class ISupplierRepository {
  public abstract insert(fields: ISupplierFields): Promise<ISupplier>;
  public abstract findById(id: string): Promise<ISupplier | null>;
  public abstract findByIds(ids: readonly string[]): Promise<ISupplier[]>;
  public abstract lockById(id: string): Promise<ISupplier | null>;
  public abstract update(id: string, fields: ISupplierFields): Promise<ISupplier>;
  public abstract archive(id: string): Promise<ISupplier>;
  public abstract listActive(): Promise<ISupplier[]>;
}
