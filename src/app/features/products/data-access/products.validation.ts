import { ProductStatus } from '../../../core/store/store.models';
import { PRODUCT_LIMITS, ProductInput, SKU_PATTERN, variantTitle } from './products.models';

const STATUSES: readonly ProductStatus[] = ['active', 'draft', 'archived'];

const isCents = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/**
 * Message of the first invalid field, or null. Used by the mock to answer 422 and by the form to show
 * the same errors before submitting (a real server must still do its own check).
 */
export function validateProductInput(input: ProductInput, categories: readonly string[]): string | null {
  const L = PRODUCT_LIMITS;
  const name = input.name?.trim() ?? '';
  if (!name) return 'Enter a product name.';
  if (name.length > L.nameMax) return `The name can have at most ${L.nameMax} characters.`;
  if ((input.description ?? '').length > L.descriptionMax) return `The description can have at most ${L.descriptionMax} characters.`;
  if (!categories.includes(input.category)) return 'Choose a category.';
  if (!STATUSES.includes(input.status)) return 'Choose a valid status.';
  if (!isCents(input.price) || input.price <= 0) return 'The price must be greater than zero.';
  if (input.compareAtPrice !== null && (!isCents(input.compareAtPrice) || input.compareAtPrice <= input.price)) {
    return 'The compare-at price must be greater than the price.';
  }
  if (!isCents(input.cost)) return 'The cost must be zero or more.';
  const sku = input.sku?.trim() ?? '';
  if (!sku) return 'Enter the SKU.';
  if (sku.length > L.skuMax || !SKU_PATTERN.test(sku)) return 'Use letters, numbers, dots, dashes or underscores in the SKU.';
  return validateOptionsAndVariants(input);
}

/** Only the options and variants part: the form shows it next to the editor. */
export function validateOptionsAndVariants(input: Pick<ProductInput, 'options' | 'variants'>): string | null {
  const L = PRODUCT_LIMITS;
  if (input.options.length > L.options) return `A product can have at most ${L.options} options.`;
  const names = new Set<string>();
  for (const o of input.options) {
    const optionName = o.name.trim();
    if (!optionName) return 'Give every option a name.';
    if (optionName.length > L.optionNameMax) return `Option names can have at most ${L.optionNameMax} characters.`;
    if (names.has(optionName.toLowerCase())) return `The option ${optionName} appears twice.`;
    names.add(optionName.toLowerCase());
    if (!o.values.length) return `Add at least one value to ${optionName}.`;
    if (o.values.length > L.valuesPerOption) return `${optionName} can have at most ${L.valuesPerOption} values.`;
    const values = new Set<string>();
    for (const value of o.values) {
      if (!value.trim() || value.length > L.optionValueMax) return `Values of ${optionName} must be 1 to ${L.optionValueMax} characters.`;
      if (values.has(value.toLowerCase())) return `${optionName} has the value ${value} twice.`;
      values.add(value.toLowerCase());
    }
  }

  if (!input.variants.length) return 'A product needs at least one variant.';
  if (input.variants.length > L.variants) return `A product can have at most ${L.variants} variants.`;
  const combos = new Set<string>();
  const skus = new Set<string>();
  for (const v of input.variants) {
    for (const o of input.options) {
      if (!o.values.includes(v.options[o.name])) return `A variant has no valid ${o.name}.`;
    }
    if (Object.keys(v.options).length !== input.options.length) return 'A variant has an option the product does not have.';
    const combo = input.options.map((o) => v.options[o.name]).join('\u0000');
    if (combos.has(combo)) return `The variant ${variantTitle(input.options, v.options)} appears twice.`;
    combos.add(combo);
    const vsku = v.sku?.trim() ?? '';
    if (!vsku || vsku.length > L.skuMax || !SKU_PATTERN.test(vsku)) return `Enter a valid SKU for ${variantTitle(input.options, v.options)}.`;
    if (skus.has(vsku.toUpperCase())) return `The SKU ${vsku.toUpperCase()} is used by two variants.`;
    skus.add(vsku.toUpperCase());
    if (!isCents(v.stock)) return `The stock of ${variantTitle(input.options, v.options)} must be a whole number, zero or more.`;
    if (v.price !== null && (!isCents(v.price) || v.price <= 0)) return `The price of ${variantTitle(input.options, v.options)} must be greater than zero.`;
  }
  return null;
}
