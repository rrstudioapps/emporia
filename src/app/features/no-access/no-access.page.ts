import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccessService } from '../../core/auth/access.service';
import { roleLabel } from '../../core/auth/permissions';
import { Icon } from '../../shared/ui/icon';

/** Shown in place of a page the current role may not open (see permissionGuard). */
@Component({
  selector: 'app-no-access-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  host: { class: 'flex min-h-[calc(100dvh-12rem)] items-center justify-center' },
  template: `
    <div class="w-full max-w-lg text-center">
      <span class="mx-auto grid size-12 place-items-center rounded-xl bg-warn-soft text-warn">
        <app-icon name="lock" />
      </span>
      <p class="mt-5 text-sm font-semibold tracking-wider text-accent uppercase">Error 403</p>
      <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">You don't have access to this page</h1>
      <p class="mt-3 text-sm text-muted">
        @if (role(); as role) {
          Your role (<b class="font-medium text-ink-2">{{ role }}</b>) doesn't include
        } @else {
          Your account doesn't include
        }
        <code class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink-2">{{ path }}</code>.
        Ask an Owner or Admin of your workspace if you need it.
      </p>
      @if (access.previewRole()) {
        <p class="mt-2 text-sm text-muted">You are previewing a role: switch back from the banner at the top.</p>
      }

      <div class="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
        <a routerLink="/overview" class="btn-primary h-10">Back to overview</a>
        <button type="button" class="btn-secondary h-10" (click)="location.back()">
          <app-icon name="chevron-left" [size]="16" />
          Go back
        </button>
      </div>
    </div>
  `,
})
export class NoAccessPage {
  protected readonly location = inject(Location);
  protected readonly access = inject(AccessService);
  protected readonly role = computed(() => {
    const role = this.access.role();
    return role ? roleLabel(role) : null;
  });
  /** The guard keeps the requested URL in the address bar, so that is the page that was denied. */
  protected readonly path = this.location.path().split(/[?#]/)[0] || '/';
}
