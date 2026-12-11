import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AccessService } from '../../core/auth/access.service';
import { allowedNavigation } from '../../layout/navigation';
import { Icon } from '../../shared/ui/icon';

/** Catch-all page for unknown URLs inside the app shell. */
@Component({
  selector: 'app-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  host: { class: 'flex min-h-[calc(100dvh-12rem)] items-center justify-center' },
  template: `
    <div class="w-full max-w-lg text-center">
      <p class="text-sm font-semibold tracking-wider text-accent uppercase">Error 404</p>
      <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">We didn't see this one coming</h1>
      <p class="mt-3 text-sm text-muted">
        We couldn't find <code class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-ink-2">{{ path }}</code>.
        It may have been moved, or the link might be mistyped.
      </p>

      <div class="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
        <a routerLink="/overview" class="btn-primary h-10">Back to overview</a>
        <button type="button" class="btn-secondary h-10" (click)="location.back()">
          <app-icon name="chevron-left" [size]="16" />
          Go back
        </button>
      </div>

      <div class="card mt-10 text-left">
        <p class="border-b border-line px-5 py-3 text-xs font-medium tracking-wide text-muted uppercase">
          Popular destinations
        </p>
        <ul class="divide-y divide-line">
          @for (item of links; track item.path) {
            <li>
              <a
                [routerLink]="item.path"
                class="flex items-center gap-3 px-5 py-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <span class="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent">
                  <app-icon [name]="item.icon" [size]="16" />
                </span>
                {{ item.label }}
                <app-icon name="chevron-right" [size]="16" class="ml-auto text-muted" />
              </a>
            </li>
          }
        </ul>
      </div>
    </div>
  `,
})
export class NotFoundPage {
  protected readonly location = inject(Location);
  /** The shell route has an empty path, so the wildcard segments are the full URL. */
  protected readonly path = '/' + inject(ActivatedRoute).snapshot.url.map((s) => s.path).join('/');
  private readonly access = inject(AccessService);
  protected readonly links = allowedNavigation((p) => this.access.can(p)).flatMap((section) => section.items);
}
