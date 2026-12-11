/**
 * Store settings (Settings, Store). Amounts in euro cents, rates as a percentage
 * (22 = 22%). No real data: no keys, IBANs or payment credentials.
 */

export interface StoreDetails {
  name: string;
  contactEmail: string;
  /** Always EUR: the template has a single currency, the UI shows it but does not let it change. */
  currency: 'EUR';
  /** IANA name, one of `TIMEZONES`. */
  timezone: string;
  /** In front of the order number, e.g. "#" → "#1001". Can be empty. */
  orderPrefix: string;
}

export interface ShippingRate {
  id: string;
  name: string;
  /** Price in cents (0 = free). */
  price: number;
  /** Free above this cart amount, in cents; null = never. */
  freeOver: number | null;
}

export interface ShippingZone {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2 codes; empty only for the "rest of world" zone. */
  countries: string[];
  /** Collects all countries that are in no other zone. At most one zone. */
  restOfWorld: boolean;
  rates: ShippingRate[];
}

export interface ShippingSettings {
  zones: ShippingZone[];
}

export interface TaxRate {
  /** ISO country code. */
  country: string;
  /** Percentage, 0-40, at most two decimals. */
  rate: number;
}

export interface TaxSettings {
  /** Catalog prices already include VAT. */
  pricesIncludeTax: boolean;
  rates: TaxRate[];
}

export interface PaymentSettings {
  card: boolean;
  paypal: boolean;
  bankTransfer: boolean;
  cashOnDelivery: boolean;
  /** Text shown to the customer with the bank transfer (required if bank transfer is enabled). */
  bankTransferInstructions: string;
}

export type AccountMode = 'optional' | 'required';

export interface CheckoutSettings {
  /** The customer can order as a guest (`optional`) or must have an account (`required`). */
  customerAccounts: AccountMode;
  /** The customer can write a note on the order. */
  orderNotes: boolean;
}

export interface StoreSettings {
  details: StoreDetails;
  shipping: ShippingSettings;
  taxes: TaxSettings;
  payments: PaymentSettings;
  checkout: CheckoutSettings;
}

export const STORE_LIMITS = {
  nameMax: 60,
  emailMax: 120,
  prefixMax: 4,
  zonesMax: 10,
  ratesMax: 5,
  zoneNameMax: 40,
  rateNameMax: 40,
  /** Maximum rate, in cents. */
  rateMax: 100_000,
  freeOverMax: 10_000_000,
  taxMax: 40,
  instructionsMax: 500,
} as const;

/** Time zones to choose from (a short list: enough for a template). */
export const TIMEZONES: readonly string[] = [
  'Europe/Rome',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Madrid',
  'Europe/Amsterdam',
  'Europe/Lisbon',
  'Europe/Dublin',
  'Europe/London',
  'Europe/Stockholm',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'UTC',
];

/** EU countries (ISO), for the shipping zones. */
export const EU_COUNTRIES: readonly string[] = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU',
  'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
];

/** Countries that can be put in a zone: EU plus a few non-EU ones. */
export const SHIPPING_COUNTRIES: readonly string[] = [...EU_COUNTRIES, 'GB', 'US', 'CH', 'NO', 'CA', 'AU'];

/** Starting VAT rates (percentage) for the countries in the fake data; the USA has no VAT. */
export const DEFAULT_TAX_RATES: readonly TaxRate[] = [
  { country: 'IT', rate: 22 },
  { country: 'DE', rate: 19 },
  { country: 'FR', rate: 20 },
  { country: 'ES', rate: 21 },
  { country: 'GB', rate: 20 },
  { country: 'NL', rate: 21 },
  { country: 'US', rate: 0 },
  { country: 'AT', rate: 20 },
  { country: 'BE', rate: 21 },
  { country: 'PT', rate: 23 },
  { country: 'SE', rate: 25 },
  { country: 'IE', rate: 23 },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  details: {
    name: 'Emporia Demo Store',
    contactEmail: 'hello@emporia.test',
    currency: 'EUR',
    timezone: 'Europe/Rome',
    orderPrefix: '#',
  },
  shipping: {
    zones: [
      {
        id: 'zone_it',
        name: 'Italy',
        countries: ['IT'],
        restOfWorld: false,
        rates: [
          { id: 'rate_it_std', name: 'Standard', price: 490, freeOver: 7500 },
          { id: 'rate_it_exp', name: 'Express', price: 990, freeOver: null },
        ],
      },
      {
        id: 'zone_eu',
        name: 'European Union',
        countries: EU_COUNTRIES.filter((c) => c !== 'IT'),
        restOfWorld: false,
        rates: [{ id: 'rate_eu_std', name: 'Standard', price: 790, freeOver: 12000 }],
      },
      {
        id: 'zone_row',
        name: 'Rest of world',
        countries: [],
        restOfWorld: true,
        rates: [{ id: 'rate_row_std', name: 'International', price: 1290, freeOver: null }],
      },
    ],
  },
  taxes: { pricesIncludeTax: false, rates: DEFAULT_TAX_RATES.map((r) => ({ ...r })) },
  payments: {
    card: true,
    paypal: true,
    bankTransfer: true,
    cashOnDelivery: false,
    bankTransferInstructions:
      'Transfer the total to the account shown in your order confirmation email and use the order number as the reference. We ship as soon as the payment arrives.',
  },
  checkout: { customerAccounts: 'optional', orderNotes: true },
};

export type PaymentMethodKey = 'card' | 'paypal' | 'bankTransfer' | 'cashOnDelivery';

export const PAYMENT_METHODS: readonly { key: PaymentMethodKey; label: string; hint: string }[] = [
  { key: 'card', label: 'Card', hint: 'Credit and debit cards.' },
  { key: 'paypal', label: 'PayPal', hint: 'Customers pay with their PayPal account.' },
  { key: 'bankTransfer', label: 'Bank transfer', hint: 'The order waits for the payment to arrive.' },
  { key: 'cashOnDelivery', label: 'Cash on delivery', hint: 'The customer pays the courier.' },
];
