import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withViewTransitions,
} from '@angular/router';
import { provideCommandPalette } from '@rrstudioapps/ngx-command-palette';
import { routes } from './app.routes';
import { provideApi } from './core/api/provide-api';
import { authInterceptor } from './core/auth/auth.interceptor';
import { handleNavigationError } from './layout/navigation-error';
import { provideCharts } from './shared/charts/provide-charts';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    // Switch to { mode: 'http', baseUrl: 'https://api.your-store.com' } to use a real backend.
    provideApi({ mode: 'mock' }),
    provideCharts(),
    // Global search (Ctrl/⌘ K): commands and customer search are registered in layout/command-palette.
    provideCommandPalette({
      shortcut: 'mod+k',
      sectionOrder: ['Customers', 'Pages', 'Actions'],
      closeOnBack: true,
    }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      withNavigationErrorHandler(handleNavigationError),
    ),
  ],
};
