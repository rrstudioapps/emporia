import {
  Customer,
  Discount,
  DiscountStatus,
  DiscountType,
  LOW_STOCK_THRESHOLD,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductStatus,
  ProductVariant,
  SalesChannel,
  StoreData,
} from '../store/store.models';
import {
  APPAREL_SIZES,
  CATEGORIES,
  COLORS,
  COUNTRIES,
  CategorySpec,
  EMAIL_DOMAINS,
  FIRST_NAMES,
  LAST_NAMES,
  SHOE_SIZES,
} from './store-names';
import { Random, createRandom } from './random';

/**
 * Single source of the store's fake data: catalog, customers, orders and discounts.
 *
 * Everything starts from a fixed seed (no real data, emails only on `.test` domains) and is generated
 * once, on first use. The orders are the truth: revenue, customer spend, units sold,
 * stock and discount usage are derived from them with the functions at the bottom, not stored as separate numbers.
 */

export const SEED = 20261115;
export const ORDER_COUNT = 5000;
export const CUSTOMER_COUNT = 800;
export const HISTORY_MONTHS = 18;
const FIRST_ORDER_NUMBER = 1001;
/** Registered customers who have not bought anything yet. */
const CUSTOMERS_WITHOUT_ORDERS = 60;

const DAY = 86_400_000;
const FREE_SHIPPING_FROM = 7_500;

/** Stable key for each hour at which orders usually come in (more weight in the evening). */
const HOUR_WEIGHTS = [1, 1, 0.5, 0.4, 0.3, 0.5, 1, 2, 3, 4, 5, 5, 5, 5, 5, 5, 5, 6, 7, 8, 9, 8, 5, 2];

// ---------------------------------------------------------------------------
// Utility functions

const iso = (ms: number) => new Date(ms).toISOString();
const startOfDay = (ms: number) => ms - (ms % DAY);
const dayKey = (isoDate: string) => isoDate.slice(0, 10);
const monthKey = (isoDate: string) => isoDate.slice(0, 7);
const pad = (n: number, width: number) => String(n).padStart(width, '0');

/** Day of the latest occurrence (month 1-12, day) that is not in the future relative to `now`. */
function lastOccurrence(month: number, day: number, now: number): number {
  const year = new Date(now).getUTCFullYear();
  const candidate = Date.UTC(year, month - 1, day);
  return candidate <= now ? candidate : Date.UTC(year - 1, month - 1, day);
}

/** Friday after the fourth Thursday of November (Black Friday) of the given year. */
function blackFriday(year: number): number {
  const nov1 = new Date(Date.UTC(year, 10, 1)).getUTCDay(); // 0 = Sunday
  const firstThursday = 1 + ((4 - nov1 + 7) % 7);
  return Date.UTC(year, 10, firstThursday + 21 + 1);
}

// ---------------------------------------------------------------------------
// Catalog

interface DraftProduct extends Product {
  /** Weight in sales (generation only). */
  popularity: number;
  /** After this date the product no longer receives orders (archived). */
  retiredAt: number;
}

const euros = (value: number) => Math.round(value) * 100 - 10;

function variantSpecs(spec: CategorySpec, rng: Random): { title: string; options: ProductVariant['options'] }[] {
  const colors = (min: number, max: number) => {
    const pool = [...COLORS];
    const out: string[] = [];
    for (let i = rng.int(min, max); i > 0; i--) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
    return out;
  };
  const sizes = (all: readonly string[], count: number) => {
    const start = rng.int(0, all.length - count);
    return all.slice(start, start + count);
  };
  const grid = (sizeList: readonly string[], colorList: string[]) =>
    sizeList.flatMap((size) => colorList.map((color) => ({ title: `${size} / ${color}`, options: { size, color } })));

  switch (spec.variants) {
    case 'apparel':
      return grid(rng.bool(0.7) ? APPAREL_SIZES : sizes(APPAREL_SIZES, 4), colors(1, 2));
    case 'footwear':
      return grid(sizes(SHOE_SIZES, 5), colors(1, 2));
    case 'colors':
      return colors(1, 3).map((color) => ({ title: color, options: { color } }));
    case 'optional-colors':
      return rng.bool(0.55)
        ? colors(2, 3).map((color) => ({ title: color, options: { color } }))
        : [{ title: 'Default', options: {} }];
    case 'beauty':
      return rng.bool(0.6)
        ? ['50 ml', '100 ml'].map((size) => ({ title: size, options: { size } }))
        : [{ title: 'Default', options: {} }];
    case 'sports':
      return rng.bool(0.5)
        ? colors(2, 2).map((color) => ({ title: color, options: { color } }))
        : [{ title: 'Default', options: {} }];
  }
}

