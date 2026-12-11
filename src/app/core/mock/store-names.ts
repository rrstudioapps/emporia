/** Word lists for the names in the store's fake data (core/mock/store-data.ts). All made up. */

export interface CategorySpec {
  name: string;
  /** Three letters for the SKUs. */
  code: string;
  /** How many products to generate (the sum is ~120). */
  count: number;
  nouns: readonly string[];
  descriptors: readonly string[];
  /** Price range in whole euros (tax excluded). */
  price: readonly [number, number];
  /** How the variants are declined. */
  variants: 'apparel' | 'footwear' | 'colors' | 'optional-colors' | 'beauty' | 'sports';
}

export const CATEGORIES: readonly CategorySpec[] = [
  {
    name: 'Apparel', code: 'APP', count: 22, price: [19, 140], variants: 'apparel',
    nouns: ['T-Shirt', 'Crew Sweater', 'Hoodie', 'Linen Shirt', 'Chino Trousers', 'Denim Jacket', 'Wool Coat', 'Midi Dress', 'Pleated Skirt', 'Rain Jacket', 'Polo Shirt', 'Cardigan', 'Joggers', 'Overshirt'],
    descriptors: ['Merino', 'Organic Cotton', 'Relaxed', 'Everyday', 'Heritage', 'Slim', 'Brushed', 'Washed', 'Cropped', 'Classic', 'Coastal', 'Urban'],
  },
  {
    name: 'Footwear', code: 'FTW', count: 14, price: [49, 180], variants: 'footwear',
    nouns: ['Sneakers', 'Leather Boots', 'Loafers', 'Trail Runners', 'Canvas Slip-Ons', 'Chelsea Boots', 'Sandals', 'Derby Shoes', 'High-Tops', 'Espadrilles'],
    descriptors: ['Atlas', 'Harbor', 'Summit', 'Alder', 'Cobalt', 'Meadow', 'Tidal', 'Ember'],
  },
  {
    name: 'Accessories', code: 'ACC', count: 18, price: [12, 120], variants: 'optional-colors',
    nouns: ['Leather Belt', 'Canvas Tote', 'Wool Beanie', 'Silk Scarf', 'Card Holder', 'Crossbody Bag', 'Aviator Sunglasses', 'Daypack', 'Watch Strap', 'Bifold Wallet', 'Baseball Cap', 'Leather Gloves'],
    descriptors: ['Coastal', 'Heritage', 'Studio', 'Nordic', 'Field', 'Everyday', 'Linen', 'Vintage'],
  },
  {
    name: 'Home', code: 'HOM', count: 20, price: [9, 160], variants: 'optional-colors',
    nouns: ['Ceramic Mug', 'Cushion Cover', 'Soy Candle', 'Glass Carafe', 'Wool Throw', 'Serving Board', 'Stoneware Bowl Set', 'Table Lamp', 'Bath Towel Set', 'Wall Clock', 'Plant Pot', 'Bedside Tray'],
    descriptors: ['Oak', 'Linen', 'Terracotta', 'Nordic', 'Sage', 'Amber', 'Slate', 'Harvest'],
  },
  {
    name: 'Beauty', code: 'BEA', count: 16, price: [8, 75], variants: 'beauty',
    nouns: ['Face Cream', 'Vitamin C Serum', 'Hand Balm', 'Body Oil', 'Shampoo Bar', 'Lip Balm Trio', 'Beard Oil', 'Clay Mask', 'Eau de Toilette', 'Sunscreen SPF 50'],
    descriptors: ['Hydrating', 'Botanical', 'Night', 'Daily', 'Calming', 'Citrus', 'Sensitive'],
  },
  {
    name: 'Electronics', code: 'ELE', count: 18, price: [19, 299], variants: 'colors',
    nouns: ['Wireless Earbuds', 'Bluetooth Speaker', 'Power Bank', 'USB-C Charger', 'Mechanical Keyboard', 'Smart Plug', 'LED Desk Lamp', 'HD Webcam', 'Phone Stand', 'Over-Ear Headphones', 'Portable Monitor'],
    descriptors: ['Nova', 'Pulse', 'Volt', 'Orbit', 'Echo', 'Lumen', 'Pixel'],
  },
  {
    name: 'Sports', code: 'SPT', count: 12, price: [12, 130], variants: 'sports',
    nouns: ['Yoga Mat', 'Insulated Bottle', 'Resistance Bands', 'Running Belt', 'Trail Backpack', 'Gym Duffel', 'Jump Rope', 'Foam Roller', 'Camp Mug', 'Trekking Poles'],
    descriptors: ['Summit', 'Trail', 'Peak', 'Flow', 'Core', 'Ridge'],
  },
];

