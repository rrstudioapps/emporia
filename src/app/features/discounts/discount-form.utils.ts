import { centsToInput, inputToCents } from '../../shared/utils/money';
import {
  DiscountDescription,
  DiscountDetail,
  DiscountInput,
  DiscountScopeKind,
  DiscountType,
} from './data-access/discounts.models';

export type MinimumKind = 'none' | 'amount' | 'quantity';

/** The form fields as text: converted to `DiscountInput` only on save. */
export interface DiscountFormModel {
  code: string;
  type: DiscountType;
  /** Whole percentage, or euros with decimals (e.g. "10.50"). */
  value: string;
  scope: DiscountScopeKind;
  categories: string[];
  products: { id: string; name: string }[];
  minKind: MinimumKind;
  /** Euros with the "amount" choice, whole number with "quantity". */
  minValue: string;
  /** Empty = no limit. */
  usageLimit: string;
  oncePerCustomer: boolean;
  /** YYYY-MM-DD (UTC). */
  startsOn: string;
  /** YYYY-MM-DD (UTC); empty = never expires. */
  endsOn: string;
}

export const todayUtc = (): string => new Date().toISOString().slice(0, 10);

export const emptyFormModel = (): DiscountFormModel => ({
  code: '',
  type: 'percent',
  value: '',
  scope: 'all',
  categories: [],
  products: [],
  minKind: 'none',
  minValue: '',
  usageLimit: '',
  oncePerCustomer: false,
  startsOn: todayUtc(),
  endsOn: '',
});

export function toFormModel(d: DiscountDetail): DiscountFormModel {
  return {
    code: d.code,
    type: d.type,
    value: d.type === 'percent' ? String(d.value) : d.type === 'fixed' ? centsToInput(d.value) : '',
    scope: d.appliesTo.kind,
    categories: [...d.appliesTo.categories],
    products: d.appliesTo.products.map((p) => ({ ...p })),
    minKind: d.minSubtotal ? 'amount' : d.minQuantity ? 'quantity' : 'none',
    minValue: d.minSubtotal ? centsToInput(d.minSubtotal) : d.minQuantity ? String(d.minQuantity) : '',
    usageLimit: d.usageLimit ? String(d.usageLimit) : '',
    oncePerCustomer: d.oncePerCustomer,
    startsOn: d.startsAt.slice(0, 10),
    endsOn: d.endsAt ? d.endsAt.slice(0, 10) : '',
  };
}

/** Whole number from the text, or NaN. */
export const parseWhole = (text: string): number => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** Discount value in data-model units (whole percentage, cents, 0); null if invalid. */
export function parseValue(model: Pick<DiscountFormModel, 'type' | 'value'>): number | null {
  if (model.type === 'free_shipping') return 0;
  const n = model.type === 'percent' ? parseWhole(model.value) : inputToCents(model.value);
  return Number.isNaN(n) ? null : n;
}

const startOf = (day: string) => `${day}T00:00:00.000Z`;
const endOf = (day: string) => `${day}T23:59:59.999Z`;

/**
 * From the form to what is sent. `original` holds the dates of the code as saved: if the day has not changed
 * the original instant is kept (generated codes do not start at midnight).
 */
export function toDiscountInput(
  model: DiscountFormModel,
  original?: { startsAt: string; endsAt: string | null },
): DiscountInput {
  const number = (text: string): number => (text.trim() ? parseWhole(text) : Number.NaN);
  const free = model.type === 'free_shipping';
  return {
    code: model.code,
    type: model.type,
    value: parseValue(model) ?? Number.NaN,
    // Free shipping applies to the whole order: no product or category.
    scope: free ? 'all' : model.scope,
    categories: !free && model.scope === 'categories' ? model.categories : [],
    productIds: !free && model.scope === 'products' ? model.products.map((p) => p.id) : [],
    minSubtotal: model.minKind === 'amount' ? inputToCents(model.minValue) : null,
    minQuantity: model.minKind === 'quantity' ? number(model.minValue) : null,
    usageLimit: model.usageLimit.trim() ? number(model.usageLimit) : null,
    oncePerCustomer: model.oncePerCustomer,
    startsAt: original && original.startsAt.slice(0, 10) === model.startsOn ? original.startsAt : startOf(model.startsOn),
    endsAt: !model.endsOn
      ? null
      : original?.endsAt && original.endsAt.slice(0, 10) === model.endsOn
        ? original.endsAt
        : endOf(model.endsOn),
  };
}

/** Live summary while the form is being filled in. */
export function toDescription(model: DiscountFormModel): DiscountDescription {
  const free = model.type === 'free_shipping';
  const min = model.minValue.trim();
  return {
    type: model.type,
    value: parseValue(model),
    scope: free ? 'all' : model.scope,
    categories: model.categories,
    productNames: model.products.map((p) => p.name),
    minSubtotal: model.minKind === 'amount' && min && !Number.isNaN(inputToCents(min)) ? inputToCents(min) || null : null,
    minQuantity: model.minKind === 'quantity' && !Number.isNaN(parseWhole(min)) ? parseWhole(min) || null : null,
    usageLimit: model.usageLimit.trim() && !Number.isNaN(parseWhole(model.usageLimit)) ? parseWhole(model.usageLimit) || null : null,
    oncePerCustomer: model.oncePerCustomer,
    startsAt: model.startsOn ? startOf(model.startsOn) : null,
    endsAt: model.endsOn ? endOf(model.endsOn) : null,
  };
}
