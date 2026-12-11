import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { DOWNLOAD_URL } from '../../config/links';
import { AccessService } from '../../core/auth/access.service';
import { AuthService } from '../../core/auth/auth.service';
import { UserRole } from '../../core/auth/auth.models';
import { ROLE_OPTIONS } from '../../core/auth/permissions';
import { NotificationsApi } from '../../core/notifications/notifications.api';
import { AppNotification, NotificationKind } from '../../core/notifications/notifications.models';
import { ThemeService } from '../../core/theme/theme.service';
import { ClickOutside } from '../../shared/ui/click-outside';
import { Icon, IconName } from '../../shared/ui/icon';
import { fmt } from '../../shared/utils/format';
import { CommandPalette } from '../command-palette/command-palette';
import { LayoutService } from '../layout.service';

type Menu = 'notifications' | 'user';

const KIND_STYLE: Record<NotificationKind, { icon: IconName; cls: string }> = {
  order: { icon: 'trending-up', cls: 'bg-good-soft text-good' },
  refund: { icon: 'circle-alert', cls: 'bg-bad-soft text-bad' },
  low_stock: { icon: 'circle-alert', cls: 'bg-warn-soft text-warn' },
  customer: { icon: 'user-plus', cls: 'bg-info-soft text-info' },
  report: { icon: 'file-text', cls: 'bg-surface-2 text-muted' },
};

@Component({
  selector: 'app-topbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, ClickOutside, CommandPalette],
  host: { '(document:keydown)': 'onKeydown($event)' },
  template: `
    <header
      class="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur sm:px-6"
    >
      <button
        type="button"
        class="btn-icon lg:hidden"
        (click)="layout.openMobile()"
        aria-label="Open navigation"
      >
        <app-icon name="menu" />
      </button>

      <button
        type="button"
        class="input hidden max-w-sm flex-1 items-center gap-2 text-left text-muted md:flex"
        (click)="searching.set(true)"
        aria-keyshortcuts="Control+K Meta+K"
      >
        <app-icon name="search" [size]="16" />
        <span class="flex-1">Search…</span>
        <kbd class="rounded border border-line px-1.5 py-0.5 text-[11px]">{{ shortcut }}</kbd>
      </button>
      <button type="button" class="btn-icon md:hidden" (click)="searching.set(true)" aria-label="Search">
        <app-icon name="search" />
      </button>

      @if (searching()) {
        @defer {
          <app-command-palette (closed)="searching.set(false)" />
        }
      }

      <div class="ml-auto flex items-center gap-1">
        @if (downloadUrl && downloadUrl !== '#') {
          <a
            [href]="downloadUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-primary mr-1 h-9 px-3"
            aria-label="Get the source code on GitHub (opens in a new tab)"
          >
            <app-icon name="github" [size]="16" />
            <span class="hidden sm:inline">Get the code</span>
          </a>
        }
        <button
          type="button"
          class="btn-icon"
          (click)="theme.toggle()"
          [attr.aria-label]="theme.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
        >
          <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
        </button>

        <div class="relative" (appClickOutside)="close('notifications')">
          <button
            type="button"
            class="btn-icon relative"
            (click)="toggle('notifications')"
            aria-label="Notifications"
            [attr.aria-expanded]="open() === 'notifications'"
          >
            <app-icon name="bell" />
            @if (unreadCount() > 0) {
              <span class="absolute top-2 right-2 size-2 rounded-full bg-bad ring-2 ring-surface"></span>
            }
          </button>
          @if (open() === 'notifications') {
            <div
              class="card fixed inset-x-4 top-16 mt-2 overflow-hidden shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:w-80"
              role="menu"
            >
              <div class="flex items-center justify-between border-b border-line px-4 py-3">
                <span class="text-sm font-semibold">Notifications</span>
                @if (unreadCount() > 0) {
                  <button type="button" class="text-xs font-medium text-accent" (click)="markAllRead()">
                    Mark all as read
                  </button>
                }
              </div>
              <ul class="max-h-80 overflow-y-auto">
                @for (n of notifications(); track n.id) {
                  <li class="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      class="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2"
                      role="menuitem"
                      (click)="openNotification(n)"
                    >
                      <span class="grid size-8 shrink-0 place-items-center rounded-full" [class]="kindStyle[n.kind].cls">
                        <app-icon [name]="kindStyle[n.kind].icon" [size]="16" />
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block text-sm" [class.font-medium]="!n.read">{{ n.title }}</span>
                        <span class="mt-0.5 block text-xs text-muted">{{ relative(n.createdAt) }}</span>
                      </span>
                      @if (!n.read) {
                        <span class="mt-1.5 size-2 shrink-0 rounded-full bg-accent">
                          <span class="sr-only">Unread</span>
                        </span>
                      }
                    </button>
                  </li>
                } @empty {
                  <li class="px-4 py-8 text-center text-sm text-muted">
                    {{ feed.isLoading() ? 'Loading…' : "You're all caught up." }}
                  </li>
                }
              </ul>
            </div>
          }
        </div>

        <div class="relative ml-1" (appClickOutside)="close('user')">
          <button
            type="button"
            class="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-surface-2"
            (click)="toggle('user')"
            aria-label="Account menu"
            [attr.aria-expanded]="open() === 'user'"
          >
            @if (auth.user()?.avatarUrl; as avatar) {
              <img class="size-8 rounded-full object-cover" [src]="avatar" alt="" />
            } @else {
              <span
                class="grid size-8 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
              >
                {{ auth.initials() }}
              </span>
            }
            <span class="hidden text-left sm:block">
              <span class="block text-sm leading-tight font-medium">{{ auth.user()?.name }}</span>
              <span class="block text-xs leading-tight text-muted">{{ auth.user()?.email }}</span>
            </span>
            <app-icon name="chevron-down" [size]="16" class="hidden text-muted sm:inline-flex" />
          </button>
          @if (open() === 'user') {
            <div class="card absolute right-0 mt-2 w-60 overflow-hidden p-1 shadow-lg" role="menu">
              <a routerLink="/settings" class="btn-ghost w-full justify-start" role="menuitem" (click)="close('user')">
                <app-icon name="user" [size]="16" /> Profile
              </a>
              <a routerLink="/settings/team" class="btn-ghost w-full justify-start" role="menuitem" (click)="close('user')">
                <app-icon name="users" [size]="16" /> Team
              </a>
              @if (access.canPreview) {
                <div class="my-1 border-t border-line"></div>
                <div role="group" aria-labelledby="preview-role-label">
                  <p id="preview-role-label" class="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
                    Preview as role
                  </p>
                  @for (r of roles; track r.value) {
                    <button
                      type="button"
                      class="btn-ghost w-full justify-start"
                      role="menuitemradio"
                      [attr.aria-checked]="access.role() === r.value"
                      [attr.title]="r.description"
                      (click)="previewAs(r.value)"
                    >
                      <app-icon name="check" [size]="16" [class.invisible]="access.role() !== r.value" />
                      {{ r.label }}
                      @if (access.actualRole() === r.value) {
                        <span class="ml-auto text-xs text-muted">You</span>
                      }
                    </button>
                  }
                </div>
              }
              <div class="my-1 border-t border-line"></div>
              <button
                type="button"
                class="btn-ghost w-full justify-start text-bad hover:text-bad"
                role="menuitem"
                (click)="signOut()"
              >
                <app-icon name="log-out" [size]="16" /> Sign out
              </button>
            </div>
          }
        </div>
      </div>
    </header>
  `,
})
export class Topbar {
  protected readonly layout = inject(LayoutService);
  protected readonly theme = inject(ThemeService);
  protected readonly downloadUrl = DOWNLOAD_URL;

