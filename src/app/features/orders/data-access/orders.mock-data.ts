import { createRandom } from '../../../core/mock/random';
import { Customer, Order } from '../../../core/store/store.models';
import { formatPrice } from '../../../shared/utils/money';
import { CHANNEL_LABELS, OrderEvent, ShippingAddress } from './orders.models';

/**
 * Fake data the orders model does not contain: shipping address and event
 * history. They are derived deterministically from the order (same order, same result),
 * without storing anything: only the user's actions in the demo end up in localStorage.
 */

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

interface CountrySpec {
  name: string;
  cities: { city: string; region?: string }[];
  streets: string[];
  /** true: "12 Baker Street"; false: "Via Roma 12". */
  numberFirst: boolean;
  postal: (digits: (n: number) => string, letters: (n: number) => string) => string;
  secondLine: string;
}

const COUNTRY_SPECS: Record<string, CountrySpec> = {
  IT: {
    name: 'Italy',
    cities: [
      { city: 'Milano', region: 'MI' },
      { city: 'Roma', region: 'RM' },
      { city: 'Torino', region: 'TO' },
      { city: 'Bologna', region: 'BO' },
      { city: 'Firenze', region: 'FI' },
      { city: 'Napoli', region: 'NA' },
    ],
    streets: [
      'Via Garibaldi',
      'Via Roma',
      'Corso Italia',
      'Via Mazzini',
      'Via Dante',
      'Viale Europa',
    ],
    numberFirst: false,
    postal: (d) => d(5),
    secondLine: 'Interno',
  },
  DE: {
    name: 'Germany',
    cities: [
      { city: 'Berlin' },
      { city: 'Hamburg' },
      { city: 'München' },
      { city: 'Köln' },
      { city: 'Leipzig' },
    ],
    streets: ['Hauptstraße', 'Bahnhofstraße', 'Gartenweg', 'Schillerstraße', 'Lindenallee'],
    numberFirst: false,
    postal: (d) => d(5),
    secondLine: 'Hinterhaus',
  },
  FR: {
    name: 'France',
    cities: [
      { city: 'Paris' },
      { city: 'Lyon' },
      { city: 'Marseille' },
      { city: 'Toulouse' },
      { city: 'Nantes' },
    ],
    streets: ['Rue de la Paix', 'Avenue Victor Hugo', 'Rue des Lilas', 'Boulevard Voltaire'],
    numberFirst: true,
    postal: (d) => d(5),
    secondLine: 'Appartement',
  },
  ES: {
    name: 'Spain',
    cities: [{ city: 'Madrid' }, { city: 'Barcelona' }, { city: 'Valencia' }, { city: 'Sevilla' }],
    streets: ['Calle Mayor', 'Avenida de la Constitución', 'Calle del Sol', 'Paseo de Gracia'],
    numberFirst: false,
    postal: (d) => d(5),
    secondLine: 'Piso',
  },
  GB: {
    name: 'United Kingdom',
    cities: [
      { city: 'London' },
      { city: 'Manchester' },
      { city: 'Bristol' },
      { city: 'Leeds' },
      { city: 'Glasgow' },
    ],
    streets: ['High Street', 'Station Road', 'Church Lane', 'Victoria Road', 'Park Avenue'],
    numberFirst: true,
    postal: (d, l) => `${l(2)}${d(1)} ${d(1)}${l(2)}`,
    secondLine: 'Flat',
  },
  NL: {
    name: 'Netherlands',
    cities: [
      { city: 'Amsterdam' },
      { city: 'Rotterdam' },
      { city: 'Utrecht' },
      { city: 'Eindhoven' },
    ],
    streets: ['Kerkstraat', 'Dorpsstraat', 'Molenweg', 'Prinsengracht'],
    numberFirst: false,
    postal: (d, l) => `${d(4)} ${l(2)}`,
    secondLine: 'Unit',
  },
  US: {
    name: 'United States',
    cities: [
      { city: 'Austin', region: 'TX' },
      { city: 'Portland', region: 'OR' },
      { city: 'Denver', region: 'CO' },
      { city: 'Chicago', region: 'IL' },
      { city: 'Brooklyn', region: 'NY' },
    ],
    streets: ['Maple Street', 'Oak Avenue', 'Washington Boulevard', 'Main Street', 'Cedar Lane'],
    numberFirst: true,
    postal: (d) => d(5),
    secondLine: 'Apt',
  },
  AT: {
    name: 'Austria',
    cities: [{ city: 'Wien' }, { city: 'Graz' }, { city: 'Salzburg' }, { city: 'Linz' }],
    streets: ['Ringstraße', 'Mariahilfer Straße', 'Schubertgasse', 'Hauptplatz'],
    numberFirst: false,
    postal: (d) => d(4),
    secondLine: 'Stiege',
  },
  BE: {
    name: 'Belgium',
    cities: [{ city: 'Bruxelles' }, { city: 'Antwerpen' }, { city: 'Gent' }, { city: 'Liège' }],
    streets: ['Rue Neuve', 'Meir', 'Avenue Louise', 'Korenmarkt'],
    numberFirst: false,
    postal: (d) => d(4),
    secondLine: 'Bus',
  },
  PT: {
    name: 'Portugal',
    cities: [{ city: 'Lisboa' }, { city: 'Porto' }, { city: 'Braga' }, { city: 'Coimbra' }],
    streets: ['Rua Augusta', 'Avenida da Liberdade', 'Rua das Flores', 'Praça do Comércio'],
    numberFirst: false,
    postal: (d) => `${d(4)}-${d(3)}`,
    secondLine: 'Andar',
  },
  SE: {
    name: 'Sweden',
    cities: [{ city: 'Stockholm' }, { city: 'Göteborg' }, { city: 'Malmö' }, { city: 'Uppsala' }],
    streets: ['Drottninggatan', 'Storgatan', 'Kungsgatan', 'Västerlånggatan'],
    numberFirst: false,
    postal: (d) => `${d(3)} ${d(2)}`,
    secondLine: 'Lgh',
  },
  IE: {
    name: 'Ireland',
    cities: [
      { city: 'Dublin', region: 'Co. Dublin' },
      { city: 'Cork', region: 'Co. Cork' },
      { city: 'Galway', region: 'Co. Galway' },
      { city: 'Limerick', region: 'Co. Limerick' },
    ],
    streets: ['Main Street', 'Church Road', 'Patrick Street', 'O’Connell Street'],
    numberFirst: true,
    postal: (d, l) => `${l(1)}${d(2)} ${l(1)}${d(3)}`,
    secondLine: 'Apartment',
  },
};

