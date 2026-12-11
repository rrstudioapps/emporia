import {
  CheckoutSettings,
  PaymentSettings,
  SHIPPING_COUNTRIES,
  STORE_LIMITS,
  ShippingRate,
  ShippingSettings,
  ShippingZone,
  StoreDetails,
  TIMEZONES,
  TaxSettings,
} from './store-settings.models';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PREFIX = /^[#A-Za-z0-9-]*$/;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/**
 * The `validate…` functions return the message of the first invalid field, or null. Used by the mock
 * to answer 422 and by the forms to show the same errors before submitting (a real server must
 * still do its own check).
 */
export function validateDetails(d: StoreDetails): string | null {
  const name = d.name?.trim() ?? '';
  if (!name) return 'Enter the store name.';
  if (name.length > STORE_LIMITS.nameMax) return `The store name can have at most ${STORE_LIMITS.nameMax} characters.`;
  const email = d.contactEmail?.trim() ?? '';
  if (!email) return 'Enter a contact email.';
  if (email.length > STORE_LIMITS.emailMax || !EMAIL.test(email)) return 'Enter a valid contact email.';
  if (d.currency !== 'EUR') return 'The store currency is EUR and cannot be changed.';
  if (!TIMEZONES.includes(d.timezone)) return 'Choose a time zone.';
  const prefix = d.orderPrefix ?? '';
  if (prefix.length > STORE_LIMITS.prefixMax) return `The order number prefix can have at most ${STORE_LIMITS.prefixMax} characters.`;
  if (!PREFIX.test(prefix)) return 'The order number prefix can only have letters, numbers, # and dashes.';
  return null;
}

export function validateRate(rate: ShippingRate): string | null {
  const name = rate.name?.trim() ?? '';
  if (!name) return 'Enter a rate name.';
  if (name.length > STORE_LIMITS.rateNameMax) return `A rate name can have at most ${STORE_LIMITS.rateNameMax} characters.`;
  if (!isInt(rate.price) || rate.price < 0 || rate.price > STORE_LIMITS.rateMax)
    return `A rate price must be between €0 and €${STORE_LIMITS.rateMax / 100}.`;
  if (rate.freeOver !== null && (!isInt(rate.freeOver) || rate.freeOver < 1 || rate.freeOver > STORE_LIMITS.freeOverMax))
    return 'The free shipping threshold must be more than zero.';
  return null;
}

export function validateZone(zone: ShippingZone): string | null {
  const name = zone.name?.trim() ?? '';
  if (!name) return 'Enter a zone name.';
  if (name.length > STORE_LIMITS.zoneNameMax) return `A zone name can have at most ${STORE_LIMITS.zoneNameMax} characters.`;
  if (zone.restOfWorld) {
    if (zone.countries.length) return `${name} covers the rest of the world and has no countries.`;
  } else {
    if (!zone.countries?.length) return `Choose at least one country for ${name}.`;
    const unknown = zone.countries.find((c) => !SHIPPING_COUNTRIES.includes(c));
    if (unknown) return `${unknown} is not a country you can ship to.`;
  }
  if (!zone.rates?.length) return `Add at least one rate to ${name}.`;
  if (zone.rates.length > STORE_LIMITS.ratesMax) return `${name} can have at most ${STORE_LIMITS.ratesMax} rates.`;
  const names = new Set<string>();
  for (const rate of zone.rates) {
    const problem = validateRate(rate);
    if (problem) return problem;
    const key = rate.name.trim().toLowerCase();
    if (names.has(key)) return `${name} already has a rate called ${rate.name.trim()}.`;
    names.add(key);
  }
  return null;
}

export function validateShipping(s: ShippingSettings): string | null {
  if (!Array.isArray(s.zones) || !s.zones.length) return 'Add at least one shipping zone.';
  if (s.zones.length > STORE_LIMITS.zonesMax) return `You can have at most ${STORE_LIMITS.zonesMax} zones.`;
  const names = new Set<string>();
  const countries = new Map<string, string>();
  let rest = 0;
  for (const zone of s.zones) {
    const problem = validateZone(zone);
    if (problem) return problem;
    const key = zone.name.trim().toLowerCase();
    if (names.has(key)) return `There is already a zone called ${zone.name.trim()}.`;
    names.add(key);
    if (zone.restOfWorld) rest++;
    for (const c of zone.countries) {
      const other = countries.get(c);
      if (other) return `${c} is in both ${other} and ${zone.name.trim()}. A country can be in one zone only.`;
      countries.set(c, zone.name.trim());
    }
  }
  if (rest > 1) return 'Only one zone can cover the rest of the world.';
  return null;
}

export function validateTaxes(t: TaxSettings): string | null {
  if (typeof t.pricesIncludeTax !== 'boolean') return 'Choose whether prices include tax.';
  if (!Array.isArray(t.rates) || !t.rates.length) return 'Add at least one tax rate.';
  const seen = new Set<string>();
  for (const r of t.rates) {
    if (!/^[A-Z]{2}$/.test(r.country ?? '')) return 'Every tax rate needs a country.';
    if (seen.has(r.country)) return `${r.country} has two tax rates.`;
    seen.add(r.country);
    if (typeof r.rate !== 'number' || !Number.isFinite(r.rate) || r.rate < 0 || r.rate > STORE_LIMITS.taxMax)
      return `A tax rate must be between 0% and ${STORE_LIMITS.taxMax}%.`;
    if (Math.abs(r.rate * 100 - Math.round(r.rate * 100)) > 1e-6)
      return 'A tax rate can have at most two decimals.';
  }
  return null;
}

export function validatePayments(p: PaymentSettings): string | null {
  if (![p.card, p.paypal, p.bankTransfer, p.cashOnDelivery].every((v) => typeof v === 'boolean'))
    return 'Choose which payment methods to turn on.';
  if (!p.card && !p.paypal && !p.bankTransfer && !p.cashOnDelivery) return 'Turn on at least one payment method.';
  const text = p.bankTransferInstructions?.trim() ?? '';
  if (text.length > STORE_LIMITS.instructionsMax)
    return `The bank transfer instructions can have at most ${STORE_LIMITS.instructionsMax} characters.`;
  if (p.bankTransfer && !text) return 'Write the bank transfer instructions for your customers.';
  return null;
}

export function validateCheckout(c: CheckoutSettings): string | null {
  if (c.customerAccounts !== 'optional' && c.customerAccounts !== 'required') return 'Choose how customer accounts work.';
  if (typeof c.orderNotes !== 'boolean') return 'Choose whether customers can leave an order note.';
  return null;
}