/** SKU suffix of a variant: the values separated by a hyphen, e.g. "41-WHITE". */
function variantSkuSuffix(v: { title: string; options: Record<string, string> }): string {
  const values = Object.values(v.options);
  return (values.length ? values : [v.title])
    .map((x) => x.replace(/[^A-Za-z0-9]+/g, '').toUpperCase())
    .filter(Boolean)
    .join('-');
}

/** Fragments for descriptions: an opening and a closing sentence per category. */
const DESCRIPTION_PARTS: Record<string, { lead: readonly string[]; tail: readonly string[] }> = {
  Apparel: {
    lead: ['Cut from a soft, breathable fabric.', 'An easy-wearing piece with a clean silhouette.', 'Made to be worn on repeat, season after season.'],
    tail: ['Machine washable and built to keep its shape.', 'Pairs with almost anything in your wardrobe.', 'Finished with neat stitching throughout.'],
  },
  Footwear: {
    lead: ['A comfortable pair with a cushioned footbed.', 'Lightweight and supportive from the first step.', 'Built on a flexible sole for all-day wear.'],
    tail: ['The grippy outsole holds up on city streets.', 'Easy to dress up or down.', 'Breaks in quickly, no blisters.'],
  },
  Accessories: {
    lead: ['A small detail that completes the outfit.', 'Carefully made with durable materials.', 'Simple, practical and easy to carry.'],
    tail: ['Sized to fit your daily essentials.', 'A thoughtful gift that is easy to match.', 'Designed to age well with use.'],
  },
  Home: {
    lead: ['Brings a calm, natural feel to any room.', 'Made from quality materials chosen for everyday use.', 'A practical piece with a simple design.'],
    tail: ['Easy to clean and care for.', 'Fits in with most interiors.', 'Made to last for years.'],
  },
  Beauty: {
    lead: ['A gentle formula for daily use.', 'Lightweight texture that absorbs quickly.', 'Made with skin-friendly ingredients.'],
    tail: ['Dermatologically tested and fragrance-light.', 'Suitable for all skin types.', 'Never tested on animals.'],
  },
  Electronics: {
    lead: ['Reliable performance in a compact design.', 'Set up in minutes, no fuss.', 'Thoughtfully engineered for everyday use.'],
    tail: ['Includes a charging cable and a 2-year warranty.', 'Long battery life for the whole day.', 'Works with most phones and laptops.'],
  },
  Sports: {
    lead: ['Designed for training and the weekend alike.', 'Durable and light enough to take anywhere.', 'Performance gear that keeps up with you.'],
    tail: ['Quick-drying and easy to pack.', 'Tested on long runs and short sessions.', 'Good for beginners and regulars alike.'],
  },
};

/** Short description (2 sentences) built from fragments, deterministic per product. */
function describe(category: string, rng: ReturnType<typeof createRandom>): string {
  const parts = DESCRIPTION_PARTS[category] ?? DESCRIPTION_PARTS['Home'];
  return `${rng.pick(parts.lead)} ${rng.pick(parts.tail)}`;
}