const regionName = (code: string): string =>
  COUNTRY_SPECS[code]?.name ?? new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;

/** Fake shipping address, consistent with the order's country (same order, same address). */
export function shippingAddressFor(order: Order, customer: Customer): ShippingAddress {
  const rng = createRandom(order.number * 7919 + 13);
  const spec = COUNTRY_SPECS[order.shippingCountry] ?? COUNTRY_SPECS['IT'];
  const digits = (n: number) => Array.from({ length: n }, () => rng.int(0, 9)).join('');
  const letters = (n: number) =>
    Array.from({ length: n }, () => String.fromCharCode(65 + rng.int(0, 25))).join('');
  const place = rng.pick(spec.cities);
  const street = rng.pick(spec.streets);
  const number = rng.int(1, 160);
  const apartment = rng.bool(0.3) ? `${spec.secondLine} ${rng.int(1, 24)}` : undefined;
  return {
    name: customer.name,
    line1: spec.numberFirst ? `${number} ${street}` : `${street} ${number}`,
    ...(apartment ? { line2: apartment } : {}),
    postalCode: spec.postal(digits, letters),
    city: place.city,
    ...(place.region ? { region: place.region } : {}),
    country: order.shippingCountry,
    countryName: regionName(order.shippingCountry),
  };
}

