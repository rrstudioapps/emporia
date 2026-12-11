import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Icon, IconName } from '../../shared/ui/icon';
import { PageHeader } from '../../shared/ui/page-header';

@Component({
  selector: 'app-settings-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, PageHeader],
  template: `
    <app-page-header
      title="Settings"
      description="Manage your account, store, team, notifications and security."
    />
    <div class="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav class="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Settings sections">
        @for (tab of tabs; track tab.path) {
          <a
            #link
            [routerLink]="tab.path"
            routerLinkActive="bg-accent-soft !text-accent"
            ariaCurrentWhenActive="page"
            (isActiveChange)="$event && reveal(link)"
            class="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:text-ink"
          >
            <app-icon [name]="tab.icon" [size]="16" />
            {{ tab.label }}
          </a>
        }
      </nav>
      <div class="min-w-0"><router-outlet /></div>
    </div>
  `,
})
export class SettingsLayout {
  /** On phones the tabs scroll sideways: keep the active one in view (e.g. Team, the last one). */
  protected reveal(link: HTMLElement): void {
    requestAnimationFrame(() => link.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }

  protected readonly tabs: { path: string; label: string; icon: IconName }[] = [
    { path: 'profile', label: 'Profile', icon: 'user' },
    { path: 'notifications', label: 'Notifications', icon: 'bell' },
    { path: 'appearance', label: 'Appearance', icon: 'palette' },
    { path: 'security', label: 'Security', icon: 'shield' },
    { path: 'store', label: 'Store', icon: 'store' },
    { path: 'team', label: 'Team', icon: 'users' },
    { path: 'developers', label: 'API & webhooks', icon: 'plug' },
  ];
}