export const COLORS = ['Black', 'Navy', 'Sand', 'Olive', 'White', 'Rust', 'Graphite', 'Teal'] as const;
export const APPAREL_SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;
export const SHOE_SIZES = ['38', '39', '40', '41', '42', '43', '44', '45'] as const;

export const FIRST_NAMES = [
  'Alessia', 'Marco', 'Giulia', 'Luca', 'Sofia', 'Matteo', 'Chiara', 'Davide', 'Elena', 'Paolo', 'Marta', 'Andrea',
  'Anna', 'Lukas', 'Hannah', 'Felix', 'Laura', 'Jonas', 'Mia', 'Elias', 'Camille', 'Hugo', 'Manon', 'Louis',
  'Lucia', 'Pablo', 'Carmen', 'Diego', 'Noor', 'Daan', 'Sanne', 'Bram', 'Emma', 'Oliver', 'Amelia', 'Harry',
  'Isla', 'Jack', 'Ava', 'Noah', 'Maya', 'Ethan', 'Zoe', 'Liam', 'Astrid', 'Erik', 'Freja', 'Oskar',
  'Inês', 'Tiago', 'Clara', 'Rafael', 'Niamh', 'Cian', 'Greta', 'Tomas',
];

export const LAST_NAMES = [
  'Rossi', 'Bianchi', 'Romano', 'Greco', 'Conti', 'Ferrari', 'Moretti', 'Galli', 'Costa', 'Fontana',
  'Müller', 'Schmidt', 'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Koch', 'Richter',
  'Martin', 'Bernard', 'Dubois', 'Laurent', 'Moreau', 'Lefèvre', 'Garcia', 'Lopez', 'Martínez', 'Navarro',
  'de Vries', 'Jansen', 'Bakker', 'Visser', 'Smith', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Walker',
  'Johnson', 'Miller', 'Davis', 'Clark', 'Lindberg', 'Nilsson', 'Andersson', 'Berg',
  'Silva', 'Santos', 'Ferreira', 'Pereira', 'Murphy', 'Kelly', 'Byrne', 'Walsh',
];

export const EMAIL_DOMAINS = ['mail.test', 'example.test', 'post.test', 'inbox.test', 'webmail.test'] as const;

/** Shipping countries with their weight and VAT rate (simplified, applied on the net amount). */
export const COUNTRIES: readonly { code: string; weight: number; taxRate: number }[] = [
  { code: 'IT', weight: 30, taxRate: 0.22 },
  { code: 'DE', weight: 14, taxRate: 0.19 },
  { code: 'FR', weight: 12, taxRate: 0.2 },
  { code: 'ES', weight: 9, taxRate: 0.21 },
  { code: 'GB', weight: 8, taxRate: 0.2 },
  { code: 'NL', weight: 7, taxRate: 0.21 },
  { code: 'US', weight: 7, taxRate: 0 },
  { code: 'AT', weight: 3, taxRate: 0.2 },
  { code: 'BE', weight: 3, taxRate: 0.21 },
  { code: 'PT', weight: 3, taxRate: 0.23 },
  { code: 'SE', weight: 2, taxRate: 0.25 },
  { code: 'IE', weight: 2, taxRate: 0.23 },
];
