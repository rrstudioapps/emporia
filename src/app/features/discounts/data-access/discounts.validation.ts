import { CODE_PATTERN, DISCOUNT_LIMITS, DiscountInput } from './discounts.models';

/** The code as the store wants it: uppercase, only A-Z, 0-9 and hyphen. */
export const normalizeCode = (code: string): string =>
  (code ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '');

/** A new code, like "SAVE-K7QX4M" (without easily confused letters and digits). */
export function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `SAVE-${suffix}`;
}

/** Message about the code, or null if it is fine. */
export function validateCode(code: string): string | null {
  const c = code ?? '';
  if (!c) return 'Enter a code';
  if (c.length < DISCOUNT_LIMITS.codeMin) return `Use at least ${DISCOUNT_LIMITS.codeMin} characters`;
  if (c.length > DISCOUNT_LIMITS.codeMax) return `Use at most ${DISCOUNT_LIMITS.codeMax} characters`;
  if (!CODE_PATTERN.test(c)) return 'Use capital letters, numbers and single dashes';
  return null;
}

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/**
 * Message of the first invalid field, or null. Used by the mock to answer 422 and by the form to show
 * the same errors before submitting (a real server must still do its own check).
 * `categories` are those that exist in the catalog.
 */
export function validateDiscountInput(input: DiscountInput, categories: readonly string[]): string | null {
  const code = validateCode(input.code);
  if (code) return `${code}.`;

  if (!['percent', 'fixed', 'free_shipping'].includes(input.type)) return 'Choose a discount type.';
  if (input.type === 'percent' && (!isInt(input.value) || input.value < 1 || input.value > 100))
    return 'A percentage must be a whole number from 1 to 100.';
  if (input.type === 'fixed' && (!isInt(input.value) || input.value < 1 || input.value > DISCOUNT_LIMITS.fixedMax))
    return `A fixed amount must be more than zero and at most €${DISCOUNT_LIMITS.fixedMax / 100}.`;
  if (input.type === 'free_shipping' && input.value !== 0) return 'Free shipping has no value.';

  if (!['all', 'categories', 'products'].includes(input.scope)) return 'Choose what the code applies to.';
  if (input.scope === 'categories') {
    if (!input.categories?.length) return 'Choose at least one category.';
    const unknown = input.categories.find((c) => !categories.includes(c));
    if (unknown) return `The category "${unknown}" doesn't exist.`;
  }
  if (input.scope === 'products') {
    if (!input.productIds?.length) return 'Choose at least one product.';
    if (input.productIds.length > DISCOUNT_LIMITS.products)
      return `Choose at most ${DISCOUNT_LIMITS.products} products.`;
  }

  if (input.minSubtotal !== null && input.minQuantity !== null)
    return 'Set either a minimum amount or a minimum quantity, not both.';
  if (input.minSubtotal !== null && (!isInt(input.minSubtotal) || input.minSubtotal < 1 || input.minSubtotal > DISCOUNT_LIMITS.minSubtotalMax))
    return 'The minimum order amount must be more than zero.';
  if (input.minQuantity !== null && (!isInt(input.minQuantity) || input.minQuantity < 1 || input.minQuantity > DISCOUNT_LIMITS.quantityMax))
    return `The minimum quantity must be a whole number from 1 to ${DISCOUNT_LIMITS.quantityMax}.`;

  if (input.usageLimit !== null && (!isInt(input.usageLimit) || input.usageLimit < 1 || input.usageLimit > DISCOUNT_LIMITS.usageLimitMax))
    return 'The usage limit must be a whole number of at least 1.';

  const start = Date.parse(input.startsAt);
  if (Number.isNaN(start)) return 'Enter a start date.';
  if (input.endsAt !== null) {
    const end = Date.parse(input.endsAt);
    if (Number.isNaN(end)) return 'Enter a valid end date.';
    if (end <= start) return 'The end date must be after the start date.';
  }
  return null;
}
