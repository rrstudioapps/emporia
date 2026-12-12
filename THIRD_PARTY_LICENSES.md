# Third-party licenses

Emporia is distributed under the rrstudio license in [LICENSE](LICENSE). It builds on the
open source projects below, which are **not** covered by that license: each one keeps its own
license. Versions are those pinned in `package-lock.json` for release 1.0.0.

npm packages are not included in the download: `npm install` fetches them, and each one ships
its full license text in `node_modules/<package>/`.

## Runtime dependencies

Bundled into the built application.

| Package | Version | License |
|---|---|---|
| [@angular/common](https://angular.dev) | 22.2.5 | MIT |
| [@angular/compiler](https://angular.dev) | 22.2.5 | MIT |
| [@angular/core](https://angular.dev) | 22.2.5 | MIT |
| [@angular/forms](https://angular.dev) | 22.2.5 | MIT |
| [@angular/platform-browser](https://angular.dev) | 22.2.5 | MIT |
| [@angular/router](https://angular.dev) | 22.2.5 | MIT |
| [@fontsource-variable/inter](https://fontsource.org/fonts/inter) | 5.3.0 | OFL-1.1 |
| [@rrstudioapps/ngx-command-palette](https://github.com/rrstudioapps/ngx-command-palette) | 1.5.1 | MIT |
| [echarts](https://echarts.apache.org) | 6.1.0 | Apache-2.0 |
| [ngx-echarts](https://github.com/xieziyu/ngx-echarts) | 22.0.0 | MIT |
| [rxjs](https://rxjs.dev) | 7.8.2 | Apache-2.0 |
| [tslib](https://github.com/microsoft/tslib) | 2.9.1 | 0BSD |

### Bundled transitive dependencies

| Package | Version | License |
|---|---|---|
| [@standard-schema/spec](https://standardschema.dev) | 1.1.0 | MIT |
| [tslib](https://github.com/microsoft/tslib) | 2.3.0 | 0BSD |
| [zod](https://zod.dev) | 4.6.6 | MIT |
| [zrender](https://github.com/ecomfe/zrender) | 6.1.0 | BSD-3-Clause |

## Development dependencies

Used only to build, test and format the project. They are not part of the built application.

| Package | Version | License |
|---|---|---|
| [@angular/build](https://angular.dev) | 22.2.5 | MIT |
| [@angular/cli](https://angular.dev) | 22.2.5 | MIT |
| [@angular/compiler-cli](https://angular.dev) | 22.2.5 | MIT |
| [@playwright/test](https://playwright.dev) | 1.65.0 | Apache-2.0 |
| [@tailwindcss/postcss](https://tailwindcss.com) | 4.3.5 | MIT |
| [jsdom](https://github.com/jsdom/jsdom) | 31.0.0 | MIT |
| [postcss](https://postcss.org) | 8.5.32 | MIT |
| [prettier](https://prettier.io) | 3.9.10 | MIT |
| [tailwindcss](https://tailwindcss.com) | 4.3.5 | MIT |
| [typescript](https://www.typescriptlang.org) | 6.0.3 | Apache-2.0 |
| [vitest](https://vitest.dev) | 5.1.0 | MIT |

### Full dependency tree

`npm install` installs 441 packages in total (direct and transitive). Their licenses:

| License | Packages |
|---|---|
| MIT | 373 |
| ISC | 17 |
| Apache-2.0 | 16 |
| MPL-2.0 | 12 |
| BSD-2-Clause | 9 |
| BSD-3-Clause | 6 |
| 0BSD | 4 |
| (Apache-2.0 AND BSD-3-Clause) | 1 |
| OFL-1.1 | 1 |
| CC-BY-4.0 | 1 |
| BlueOak-1.0.0 | 1 |

All of them allow commercial use and redistribution. Notes:

- **MPL-2.0** — `lightningcss` and its platform binaries, used by Tailwind CSS at build time
  only. MPL-2.0 is a file-level copyleft: it applies only if you modify and redistribute
  lightningcss itself, not to your code or to the built application.
- **CC-BY-4.0** — `caniuse-lite` (browser support data used by the build tools).

## Font

| Asset | Version | License |
|---|---|---|
| [Inter](https://rsms.me/inter/) by Rasmus Andersson, via [@fontsource-variable/inter](https://fontsource.org/fonts/inter) | 5.3.0 | SIL Open Font License 1.1 |

## Icons

The SVG paths in `src/app/shared/ui/icon.ts` come from [Lucide](https://lucide.dev) (ISC),
including the Emporia logo, which is Lucide's `shopping-bag` icon.

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).
All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any purpose with or
without fee is hereby granted, provided that the above copyright notice and this permission
notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS
SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE
AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT,
NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

Feather icons (MIT), Copyright (c) 2013-2017 Cole Bemis.

## Images

`public/favicon.svg`, `public/favicon.ico` and `public/apple-touch-icon.png` are original
work covered by [LICENSE](LICENSE). The project contains no stock photos or other third-party
images.

## Demo data

All names, companies, emails and figures in the demo data are fictional and generated in code.
