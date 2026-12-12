# Emporia — E-commerce Admin Dashboard (Angular)

[![MIT license](https://img.shields.io/badge/license-MIT-ea580c?style=for-the-badge)](LICENSE)
[![Live demo](https://img.shields.io/badge/Live-demo-0f172a?style=for-the-badge)](https://rrstudio.app/emporia/overview)
[![Getting started](https://img.shields.io/badge/Getting-started-0f766e?style=for-the-badge)](https://rrstudio.app/docs/emporia/getting-started/)
[![Support on Ko-fi](https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/rrstudioapps)

An admin dashboard template for online stores, built with Angular 22 (standalone components, signals,
signal forms), Tailwind CSS 4 and ECharts. It runs on realistic fake data out of the box and talks to
your backend by switching one setting.

**[Live demo →](https://rrstudio.app/emporia/overview)** · sign in with
`demo@emporia.app` / `emporia-demo`

![Emporia demo](docs/demo.gif)

> **Version 1.2.0.** Auth, onboarding, settings (profile, security, appearance, notifications, team, API
> keys & webhooks), the app shell, roles and permissions, and the **Overview**, **Orders**, **Products**,
> **Inventory**, **Customers**, **Discounts** and **Store settings** pages. See `CHANGELOG.md`.

> **New here?** Start with the step-by-step guide in [`docs/getting-started.md`](docs/getting-started.md):
> run it, rebrand it, add a page, connect your backend, apply roles and deploy.

## Stack

- Angular 22, standalone components, signals, lazy routes
- Tailwind CSS 4 with design tokens (light/dark theme, 6 accent colors, compact density)
- ECharts 6 through `ngx-echarts`
- Global search (Ctrl/⌘ K) with [ngx-command-palette](https://github.com/rrstudioapps/ngx-command-palette)
- Vitest for unit tests, Playwright for end-to-end tests

## Getting started

Requirements: Node.js 22.22+, 24.15+ or 26+ (as required by Angular 22) and npm 8+.

```bash
npm install
npm start          # http://localhost:4200
npm run build      # production build in dist/emporia/browser/
npm test           # unit tests (Vitest)
npm run e2e        # end-to-end tests (run `npx playwright install` once first)
```

Sign in with the demo account (also shown on the login page):

```
Email:    demo@emporia.app
Password: emporia-demo
```

You can also register a new account: in mock mode it lives in your browser's localStorage. To reset
the demo, clear the site's localStorage (every key starts with `emporia.`).

## Mock and HTTP modes

Every feature talks to an abstract `XxxApi` class with two implementations: a mock one (default, fake
data in memory/localStorage, with latency and the same errors a server would send) and an HTTP one.
The mode is set in `src/app/app.config.ts`:

```ts
provideApi({ mode: 'mock' });                                       // fake data
provideApi({ mode: 'http', baseUrl: 'https://api.your-store.com' }); // your backend
```

The HTTP contract is documented in `docs/openapi.yaml` (OpenAPI 3.1; `npx @redocly/cli lint
docs/openapi.yaml` validates it). Requests carry `Authorization: Bearer <token>`; errors are JSON
`{ "message": "..." }` and the message is shown to the user as is.

## Store data

The data model lives in `src/app/core/store/store.models.ts` (products with variants, customers,
orders, discounts; amounts in euro cents). `src/app/core/mock/store-data.ts` generates the fake store
once, on first use, from a fixed seed: 120 products, 800 customers, about 5,000 orders over the last
18 months (seasonal peak in November and December, light growth) and 12 discount codes. No real data:
all emails use `.test` domains. Revenue, orders, average order value, customer spend, units sold and
stock levels are all derived from the orders, so the numbers always agree with each other.

What you change in the demo (ship, refund or cancel an order, create, edit or delete a product) lives in one
place, `src/app/core/mock/store-state.ts`: the generated data plus your changes, saved in localStorage
under `emporia.mock.store`. Every mock reads from it, so a refund or a cancellation shows up everywhere
(revenue, units sold, customer spend) and a refund with "Restock items" really puts the units back in
the stock of the variants. The generated data is never modified; `StoreState.reset()` goes back to it.

## Roles and permissions

Four roles: `owner`, `admin`, `staff`, `viewer`. The UI hides what a role may not do and the mock
APIs answer `403` like a server would; your backend must enforce the same rules. The rules are in
`src/app/core/auth/permissions.ts`. In mock mode the topbar menu has "Preview as role" to try them.

| Permission | What it allows | Owner | Admin | Staff | Viewer |
|---|---|:---:|:---:|:---:|:---:|
| `orders.manage` | Mark orders as shipped, cancel them | yes | yes | yes | no |
| `orders.refund` | Refund orders | yes | yes | no | no |
| `products.write` | Create, edit, price and delete products | yes | yes | no | no |
| `inventory.adjust` | Adjust stock levels | yes | yes | yes | no |
| `customers.write` | Create and edit customers | yes | yes | yes | no |
| `discounts.manage` | Create, edit and delete discount codes | yes | yes | no | no |
| `store.manage` | Change store settings (everyone can read them) | yes | no | no | no |
| `team.manage` | Invite, change roles, remove members | yes | yes | no | no |
| `developers.manage` | API keys and webhook endpoints | yes | yes | no | no |

Webhook events: `order.created`, `order.paid`, `order.shipped`, `order.refunded`, `order.cancelled`,
`product.created`, `product.updated`, `inventory.low_stock`, `customer.created`.

## Pages

| Page | Route | What it does |
|---|---|---|
| Overview | `/overview` | Period selector (7D, 30D, 90D, 12M, kept in the URL as `?period=`) and five KPI cards with the change against the previous period of the same length: revenue (net of refunds), orders, average order value, returning customers (share of buyers who had bought before) and refunds. Charts: revenue over time (per day up to 30 days, per week beyond, previous period dashed), sales by channel and revenue by category; each chart has a text summary for screen readers. Lists: top products (link to the product), orders to ship (paid, not fulfilled; link to the order and "View all" to the Unfulfilled tab), low stock (link to Inventory) and the most used discount codes. Every number comes from the shared store state, so refunds, cancellations and edits made in the demo show up here. CSV export of the revenue series. |
| Orders | `/orders` | Every order with status tabs (All, Unfulfilled, Unpaid, Fulfilled, Refunded, Cancelled) and their counts, search, channel and period filters, sorting, paging (all in the URL, so a view can be shared), bulk "Mark as fulfilled" and CSV export of the filtered results. Cards on phones. |
| Order | `/orders/:id` | Items, totals, customer, shipping address and timeline. Fulfill (carrier, tracking, notify), Refund (full or partial, as many times as needed) and Cancel, according to the order status and the role. |

| Products | `/products` | The catalog with status tabs (All, Active, Draft, Archived) and counts, search by name or SKU (variants included), category and stock-level filters (In stock, Low stock, Out of stock; "low" uses the threshold of Settings, Notifications), sorting by name, price, stock or units sold, paging, all in the URL. Color-coded tiles instead of photos. Bulk Set active, Set as draft, Archive and Delete (with confirmation) for roles with `products.write`, CSV export. Cards on phones. |
| Product | `/products/new`, `/products/:id` | Form with name, description, category, status, price, compare-at price, cost (margin and profit shown live) and base SKU, plus an options editor: up to two options (Size, Color…) with values as chips, the combinations are generated with a proposed SKU, an optional price and a stock each, and single combinations can be removed. A side card shows units sold, revenue and the latest orders (linking to `/orders/:id`). Leaving with unsaved changes asks first. Staff and Viewer get a read-only view. |
| Inventory | `/inventory` | One row per variant: available, committed (units in paid orders not shipped yet), incoming reorder and status (In stock, Low, Out of stock; "low" uses the threshold of Settings, Notifications). Tabs with counts (All, Low stock, Out of stock), search by product or SKU, category and product filters, sorting by name, available or committed, paging, all in the URL, CSV export, cards on phones. Roles with `inventory.adjust` (Owner, Admin, Staff) correct the stock in a dialog (Add, Remove or Set to, with a reason and a note, and a "12 → 20" preview), edit it inline on desktop, and add stock to several variants at once. The history of a variant lists corrections, sales, and refunds or cancellations that restocked. Viewers get it read-only. |
| Customers | `/customers`, `/customers/:id` | Every customer with segment tabs and counts (All, New: first order in the last 30 days; Returning: 2+ orders; VIP: the top 5% by total spent; At risk: 2+ orders but none for 180 days; Subscribed: agreed to marketing), search by name or email, country filter, sorting by name, orders, total spent, last order or customer since, paging, all in the URL, CSV export, cards on phones. Orders, total spent (refunds included) and last order come from the orders. The customer page shows the figures (orders, total spent, average order, last order), their orders with links to `/orders/:id`, the default address, internal notes, tags and a marketing switch. Roles with `customers.write` (Owner, Admin, Staff) edit name, email and country, add and delete notes, add and remove tags (also in bulk from the list) and switch marketing; Viewers get it read-only. Customers can't be deleted. |
| Discounts | `/discounts`, `/discounts/new`, `/discounts/:id` | Every discount code with status tabs and counts (All, Active, Scheduled, Expired, Disabled; derived from the dates and a manual disabled flag), search by code, sorting by code, usage or end date, paging, all in the URL, cards on phones. Each row shows the code (monospace, copy button), the value ("15% off", "€10.00 off", "Free shipping"), short conditions, usage ("23 / 100" with a bar), period, status, revenue and discount given, both taken from the orders that used the code (refunds included). Owner and Admin (`discounts.manage`) create and edit codes (code with a Generate button, percentage, fixed amount or free shipping, applies to the whole store, categories or chosen products, minimum amount or quantity, total uses, once per customer, start and end dates, live summary), turn codes on and off and delete them, also in bulk. A code page shows usage, revenue, discount given and the latest orders. Staff and Viewer get it read-only. |
| Store settings | `/settings/store` | A Settings tab with five cards, each with its own Save: store details (name, contact email, currency fixed to EUR, time zone, order number prefix), shipping (zones with countries or rest of world, rates with price and free-over amount, edited in dialogs), taxes (prices include tax, rate per country; past orders keep their totals), payments (Card, PayPal, Bank transfer with instructions, Cash on delivery; no real payment data) and checkout (guest or required accounts, order notes). Every role sees the tab; only the Owner (`store.manage`) can change it. |

The mocks answer `403`, `404`, `409` (duplicate SKU, also among the variants of other products) and `422`
(for inventory: quantity not valid or a negative result; for customers: an email already used by another customer; for discounts: a code that already exists) like a server would. Products and Inventory read the
same stock, so a correction shows up in both.

## Project structure

```
src/app/
  core/        auth, API switch, theme, storage, notifications, store models, mock helpers
    mock/      seeded random generator, fake team, the store data (store-data.ts) and its shared state (store-state.ts)
    store/     store.models.ts
  features/    auth, onboarding, overview, orders, products, inventory, customers, discounts, settings, team, developers, no-access, not-found
  layout/      shell, sidebar, topbar, command palette, auth layout
  shared/      UI components, charts, utilities
```

Each feature is lazy loaded. To add a page, add a route in `app.routes.ts` and an entry in
`layout/navigation.ts` (with an optional `permission`).

## Customization

- **Colors and theme:** design tokens in `src/styles.css`. Orange is the default accent; the presets
  are `data-accent` blocks in the same file and are picked in Settings → Appearance.
- **Brand:** search the project for `Emporia`, replace the `logo` icon in `shared/ui/icon.ts` and
  `public/favicon.svg`, and change the `emporia.` localStorage prefix in `core/storage/local-storage.ts`
  and `index.html`.
- **Links:** `src/app/config/links.ts` (support button, source code, guide and API reference links; an
  empty string hides the link).

## Deployment

`npm run build` writes a static site to `dist/emporia/browser/`. Host it anywhere that serves files and
falls back to `index.html` for unknown paths (the router uses the browser history):

- **Nginx:** `location / { try_files $uri $uri/ /index.html; }`
- **Netlify / Cloudflare Pages:** a `public/_redirects` file with `/* /index.html 200`
- **Vercel:** a `vercel.json` with `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`
- **S3 + CloudFront:** return `/index.html` with status 200 for 403 and 404 errors

Enable gzip or Brotli, give the hashed `.js` and `.css` files a long cache (`immutable`) and serve
`index.html` with `no-cache`.

## License

Emporia is free and open source under the [MIT license](LICENSE): use it, modify it and ship
it in personal, commercial and client projects. Keep the copyright notice in your copy.

Third-party components keep their own licenses: see
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). All names, companies and figures in the demo
data are fictional.

## Support

Emporia is free. If it saves you time, you can support its development on
[Ko-fi](https://ko-fi.com/rrstudioapps) ☕, or leave a star on the repository. Thank you!

Questions or bug reports: [issues](https://github.com/rrstudioapps/emporia/issues) or
[info@rrstudio.app](mailto:info@rrstudio.app).

