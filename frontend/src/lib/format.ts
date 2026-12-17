const currency = process.env.NEXT_PUBLIC_CURRENCY || "USD";

export function formatCurrency(value: string | number) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(value));
}