function generateProducts(now: number): DraftProduct[] {
  const rng = createRandom(SEED);
  const products: DraftProduct[] = [];
  let serial = 0;

  for (const spec of CATEGORIES) {
    const used = new Map<string, Set<string>>();
    for (let i = 0; i < spec.count; i++) {
      const noun = spec.nouns[i % spec.nouns.length];
      const taken = used.get(noun) ?? new Set<string>();
      used.set(noun, taken);
      let descriptor = rng.pick(spec.descriptors);
      while (taken.has(descriptor)) descriptor = rng.pick(spec.descriptors);
      taken.add(descriptor);

      serial++;
      const sku = `${spec.code}-${pad(serial, 3)}`;
      const price = euros(rng.float(spec.price[0], spec.price[1]));
      const onSale = rng.bool(0.3);
      const variants = variantSpecs(spec, rng).map((v) => ({
        // Without options the single variant has the same SKU as the product.
        sku: Object.keys(v.options).length ? `${sku}-${variantSkuSuffix(v)}` : sku,
        title: v.title,
        options: v.options,
        stock: 0,
        initialStock: 0,
      }));

      // Status and creation date: drafts are recent, archived ones old.
      const roll = rng.next();
      const status: ProductStatus = roll < 0.07 ? 'draft' : roll < 0.14 ? 'archived' : 'active';
      const createdAt =
        status === 'draft' ? now - rng.int(1, 25) * DAY : now - rng.int(30, 700) * DAY;
      const popularity = (0.15 + 5 * Math.pow(rng.next(), 3)) / Math.pow(price / 5000, 0.3);

      products.push({
        id: `prd_${pad(serial, 3)}`,
        name: `${descriptor} ${noun}`,
        description: describe(spec.name, createRandom(SEED + 1000 + serial)),
        sku,
        category: spec.name,
        price,
        compareAtPrice: onSale ? euros((price / 100) * rng.float(1.2, 1.4)) : undefined,
        cost: Math.round((price * rng.float(0.35, 0.55)) / 10) * 10,
        status,
        variants,
        createdAt: iso(createdAt),
        popularity,
        retiredAt: status === 'archived' ? Math.min(createdAt + rng.int(60, 300) * DAY, now - 5 * DAY) : Infinity,
      });
    }
  }
  return products;
}

// ---------------------------------------------------------------------------
// Discounts

interface DraftDiscount extends Omit<Discount, 'usageCount' | 'usageLimit' | 'startsAt' | 'endsAt' | 'status'> {
  start: number;
  end: number | null;
  disabled: boolean;
  /** Weight when several codes are valid on the same day. */
  weight: number;
  limited: boolean;
}

/** The cart of an order, used to check a code's conditions. */
type CartLine = { product: DraftProduct; quantity: number };

/** Cart lines the code applies to (all of them if it has no scope). */
function eligibleLines<T extends CartLine>(code: DraftDiscount, lines: T[]): T[] {
  const cats = code.appliesTo?.kind === 'categories' ? code.appliesTo.categories ?? [] : null;
  return cats ? lines.filter((l) => cats.includes(l.product.category)) : lines;
}

/** Can the code be used with this cart? (minimums, categories; "once per customer" is checked separately) */
function isEligible(code: DraftDiscount, lines: CartLine[]): boolean {
  const subtotal = lines.reduce((sum, l) => sum + l.quantity * l.product.price, 0);
  if (code.minSubtotal !== undefined && subtotal < code.minSubtotal) return false;
  if (code.minQuantity !== undefined && lines.reduce((sum, l) => sum + l.quantity, 0) < code.minQuantity) return false;
  return eligibleLines(code, lines).length > 0;
}

