import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Sidebar } from '../sidebar/sidebar';
import { Topbar } from '../topbar/topbar';
import { MockBanner } from './mock-banner';
import { RolePreviewBanner } from './role-preview-banner';

/** First path segment, e.g. "/settings/security?x=1" → "settings". */
const section = (url: string) => url.split(/[/?#]/)[1] ?? '';

/**
 * Authenticated application frame: sidebar + topbar + routed page.
 * Keyboard users can skip straight to the content, and focus moves to the content
 * when they open another section (tabs inside a page keep their focus).
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Sidebar, Topbar, RolePreviewBanner, MockBanner],
  host: { class: 'flex min-h-dvh' },
  template: `
    <a
      href="#main-content"
      class="btn-primary fixed top-3 left-3 z-[60] -translate-y-24 shadow-lg transition-transform focus:translate-y-0"
      (click)="focusMain($event)"
    >
      Skip to content
    </a>
    <app-sidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <app-role-preview-banner />
      <app-mock-banner />
      <app-topbar />
      <main
        #main
        id="main-content"
        tabindex="-1"
        class="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 outline-none sm:px-6 lg:py-8"
      >
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    const router = inject(Router);
    let current = section(router.url);
    router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        const next = section(e.urlAfterRedirects);
        if (next !== current) this.main().nativeElement.focus({ preventScroll: true });
        current = next;
      });
  }

  protected focusMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
