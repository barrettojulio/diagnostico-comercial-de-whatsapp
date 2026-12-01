export const fmtMoney = (n: number) => n.toLocaleString('es', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** Date-only field (ISO at UTC midnight): true when today or earlier. */
export const isDue = (iso?: string) => {
  if (!iso) return false;
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Date.parse(iso.slice(0, 10)) <= t;
};

export const toDateOnly = (d?: Date) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);
export const fromDateOnly = (iso?: string) => {
  if (!iso) return undefined;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
