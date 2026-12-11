import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { API_DOCS_URL, BRAND_NAME, GUIDE_URL, KOFI_URL } from '../../config/links';
import { Icon } from '../../shared/ui/icon';
import { LayoutService } from '../layout.service';
import { AccessService } from '../../core/auth/access.service';
import { allowedNavigation } from '../navigation';

/**
 * Desktop: sticky sidebar, collapsible to an icon rail (state persisted).
 * Mobile: off-canvas drawer with backdrop.
 * The collapsed state is exposed as `data-collapsed` so children can style
 * themselves with `lg:group-data-collapsed/sidebar:*` variants.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Icon],
  template: `
    @if (layout.mobileOpen()) {
      <div
        class="fixed inset-0 z-40 bg-black/50 lg:hidden"
        (click)="layout.closeMobile()"
        aria-hidden="true"
      ></div>
    }

    <aside
      class="group/sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-surface transition-[width,translate] duration-200 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 lg:data-collapsed:w-[72px]"
      [class.-translate-x-full]="!layout.mobileOpen()"
      [attr.data-collapsed]="layout.collapsed() || null"
    >
      <div
        class="flex h-16 shrink-0 items-center gap-2.5 px-5 lg:group-data-collapsed/sidebar:justify-center lg:group-data-collapsed/sidebar:px-0"
      >
        <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-ink">
          <app-icon name="logo" [size]="18" />
        </span>
        <span class="text-base font-semibold tracking-tight lg:group-data-collapsed/sidebar:hidden">
          Emporia
        </span>
        <button
          type="button"
          class="btn-icon ml-auto lg:hidden"
          (click)="layout.closeMobile()"
          aria-label="Close navigation"
        >
          <app-icon name="x" />
        </button>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 py-2" aria-label="Main navigation">
        @for (section of sections(); track $index) {
          @if (section.title) {
            <p
              class="mt-5 mb-2 px-3 text-[11px] font-semibold tracking-wider text-muted uppercase lg:group-data-collapsed/sidebar:sr-only"
            >
              {{ section.title }}
            </p>
          }
          <ul class="space-y-0.5">
            @for (item of section.items; track item.path) {
              <li>
                <a
                  [routerLink]="item.path"
                  routerLinkActive="bg-accent-soft !text-accent"
                  ariaCurrentWhenActive="page"
                  class="flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink lg:group-data-collapsed/sidebar:justify-center"
                  [attr.title]="layout.collapsed() ? item.label : null"
                  (click)="layout.closeMobile()"
                >
                  <app-icon [name]="item.icon" />
                  <span class="lg:group-data-collapsed/sidebar:sr-only">{{ item.label }}</span>
                  @if (item.badge) {
                    <span
                      class="badge ml-auto bg-accent-soft text-accent lg:group-data-collapsed/sidebar:hidden"
                    >
                      {{ item.badge }}
                    </span>
                  }
                </a>
              </li>
            }
          </ul>
        }
      </nav>

      @if (guideUrl || apiDocsUrl || kofiUrl) {
        <div class="space-y-1 border-t border-line p-3">
          @if (guideUrl) {
            <a
              [href]="guideUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-ghost w-full justify-start lg:group-data-collapsed/sidebar:justify-center lg:group-data-collapsed/sidebar:px-0"
              [attr.title]="layout.collapsed() ? 'Getting started' : null"
              aria-label="Getting started guide (opens in a new tab)"
            >
              <app-icon name="zap" />
              <span class="lg:group-data-collapsed/sidebar:hidden">Getting started</span>
            </a>
          }
          @if (apiDocsUrl) {
            <a
              [href]="apiDocsUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-ghost w-full justify-start lg:group-data-collapsed/sidebar:justify-center lg:group-data-collapsed/sidebar:px-0"
              [attr.title]="layout.collapsed() ? 'API reference' : null"
              aria-label="API reference (opens in a new tab)"
            >
              <app-icon name="file-text" />
              <span class="lg:group-data-collapsed/sidebar:hidden">API reference</span>
            </a>
          }
          @if (kofiUrl) {
            <a
              [href]="kofiUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn w-full bg-accent-soft text-accent hover:bg-accent hover:text-accent-ink lg:group-data-collapsed/sidebar:px-0"
              [attr.title]="layout.collapsed() ? 'Support ' + brand : null"
              [attr.aria-label]="'Support ' + brand + ' on Ko-fi (opens in a new tab)'"
            >
              <span aria-hidden="true">☕</span>
              <span class="lg:group-data-collapsed/sidebar:hidden">Support {{ brand }}</span>
            </a>
          }
        </div>
      }

      <div class="hidden border-t border-line p-3 lg:block">
        <button
          type="button"
          class="btn-ghost w-full justify-start lg:group-data-collapsed/sidebar:justify-center"
          (click)="layout.toggleCollapsed()"
          [attr.aria-label]="layout.collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
          [attr.aria-expanded]="!layout.collapsed()"
        >
          <app-icon [name]="layout.collapsed() ? 'chevrons-right' : 'chevrons-left'" />
          <span class="lg:group-data-collapsed/sidebar:hidden">Collapse</span>
        </button>
      </div>
    </aside>
  `,
})
export class Sidebar {
  protected readonly layout = inject(LayoutService);
  private readonly access = inject(AccessService);
  protected readonly sections = computed(() => allowedNavigation((p) => this.access.can(p)));
  protected readonly kofiUrl = KOFI_URL;
  protected readonly apiDocsUrl = API_DOCS_URL;
  protected readonly guideUrl = GUIDE_URL;
  protected readonly brand = BRAND_NAME;
}