/** Most-used carriers in the country, for the fake data and for bulk shipping. */
export function carriersFor(country: string): string[] {
  switch (country) {
    case 'IT':
      return ['BRT', 'GLS', 'DHL'];
    case 'US':
      return ['UPS', 'FedEx', 'USPS'];
    case 'GB':
      return ['Royal Mail', 'DPD', 'DHL'];
    default:
      return ['DHL', 'DPD', 'GLS', 'UPS'];
  }
}

/** Fake tracking number in the carrier's typical format. */
export function trackingNumberFor(carrier: string, seed: number): string {
  const rng = createRandom(seed);
  const digits = (n: number) => Array.from({ length: n }, () => rng.int(0, 9)).join('');
  switch (carrier) {
    case 'UPS':
      return `1Z${digits(3)}${Array.from({ length: 3 }, () => String.fromCharCode(65 + rng.int(0, 25))).join('')}${digits(10)}`;
    case 'FedEx':
      return digits(12);
    case 'USPS':
      return `94${digits(20)}`;
    case 'Royal Mail':
      return `AB${digits(9)}GB`;
    case 'DHL':
      return digits(10);
    default:
      return digits(12);
  }
}

const REFUND_REASONS = [
  'Item arrived damaged',
  'Wrong size, customer changed mind',
  'Not as described',
  'Ordered by mistake',
];
const CANCEL_REASONS = [
  'Customer asked to cancel',
  'Payment problem',
  'Item out of stock',
  'Duplicate order',
];
const NOTES = [
  'Customer asked for a gift receipt.',
  'Delivery to the neighbour is fine.',
  'Customer emailed about the delivery date.',
  'Address checked by phone.',
];

/**
 * Initial history of an order, consistent with its status in the generated data.
 * The instants are capped at `now` (an order from yesterday cannot be "shipped tomorrow").
 */
export function baseEvents(order: Order, now: number): OrderEvent[] {
  const rng = createRandom(order.number * 104729 + 7);
  const created = new Date(order.createdAt).getTime();
  const events: OrderEvent[] = [];
  const add = (
    type: OrderEvent['type'],
    at: number,
    message: string,
    extra: Partial<OrderEvent> = {},
  ) =>
    events.push({
      id: `${order.id}_e${events.length + 1}`,
      type,
      at: new Date(Math.min(at, now)).toISOString(),
      message,
      ...extra,
    });

  add('created', created, `Order placed on ${CHANNEL_LABELS[order.channel]}`);
  const paidAt = created + rng.int(1, 6) * MINUTE;
  const paid =
    order.status === 'paid' || order.status === 'fulfilled' || order.status === 'refunded';
  if (paid) add('paid', paidAt, `Payment received: ${formatPrice(order.total)}`);

  const shipped = order.status === 'fulfilled' || (order.status === 'refunded' && rng.bool(0.6));
  let shippedAt = paidAt;
  if (shipped) {
    shippedAt = paidAt + rng.int(4, 60) * HOUR;
    const carrier = rng.pick(carriersFor(order.shippingCountry));
    const trackingNumber = trackingNumberFor(carrier, order.number);
    add('fulfilled', shippedAt, `Shipped with ${carrier}`, {
      carrier,
      trackingNumber,
      notifiedCustomer: true,
    });
  }
  if (order.status === 'refunded') {
    add('refunded', shippedAt + rng.int(2, 9) * DAY, `Refunded ${formatPrice(order.total)}`, {
      amount: order.total,
      reason: rng.pick(REFUND_REASONS),
      restocked: shipped,
    });
  }
  if (order.status === 'cancelled') {
    add('cancelled', created + rng.int(10, 1200) * MINUTE, 'Order cancelled', {
      reason: rng.pick(CANCEL_REASONS),
      restocked: true,
    });
  }
  if (rng.bool(0.08)) add('note', created + rng.int(1, 30) * HOUR, rng.pick(NOTES));
  return events.sort((a, b) => a.at.localeCompare(b.at));
}
