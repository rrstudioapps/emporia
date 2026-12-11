import { inject } from '@angular/core';
import { NavigationError, RedirectCommand, Router } from '@angular/router';
import { storage } from '../core/storage/local-storage';
import { ToastService } from '../shared/ui/toast.service';

/** Messages browsers use when a lazy chunk can't be downloaded (offline, or removed by a new deploy). */
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i;
const RELOAD_KEY = 'chunkReload';
const RELOAD_WINDOW_MS = 10_000;

/**
 * Router hook for failed navigations (`withNavigationErrorHandler`).
 * Online, a missing chunk usually means a new version was deployed: reload the target URL
 * once so the browser fetches it. Otherwise (offline, or the reload didn't help) tell the
 * user and stay where they are; if nothing was shown yet, fall back to the home page.
 */
export function handleNavigationError(event: NavigationError): RedirectCommand | void {
  const router = inject(Router);
  const message = event.error instanceof Error ? event.error.message : String(event.error);

  if (CHUNK_ERROR.test(message) && navigator.onLine) {
    const last = storage.get<{ url: string; at: number } | null>(RELOAD_KEY, null);
    const reloadedJustNow = last?.url === event.url && Date.now() - last.at < RELOAD_WINDOW_MS;
    if (!reloadedJustNow) {
      storage.set(RELOAD_KEY, { url: event.url, at: Date.now() });
      location.assign(event.url);
      return;
    }
  }

  inject(ToastService).error("Couldn't open this page. Check your connection and try again.");
  // First navigation of the app (e.g. right after a reload): don't leave an empty screen.
  if (!router.navigated && event.url !== '/') return new RedirectCommand(router.parseUrl('/'));
}
