import { CUSTOMER_LIMITS, CustomerInput, TAG_PATTERN } from './customers.models';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const isValidEmail = (email: string): boolean => {
  const e = email?.trim() ?? '';
  return e.length <= CUSTOMER_LIMITS.emailMax && EMAIL.test(e);
};

/**
 * Message of the first invalid field, or null. Used by the mock to answer 422 and by the dialog to show
 * the same errors before submitting (a real server must still do its own check).
 */
export function validateCustomerInput(input: CustomerInput, countries: readonly string[]): string | null {
  const name = input.name?.trim() ?? '';
  if (!name) return 'Enter the customer name.';
  if (name.length > CUSTOMER_LIMITS.nameMax) return `The name can have at most ${CUSTOMER_LIMITS.nameMax} characters.`;
  const email = input.email?.trim() ?? '';
  if (!email) return 'Enter an email address.';
  if (!isValidEmail(email)) return 'Enter a valid email address.';
  if (!countries.includes(input.country)) return 'Choose a country.';
  return null;
}

/** The tag trimmed and lowercased, ready to validate and save. */
export const normalizeTag = (tag: string): string => (tag ?? '').trim().toLowerCase();

export function validateTag(tag: string): string | null {
  const t = normalizeTag(tag);
  if (!t) return 'Enter a tag.';
  if (t.length > CUSTOMER_LIMITS.tagMax) return `A tag can have at most ${CUSTOMER_LIMITS.tagMax} characters.`;
  if (!TAG_PATTERN.test(t)) return 'Use lowercase letters, numbers and dashes in a tag.';
  return null;
}

export function validateNote(text: string): string | null {
  const t = text?.trim() ?? '';
  if (!t) return 'Write the note first.';
  if (t.length > CUSTOMER_LIMITS.noteMax) return `A note can have at most ${CUSTOMER_LIMITS.noteMax} characters.`;
  return null;
}
