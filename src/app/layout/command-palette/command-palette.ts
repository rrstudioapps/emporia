import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  Command,
  CommandItemTemplate,
  CommandPaletteComponent,
  injectCommandProvider,
  injectCommands,
} from '@rrstudioapps/ngx-command-palette';
import { map } from 'rxjs';
import { apiProvider } from '../../core/api/provide-api';
import { AccessService } from '../../core/auth/access.service';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { CustomersApi } from '../../features/customers/data-access/customers.api';
import { HttpCustomersApi } from '../../features/customers/data-access/customers.api.http';
import { MockCustomersApi } from '../../features/customers/data-access/customers.api.mock';
import { Icon, IconName } from '../../shared/ui/icon';
import { allowedNavigation } from '../navigation';

const SETTINGS_PAGES: { label: string; path: string; icon: IconName }[] = [
  { label: 'Profile settings', path: '/settings/profile', icon: 'user' },
  { label: 'Notification settings', path: '/settings/notifications', icon: 'bell' },
  { label: 'Appearance settings', path: '/settings/appearance', icon: 'moon' },
  { label: 'Security settings', path: '/settings/security', icon: 'lock' },
  { label: 'Store settings', path: '/settings/store', icon: 'store' },
  { label: 'Team settings', path: '/settings/team', icon: 'users' },
  { label: 'API keys & webhooks', path: '/settings/developers', icon: 'plug' },
];

/**
 * Global search (Ctrl/⌘ K) built on @rrstudioapps/ngx-command-palette: pages allowed for the current role,
 * settings, actions and a customer search (by name or email) on the customers API. The topbar loads it lazily
 * (with the customers API it searches) and opens it through `CommandPaletteService`; the shortcut is handled by
 * the library (`provideCommandPalette` in app.config.ts). Colors come from the app tokens (`--app-*`, see styles.css).
 */
@Component({
  selector: 'app-command-palette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommandPaletteComponent, CommandItemTemplate, Icon],
  providers: [apiProvider(CustomersApi, { mock: MockCustomersApi, http: HttpCustomersApi })],
  template: `
    <rr-command-palette [theme]="theme.isDark() ? 'dark' : 'light'">
      <ng-template rrCommandItem let-command let-segments="segments">
        <span class="rr-cp-icon" aria-hidden="true"
          ><app-icon [name]="iconOf(command)" [size]="16"
        /></span>
        <span class="rr-cp-text">
          <!-- prettier-ignore -->
          <span class="rr-cp-label">@for (s of segments; track $index) {@if (s.match) {<mark class="rr-cp-match">{{ s.text }}</mark>} @else {{{ s.text }}}}</span>
          @if (command.description) {
            <span class="rr-cp-description">{{ command.description }}</span>
          }
        </span>
      </ng-template>
    </rr-command-palette>
  `,
})
export class CommandPalette {
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessService);
  private readonly customersApi = inject(CustomersApi);

  constructor() {
    injectCommands(
      computed<Command[]>(() => [
        ...allowedNavigation((p) => this.access.can(p))
          .flatMap((section) => section.items)
          .map((item) => this.goTo(item.label, item.path, item.icon)),
        ...SETTINGS_PAGES.map((p) => this.goTo(p.label, p.path, p.icon)),
        {
          id: 'new-discount',
          group: 'Actions',
          label: 'New discount',
          keywords: ['coupon', 'code', 'promotion'],
          icon: 'percent',
          route: '/discounts/new',
          hidden: !this.access.can('discounts.manage'),
        },
        {
          id: 'new-product',
          group: 'Actions',
          label: 'New product',
          keywords: ['add', 'create', 'catalog'],
          icon: 'plus',
          route: '/products/new',
          hidden: !this.access.can('products.write'),
        },
        {
          id: 'theme',
          group: 'Actions',
          label: this.theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode',
          keywords: ['theme', 'dark', 'light'],
          icon: this.theme.isDark() ? 'sun' : 'moon',
          run: () => this.theme.toggle(),
        },
        {
          id: 'sign-out',
          group: 'Actions',
          label: 'Sign out',
          keywords: ['log out', 'logout'],
          icon: 'log-out',
          run: () =>
            this.auth.logout().subscribe({ complete: () => this.router.navigateByUrl('/login') }),
        },
      ]),
    );

    /** Customers matching what is typed (from 2 letters up): the top 5 by spend. */
    injectCommandProvider({
      id: 'customers',
      group: 'Customers',
      minQueryLength: 2,
      search: (search) =>
        this.customersApi
          .list({
            tab: 'all',
            search,
            country: 'all',
            sort: { field: 'spent', direction: 'desc' },
            page: 1,
            pageSize: 5,
          })
          .pipe(
            map((page) =>
              page.items.map((c): Command => ({
                id: `customer-${c.id}`,
                label: c.name,
                description: c.email,
                keywords: [c.email],
                icon: 'user',
                route: ['/customers', c.id],
              })),
            ),
          ),
    });
  }

  /** Commands store the app icon name in `icon`; the row template draws it with <app-icon>. */
  protected iconOf(command: Command): IconName {
    return (typeof command.icon === 'string' ? command.icon : 'search') as IconName;
  }

  private goTo(label: string, path: string, icon: IconName): Command {
    return { id: `page:${path}`, group: 'Pages', label, keywords: [path], icon, route: path };
  }
}