function discountPlan(now: number): DraftDiscount[] {
  const day = (month: number, d: number) => lastOccurrence(month, d, now);
  const endOf = (start: number, days: number) => start + days * DAY - 1;
  const bf = (year: number) => blackFriday(year);
  const lastBf = bf(new Date(now).getUTCFullYear()) <= now ? bf(new Date(now).getUTCFullYear()) : bf(new Date(now).getUTCFullYear() - 1);
  const nextBf = bf(new Date(now).getUTCFullYear()) >= startOfDay(now) ? bf(new Date(now).getUTCFullYear()) : bf(new Date(now).getUTCFullYear() + 1);
  const xmas = lastOccurrence(12, 10, now + 60 * DAY);
  const mk = (code: string, type: DiscountType, value: number, start: number, end: number | null, weight: number, extra: Partial<DraftDiscount> = {}): DraftDiscount => ({
    code, type, value, start, end, weight, disabled: false, limited: false, ...extra,
  });
  return [
    mk('WELCOME10', 'percent', 10, now - 600 * DAY, null, 6, { oncePerCustomer: true }),
    mk('NEWSLETTER5', 'fixed', 500, now - 420 * DAY, null, 4, { minSubtotal: 3000 }),
    mk('FREESHIP', 'free_shipping', 0, now - 330 * DAY, null, 3, { minSubtotal: 2500 }),
    mk('VIP20', 'percent', 20, now - 200 * DAY, null, 1, { limited: true, minSubtotal: 8000, oncePerCustomer: true }),
    mk('SPRING15', 'percent', 15, day(3, 15), endOf(day(3, 15), 31), 5, { appliesTo: { kind: 'categories', categories: ['Apparel', 'Footwear'] } }),
    mk('SUMMER20', 'percent', 20, day(6, 20), endOf(day(6, 20), 42), 5, { appliesTo: { kind: 'categories', categories: ['Sports', 'Accessories'] } }),
    mk('SCHOOL10', 'percent', 10, day(9, 1), endOf(day(9, 1), 21), 4, { limited: true, minQuantity: 2 }),
    mk('BLACKFRIDAY25', 'percent', 25, lastBf - 3 * DAY, endOf(lastBf - 3 * DAY, 11), 14),
    // Christmas: the next campaign if less than 60 days away, so that in the days before Black Friday (when the campaign
    // Black Friday has already started) there is always at least one scheduled code.
    mk('XMAS10', 'fixed', 1000, xmas, endOf(xmas, 15), 6, { limited: true, minSubtotal: 5000 }),
    mk('FLASH10', 'fixed', 1000, startOfDay(now) - 5 * DAY, endOf(startOfDay(now) + 9 * DAY, 1), 6),
    mk('OLDWELCOME5', 'percent', 5, now - 560 * DAY, now - 200 * DAY, 3, { disabled: true, oncePerCustomer: true }),
    mk('BLACKFRIDAY26', 'percent', 25, nextBf - 3 * DAY, endOf(nextBf - 3 * DAY, 11), 14),
  ];
}

// ---------------------------------------------------------------------------
// Orders and customers

/** Weight of a day: seasonality (November-December peak), slight growth, days of the week. */
function dayWeight(dayStart: number, firstDay: number, lastDay: number): number {
  const date = new Date(dayStart);
  const month = date.getUTCMonth();
  const seasonal = [0.9, 0.82, 0.92, 0.95, 1, 0.95, 0.88, 0.8, 0.98, 1.1, 1.55, 1.45][month];
  const growth = 0.75 + 0.5 * ((dayStart - firstDay) / Math.max(1, lastDay - firstDay));
  const weekday = [1.05, 0.95, 0.9, 0.95, 1, 1.15, 1.2][date.getUTCDay()];
  let events = 1;
  const bf = blackFriday(date.getUTCFullYear());
  if (dayStart >= bf - DAY && dayStart <= bf + 3 * DAY) events = 2.2; // Black Friday ... Cyber Monday
  else if (month === 11 && date.getUTCDate() > 23) events = 0.55; // between Christmas and New Year
  return seasonal * growth * weekday * events;
}

type DraftOrder = { ts: number; slot: number; lines: { product: DraftProduct; variant: ProductVariant; quantity: number }[]; code?: DraftDiscount };

function pickCountry(rng: Random): string {
  return rng.weighted(COUNTRIES.map((c) => c.code), COUNTRIES.map((c) => c.weight));
}

function statusFor(ageDays: number, rng: Random): { status: OrderStatus; payment: PaymentStatus } {
  if (rng.bool(ageDays < 2 ? 0.25 : ageDays < 5 ? 0.05 : 0.004)) return { status: 'pending', payment: 'pending' };
  if (rng.bool(ageDays < 3 ? 0.45 : ageDays < 7 ? 0.2 : 0.01)) return { status: 'paid', payment: 'paid' };
  if (rng.bool(0.04)) return { status: 'cancelled', payment: 'voided' };
  if (rng.bool(0.055)) return { status: 'refunded', payment: 'refunded' };
  return { status: 'fulfilled', payment: 'paid' };
}

