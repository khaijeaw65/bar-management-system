export function formatPoNo(sequenceValue: string | number | bigint): string {
  return `PO-${String(sequenceValue).padStart(4, '0')}`;
}
