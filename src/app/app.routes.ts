import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';

const GUEST_PATHS = ['login', 'register', 'forgot-password', 'reset-password'];

/**
 * Every feature is lazy loaded: its code is only downloaded when the user
 * navigates to it. The shell itself is lazy too, so the auth pages stay light.
 */
export const routes: Routes = [
  {
    path: '',
    canMatch: [guestGuard],
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    // Post-signup wizard: full screen, outside the shell.
    path: 'onboarding',
    canMatch: [authGuard],
    title: 'Get started · Emporia',
    loadChildren: () => import('./features/onboarding/onboarding.routes'),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        title: 'Overview · Emporia',
        loadChildren: () => import('./features/overview/overview.routes'),
      },
      {
        path: 'orders',
        title: 'Orders · Emporia',
        loadChildren: () => import('./features/orders/orders.routes'),
      },
      {
        path: 'products',
        title: 'Products · Emporia',
        loadChildren: () => import('./features/products/products.routes'),
      },
      {
        path: 'inventory',
        title: 'Inventory · Emporia',
        loadChildren: () => import('./features/inventory/inventory.routes'),
      },
      {
        path: 'customers',
        title: 'Customers · Emporia',
        loadChildren: () => import('./features/customers/customers.routes'),
      },
      {
        path: 'discounts',
        title: 'Discounts · Emporia',
        loadChildren: () => import('./features/discounts/discounts.routes'),
      },
      {
        path: 'settings',
        title: 'Settings · Emporia',
        loadChildren: () => import('./features/settings/settings.routes'),
      },
      {
        // Rendered in place of a route the current role may not open (see permissionGuard).
        path: 'no-access',
        title: 'No access · Emporia',
        loadComponent: () => import('./features/no-access/no-access.page').then((m) => m.NoAccessPage),
      },
      // Signed-in users opening an auth page land on the dashboard instead of the 404.
      ...GUEST_PATHS.map((path) => ({ path, redirectTo: 'overview' })),
      {
        path: '**',
        title: 'Page not found · Emporia',
        loadComponent: () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