function generateCustomersAndOrders(now: number, products: DraftProduct[], plan: DraftDiscount[]) {
  const rng = createRandom(SEED + 1);
  const today = startOfDay(now);
  const first = Date.UTC(new Date(today).getUTCFullYear(), new Date(today).getUTCMonth() - HISTORY_MONTHS, new Date(today).getUTCDate());

  // 1. Order days: ORDER_COUNT weighted draws, so the total is exact.
  const days: number[] = [];
  const cumulative: number[] = [];
  let total = 0;
  for (let d = first; d <= today; d += DAY) {
    days.push(d);
    total += dayWeight(d, first, today);
    cumulative.push(total);
  }
  const stamps: number[] = [];
  for (let i = 0; i < ORDER_COUNT; i++) {
    const target = rng.next() * total;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const hour = rng.weighted([...HOUR_WEIGHTS.keys()], HOUR_WEIGHTS);
    const inDay = (hour * 60 + rng.int(0, 59)) * 60_000 + rng.int(0, 59) * 1000;
    // No orders in the future today.
    stamps.push(days[lo] + (days[lo] === today ? Math.min(inDay, Math.max(60_000, now - today - 60_000)) : inDay));
  }
  stamps.sort((a, b) => a - b);

  // 2. One customer per order: new ones enter in chronological order, the others are returning.
  const buyers = CUSTOMER_COUNT - CUSTOMERS_WITHOUT_ORDERS;
  const slotCreated: number[] = [];
  const drafts: DraftOrder[] = [];
  /** Code|customer pairs already used, for "once per customer" codes. */
  const usedBy = new Set<string>();
  // Dates are converted only once: `available` runs for each of the ~5,000 orders.
  const createdMs = new Map(products.map((p) => [p, Date.parse(p.createdAt)] as const));
  const available = (ts: number) => products.filter((p) => createdMs.get(p)! <= ts && ts <= p.retiredAt && p.status !== 'draft');

  stamps.forEach((ts, i) => {
    const remaining = ORDER_COUNT - i;
    const toActivate = buyers - slotCreated.length;
    const isNew = slotCreated.length === 0 || (toActivate > 0 && (toActivate >= remaining || rng.bool(toActivate / remaining)));
    let slot: number;
    if (isNew) {
      slot = slotCreated.length;
      slotCreated.push(ts - rng.int(0, 20) * 60_000);
    } else {
      // A few very loyal customers, many occasional ones.
      slot = Math.floor(slotCreated.length * Math.pow(rng.next(), 1.6));
    }

    const open = available(ts);
    const pool = open.length ? open : products.filter((p) => p.status !== 'draft');
    const lines: DraftOrder['lines'] = [];
    for (let n = rng.weighted([1, 2, 3, 4], [55, 28, 12, 5]); n > 0; n--) {
      const product = rng.weighted(pool, pool.map((p) => p.popularity));
      if (lines.some((l) => l.product === product)) continue;
      const variant = rng.pick(product.variants);
      lines.push({ product, variant, quantity: rng.weighted([1, 2, 3], [72, 20, 8]) });
    }

    const cart = lines.map((l) => ({ product: l.product, quantity: l.quantity }));
    const valid = plan.filter(
      (c) =>
        !c.disabled &&
        c.start <= ts &&
        (c.end === null || ts <= c.end) &&
        isEligible(c, cart) &&
        !(c.oncePerCustomer && usedBy.has(`${c.code}|${slot}`)),
    );
    const code = valid.length && rng.bool(0.22) ? rng.weighted(valid, valid.map((c) => c.weight)) : undefined;
    if (code?.oncePerCustomer) usedBy.add(`${code.code}|${slot}`);
    drafts.push({ ts, slot, lines, code });
  });

  // 3. Customers: those with orders (created at first purchase) plus those who signed up without purchases.
  const customerRng = createRandom(SEED + 2);
  const people: Omit<Customer, 'id'>[] = [];
  const emails = new Set<string>();
  const person = (createdAt: number, country: string): Omit<Customer, 'id'> => {
    const first = customerRng.pick(FIRST_NAMES);
    const last = customerRng.pick(LAST_NAMES);
    const base = `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z.]+/g, '');
    let email = `${base}@${customerRng.pick(EMAIL_DOMAINS)}`;
    for (let n = 2; emails.has(email); n++) email = `${base}${n}@${customerRng.pick(EMAIL_DOMAINS)}`;
    emails.add(email);
    return { name: `${first} ${last}`, email, country, createdAt: iso(createdAt), marketingOptIn: customerRng.bool(0.45) };
  };
  const slotPeople = slotCreated.map((created) => person(created, pickCountry(customerRng)));
  const idle = Array.from({ length: CUSTOMERS_WITHOUT_ORDERS }, () =>
    person(first + customerRng.int(0, (today - first) / DAY - 1) * DAY + customerRng.int(0, DAY - 1), pickCountry(customerRng)),
  );

  // Sort by creation date and assign ids; `slotId` links customers with orders.
  const everyone = [...slotPeople.map((p, slot) => ({ p, slot })), ...idle.map((p) => ({ p, slot: -1 }))];
  everyone.sort((a, b) => a.p.createdAt.localeCompare(b.p.createdAt));
  const slotId = new Map<number, string>();
  const customers: Customer[] = everyone.map(({ p, slot }, i) => {
    const id = `cus_${pad(i + 1, 4)}`;
    if (slot >= 0) slotId.set(slot, id);
    return { id, ...p };
  });
  const customerById = new Map(customers.map((c) => [c.id, c]));

  // 4. Actual orders: totals, status, channel.
  const orderRng = createRandom(SEED + 3);
  const orders: Order[] = drafts.map((draft, i) => {
    const number = FIRST_ORDER_NUMBER + i;
    const customerId = slotId.get(draft.slot)!;
    const customer = customerById.get(customerId)!;
    const channel: SalesChannel = orderRng.weighted(['online_store', 'marketplace', 'social', 'pos'], [62, 18, 12, 8]);
    const shippingCountry = channel === 'pos' ? 'IT' : orderRng.bool(0.92) ? customer.country : pickCountry(orderRng);

    const items: OrderItem[] = draft.lines.map((l) => ({
      productId: l.product.id,
      variantSku: l.variant.sku,
      quantity: l.quantity,
      unitPrice: l.product.price,
    }));
    const subtotal = items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);

    let discount = 0;
    let discountCode: string | undefined;
    let freeShipping = false;
    if (draft.code) {
      // With a category scope the discount applies only to the lines of those categories.
      const base = eligibleLines(draft.code, draft.lines).reduce((sum, l) => sum + l.quantity * l.product.price, 0);
      if (draft.code.type === 'percent') discount = Math.round((base * draft.code.value) / 100);
      else if (draft.code.type === 'fixed') discount = Math.min(draft.code.value, base);
      else freeShipping = true;
      discountCode = draft.code.code;
    }
    const net = subtotal - discount;
    const shipBase = shippingCountry === 'IT' ? 490 : shippingCountry === 'GB' || shippingCountry === 'US' ? 1290 : 790;
    const shipping = channel === 'pos' || freeShipping || net >= FREE_SHIPPING_FROM ? 0 : shipBase;
    const taxRate = COUNTRIES.find((c) => c.code === shippingCountry)!.taxRate;
    const tax = Math.round(net * taxRate);
    const { status, payment } = statusFor((today - startOfDay(draft.ts)) / DAY, orderRng);

    return {
      id: `ord_${number}`,
      number,
      customerId,
      createdAt: iso(draft.ts),
      items,
      subtotal,
      discount,
      shipping,
      tax,
      total: net + shipping + tax,
      discountCode,
      status,
      paymentStatus: payment,
      channel,
      shippingCountry,
    };
  });

  return { customers, orders };
}

// ---------------------------------------------------------------------------
// Generation

/** An order takes stock out until it is cancelled or refunded (a refund puts the goods back on the shelf). */
export const isCommittedOrder = (o: Order): boolean => o.status === 'pending' || o.status === 'paid' || o.status === 'fulfilled';

/** An order generates revenue when it is paid or fulfilled. */
export const isRevenueOrder = (o: Order): boolean => o.status === 'paid' || o.status === 'fulfilled';

/** How much of an order has already been refunded (a `refunded` order has been refunded in full). */
export const refundedOf = (o: Order): number => o.refunded ?? (o.status === 'refunded' ? o.total : 0);

/** Takings of an order that generates revenue, net of partial refunds. */
const netRevenue = (o: Order): number => o.total - refundedOf(o);

/**
 * Incoming reorders on some of the nearly sold-out variants. It uses a separate generator, so
 * nothing changes in the data already produced (stock included).
 */
function addIncomingStock(products: Product[], now: number): void {
  const rng = createRandom(SEED + 7);
  for (const product of products) {
    if (product.status !== 'active') continue;
    for (const v of product.variants) {
      if (v.stock > LOW_STOCK_THRESHOLD || !rng.bool(0.6)) continue;
      v.incoming = {
        quantity: rng.int(2, 6) * 10,
        expectedAt: new Date(now + rng.int(3, 21) * 86_400_000).toISOString(),
      };
    }
  }
}

/**
 * Generates all the data. With the same `now` the result is identical; `now` only places
 * the history "over the last 18 months up to today" (tests pass a fixed one).
 */
export function generateStoreData(now: number = Date.now()): StoreData {
  const draftProducts = generateProducts(now);
  const plan = discountPlan(now);
  const { customers, orders } = generateCustomersAndOrders(now, draftProducts, plan);

  // Stock: what the orders have committed, plus a residual reserve (a few nearly sold-out products).
  const committed = new Map<string, number>();
  for (const o of orders) {
    if (!isCommittedOrder(o)) continue;
    for (const it of o.items) committed.set(it.variantSku, it.quantity + (committed.get(it.variantSku) ?? 0));
  }
  const stockRng = createRandom(SEED + 4);
  const sellers = draftProducts.filter((p) => p.status === 'active');
  const lowProducts = new Set(Array.from({ length: 9 }, () => stockRng.pick(sellers).id));
  const products: Product[] = draftProducts.map((draft) => {
    const product: Product & Partial<DraftProduct> = { ...draft };
    delete product.popularity;
    delete product.retiredAt;
    for (const v of product.variants) {
      const sold = committed.get(v.sku) ?? 0;
      let remaining = stockRng.int(12, 140);
      if (product.status === 'draft') remaining = stockRng.int(20, 60);
      else if (lowProducts.has(product.id) && stockRng.bool(0.6)) remaining = stockRng.int(0, LOW_STOCK_THRESHOLD);
      v.stock = remaining;
      v.initialStock = sold + remaining;
    }
    return product;
  });
  addIncomingStock(products, now);

  const usage = new Map<string, number>();
  for (const o of orders) if (o.discountCode) usage.set(o.discountCode, (usage.get(o.discountCode) ?? 0) + 1);
  const discounts: Discount[] = plan.map((d) => {
    const usageCount = usage.get(d.code) ?? 0;
    const status: DiscountStatus = d.disabled
      ? 'disabled'
      : d.start > now
        ? 'scheduled'
        : d.end !== null && d.end < now
          ? 'expired'
          : 'active';
    return {
      code: d.code,
      type: d.type,
      value: d.value,
      usageCount,
      usageLimit: d.limited ? Math.max(50, Math.ceil((usageCount * 1.25) / 50) * 50) : null,
      startsAt: iso(d.start),
      endsAt: d.end === null ? null : iso(d.end),
      ...(d.disabled ? { disabled: true } : {}),
      ...(d.appliesTo ? { appliesTo: d.appliesTo } : {}),
      ...(d.minSubtotal !== undefined ? { minSubtotal: d.minSubtotal } : {}),
      ...(d.minQuantity !== undefined ? { minQuantity: d.minQuantity } : {}),
      ...(d.oncePerCustomer ? { oncePerCustomer: true } : {}),
      status,
    };
  });

  return { generatedAt: iso(now), products, customers, orders, discounts };
}

let cached: StoreData | undefined;

/** The store data, generated on first use and then reused. */
export function getStoreData(): StoreData {
  return (cached ??= generateStoreData());
}

// ---------------------------------------------------------------------------
// Functions derived from the orders

export interface DailyStats {
  /** YYYY-MM-DD (UTC). */
  date: string;
  /** Cents, paid or fulfilled orders only, net of partial refunds. */
  revenue: number;
  /** Paid or fulfilled orders. */
  orders: number;
}

export interface MonthlyStats {
  /** YYYY-MM (UTC). */
  month: string;
  revenue: number;
  /** All orders received in the month, whatever the status. */
  orders: number;
  /** Paid or fulfilled orders (those that make up the revenue). */
  paidOrders: number;
  /** Revenue / paid orders, in cents; 0 if there are none. */
  averageOrderValue: number;
}

/** Daily revenue, without gaps: days without orders count as 0. */
export function dailyRevenue(data: StoreData = getStoreData()): DailyStats[] {
  const byDay = new Map<string, DailyStats>();
  for (const o of data.orders) {
    if (!isRevenueOrder(o)) continue;
    const key = dayKey(o.createdAt);
    const row = byDay.get(key) ?? { date: key, revenue: 0, orders: 0 };
    row.revenue += netRevenue(o);
    row.orders++;
    byDay.set(key, row);
  }
  const out: DailyStats[] = [];
  if (!data.orders.length) return out;
  const end = startOfDay(Date.parse(data.generatedAt));
  for (let d = startOfDay(Date.parse(data.orders[0].createdAt)); d <= end; d += DAY) {
    const key = dayKey(iso(d));
    out.push(byDay.get(key) ?? { date: key, revenue: 0, orders: 0 });
  }
  return out;
}

/** Revenue, number of orders and average value per month. */
export function monthlyRevenue(data: StoreData = getStoreData()): MonthlyStats[] {
  const byMonth = new Map<string, MonthlyStats>();
  for (const o of data.orders) {
    const key = monthKey(o.createdAt);
    const row = byMonth.get(key) ?? { month: key, revenue: 0, orders: 0, paidOrders: 0, averageOrderValue: 0 };
    row.orders++;
    if (isRevenueOrder(o)) {
      row.revenue += netRevenue(o);
      row.paidOrders++;
    }
    byMonth.set(key, row);
  }
  const rows = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
  for (const r of rows) r.averageOrderValue = r.paidOrders ? Math.round(r.revenue / r.paidOrders) : 0;
  return rows;
}

export interface CustomerSpend {
  customerId: string;
  /** All the customer's orders. */
  orders: number;
  /** Sum of paid or fulfilled orders, net of refunds, in cents. */
  totalSpent: number;
  lastOrderAt: string | null;
}

/** Spend of each customer (including those who have not ordered yet, with zero). */
export function customerSpend(data: StoreData = getStoreData()): Map<string, CustomerSpend> {
  const out = new Map<string, CustomerSpend>(
    data.customers.map((c) => [c.id, { customerId: c.id, orders: 0, totalSpent: 0, lastOrderAt: null }]),
  );
  for (const o of data.orders) {
    const row = out.get(o.customerId)!;
    row.orders++;
    if (isRevenueOrder(o)) row.totalSpent += netRevenue(o);
    if (!row.lastOrderAt || o.createdAt > row.lastOrderAt) row.lastOrderAt = o.createdAt;
  }
  return out;
}

/** Units sold per product (paid or fulfilled orders only). */
export function unitsSoldByProduct(data: StoreData = getStoreData()): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of data.orders) {
    if (!isRevenueOrder(o)) continue;
    for (const it of o.items) out.set(it.productId, (out.get(it.productId) ?? 0) + it.quantity);
  }
  return out;
}

export interface LowStockVariant {
  product: Product;
  variant: ProductVariant;
}

/** Variants of active products with stock at or below the threshold, lowest first. */
export function lowStockVariants(data: StoreData = getStoreData(), threshold = LOW_STOCK_THRESHOLD): LowStockVariant[] {
  return data.products
    .filter((p) => p.status === 'active')
    .flatMap((product) => product.variants.filter((v) => v.stock <= threshold).map((variant) => ({ product, variant })))
    .sort((a, b) => a.variant.stock - b.variant.stock || a.product.name.localeCompare(b.product.name));
}