  protected readonly auth = inject(AuthService);
  protected readonly access = inject(AccessService);
  protected readonly roles = ROLE_OPTIONS;
  private readonly router = inject(Router);

  private readonly notificationsApi = inject(NotificationsApi);

  protected readonly open = signal<Menu | null>(null);
  protected readonly searching = signal(false);
  protected readonly shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';
  protected readonly kindStyle = KIND_STYLE;
  protected readonly relative = fmt.relative;

  protected readonly feed = rxResource({ stream: () => this.notificationsApi.list() });
  /** Local copy, marked read optimistically. */
  protected readonly notifications = linkedSignal<AppNotification[]>(() =>
    this.feed.hasValue() ? this.feed.value() : [],
  );
  protected readonly unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.open.set(null);
    } else if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      this.open.set(null);
      this.searching.update((open) => !open);
    }
  }

  protected toggle(menu: Menu): void {
    this.open.update((current) => (current === menu ? null : menu));
  }

  protected close(menu: Menu): void {
    if (this.open() === menu) this.open.set(null);
  }

  protected previewAs(role: UserRole): void {
    this.open.set(null);
    this.access.previewAs(role === this.access.actualRole() ? null : role);
  }

  protected signOut(): void {
    this.open.set(null);
    this.auth.logout().subscribe({ complete: () => this.router.navigateByUrl('/login') });
  }

  protected markAllRead(): void {
    this.markRead(this.notifications().filter((n) => !n.read).map((n) => n.id));
  }

  protected openNotification(n: AppNotification): void {
    this.open.set(null);
    if (!n.read) this.markRead([n.id]);
    if (n.link) this.router.navigateByUrl(n.link);
  }

  private markRead(ids: string[]): void {
    if (!ids.length) return;
    this.notifications.update((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)));
    this.notificationsApi.markRead(ids).subscribe();
  }
}
