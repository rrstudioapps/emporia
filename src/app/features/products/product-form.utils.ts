import { ProductStatus } from '../../core/store/store.models';
import { inputToCents } from '../../shared/utils/money';
import { PRODUCT_LIMITS, ProductInput, ProductDetail } from './data-access/products.models';

/** Option being edited. The id is used to find it again when renamed; `draft` is the value being typed. */
export interface OptionDraft {
  id: string;
  name: string;
  values: string[];
  draft: string;
}

/** A combination of values. `values` is keyed by option id; `sku` null = the suggested one. */
export interface VariantRow {
  values: Record<string, string>;
  sku: string | null;
  /** Typed text: empty = same as the product. */
  price: string;
  stock: string;
}

/** The simple form fields, all text (amounts included) as the user types them. */
export interface ProductFormModel {
  name: string;
  description: string;
  category: string;
  status: ProductStatus;
  price: string;
  compareAtPrice: string;
  cost: string;
  sku: string;
}

export const EMPTY_PRODUCT_FORM: ProductFormModel = {
  name: '',
  description: '',
  category: '',
  status: 'draft',
  price: '',
  compareAtPrice: '',
  cost: '',
  sku: '',
};

export const slug = (value: string): string => value.replace(/[^A-Za-z0-9]+/g, '').toUpperCase();

/** The options that matter for combinations: those with at least one value. */
export const activeOptions = (options: OptionDraft[]): OptionDraft[] => options.filter((o) => o.values.length > 0);

/** Stable key of a combination (to find it again when options change or to remember it was removed). */
export const comboKey = (options: OptionDraft[], values: Record<string, string>): string =>
  options.map((o) => `${o.id}=${values[o.id] ?? ''}`).join('|');

/** All combinations of the values, in option order. */
export function combinations(options: OptionDraft[]): Record<string, string>[] {
  return options.reduce<Record<string, string>[]>(
    (acc, o) => acc.flatMap((combo) => o.values.map((value) => ({ ...combo, [o.id]: value }))),
    [{}],
  );
}

export const emptyRow = (): VariantRow => ({ values: {}, sku: null, price: '', stock: '0' });

/**
 * Realigns the combinations with the options: keeps the ones already present (with SKU, price and stock
 * typed), adds the new ones, removes those that no longer exist and respects those removed by hand
 * (`removed`). If an option is added, the previous row moves to the first combination that contains it.
 */
export function syncRows(options: OptionDraft[], rows: VariantRow[], removed: ReadonlySet<string>): VariantRow[] {
  const active = activeOptions(options);
  if (!active.length) return [rows[0] ? { ...rows[0], values: {}, sku: null } : emptyRow()];

  const combos = combinations(active).filter((c) => !removed.has(comboKey(active, c)));
  const claimed = new Set<number>();
  const matched = new Map<number, number>();
  const sameValues = (row: VariantRow, combo: Record<string, string>) => {
    const keys = Object.keys(row.values);
    return keys.length === active.length && keys.every((k) => row.values[k] === combo[k]);
  };
  combos.forEach((combo, i) => {
    const at = rows.findIndex((r, j) => !claimed.has(j) && sameValues(r, combo));
    if (at >= 0) {
      claimed.add(at);
      matched.set(i, at);
    }
  });
  combos.forEach((combo, i) => {
    if (matched.has(i)) return;
    const at = rows.findIndex(
      (r, j) => !claimed.has(j) && Object.entries(r.values).every(([id, v]) => combo[id] === v),
    );
    if (at >= 0) {
      claimed.add(at);
      matched.set(i, at);
    }
  });
  return combos.map((combo, i) => {
    const at = matched.get(i);
    return at === undefined ? { values: combo, sku: null, price: '', stock: '0' } : { ...rows[at], values: combo };
  });
}

/** Suggested SKU: the base SKU plus the values, e.g. "TEE-001-M-BLACK". */
export function proposedSku(base: string, options: OptionDraft[], row: VariantRow): string {
  const parts = options.map((o) => slug(row.values[o.id] ?? '')).filter(Boolean);
  return [base.trim().toUpperCase(), ...parts].filter(Boolean).join('-');
}

/** SKU of a variant: the typed one, otherwise the suggested one; without options it is the base SKU. */
export function effectiveSku(base: string, options: OptionDraft[], row: VariantRow): string {
  const active = activeOptions(options);
  if (!active.length) return base.trim().toUpperCase();
  return (row.sku ?? proposedSku(base, active, row)).trim().toUpperCase();
}

/** "M / Black"; "Default" without options. */
export function rowTitle(options: OptionDraft[], row: VariantRow): string {
  const parts = activeOptions(options).map((o) => row.values[o.id]).filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Default';
}

const optional = (text: string): number | null => (text.trim() ? inputToCents(text) : null);

/** Builds what is sent to the server from the form fields and the variants editor. */
export function toProductInput(
  model: ProductFormModel,
  options: OptionDraft[],
  rows: VariantRow[],
): ProductInput {
  const active = activeOptions(options);
  const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);
  return {
    name: model.name,
    description: model.description,
    category: model.category,
    status: model.status,
    price: inputToCents(model.price),
    compareAtPrice: optional(model.compareAtPrice),
    cost: inputToCents(model.cost),
    sku: model.sku.trim(),
    // An option left without values stays in the sent list, so the check flags it.
    options: options.map((o) => ({ name: o.name.trim(), values: o.values })),
    variants: rows.map((row) => ({
      sku: effectiveSku(model.sku, options, row),
      options: Object.fromEntries(active.map((o) => [o.name.trim(), row.values[o.id]])),
      price: optional(row.price),
      stock: whole(row.stock),
    })),
  };
}

/** From the saved product to the form fields. */
export function toFormModel(p: ProductDetail): ProductFormModel {
  const money = (cents: number) => (cents / 100).toFixed(2);
  return {
    name: p.name,
    description: p.description,
    category: p.category,
    status: p.status,
    price: money(p.price),
    compareAtPrice: p.compareAtPrice === null ? '' : money(p.compareAtPrice),
    cost: money(p.cost),
    sku: p.sku,
  };
}

/** From the saved product to the editor's options and combinations. */
export function toDrafts(p: ProductDetail): { options: OptionDraft[]; rows: VariantRow[] } {
  const options = p.options.map((o, i) => ({ id: `o${i + 1}`, name: o.name, values: [...o.values], draft: '' }));
  const rows = p.variants.map((v): VariantRow => ({
    values: Object.fromEntries(options.map((o) => [o.id, v.options[o.name]])),
    // SKUs already saved are kept as they are.
    sku: options.length ? v.sku : null,
    price: v.price === null ? '' : (v.price / 100).toFixed(2),
    stock: String(v.stock),
  }));
  return { options, rows };
}

export const canAddOption = (options: OptionDraft[]): boolean => options.length < PRODUCT_LIMITS.options;
