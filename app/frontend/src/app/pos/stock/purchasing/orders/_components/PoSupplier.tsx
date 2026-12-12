import type { PurchaseOrder, Supplier } from "@bar/contracts";
import { Truck } from "lucide-react";
import { Picker } from "../../_components/Picker";

interface PoSupplierProps {
  po: PurchaseOrder | null;
  suppliers: Supplier[];
  value: string | null;
  error: string | null;
  onPick: (id: string) => void;
}

const terms = (supplier: Supplier) =>
  [supplier.name, supplier.contactName, supplier.lineId ? `LINE ${supplier.lineId}` : null, supplier.creditDays > 0 ? `เครดิต ${supplier.creditDays} วัน` : "เงินสด"]
    .filter((part) => part !== null)
    .join(" · ");

// P-5: a new PO picks its supplier; afterwards it is fixed and shown as the board's info line.
export function PoSupplier({ po, suppliers, value, error, onPick }: Readonly<PoSupplierProps>) {
  if (po) {
    const supplier = suppliers.find((entry) => entry.id === po.supplierId);
    return (
      <div className="flex items-center gap-2 rounded-card bg-surface-card px-3.5 py-2.5 text-small">
        <Truck aria-hidden size={16} className="shrink-0 text-text-muted" />
        <span className="truncate">{supplier ? terms(supplier) : po.supplierName}</span>
      </div>
    );
  }
  const options = suppliers.map((supplier) => ({ id: supplier.id, label: supplier.name }));
  const chosen = suppliers.find((supplier) => supplier.id === value);
  return (
    <div className="max-w-110">
      <Picker label="ผู้ขาย" value={chosen?.name ?? null} options={options} error={error} onPick={onPick} />
    </div>
  );
}
