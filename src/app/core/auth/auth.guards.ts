import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { DEMO_AUTO_SIGN_IN } from '../../config/demo';
import { DEMO_CREDENTIALS } from './auth.api.mock';
import { AuthService } from './auth.service';

/**
 * Lets authenticated users through, otherwise redirects to /login?returnUrl=…
 * In the public demo build (DEMO_AUTO_SIGN_IN) it signs the visitor in with the demo account instead.
 */
export const authGuard: CanMatchFn = (_route, segments) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) return true;

  const returnUrl = '/' + segments.map((s) => s.path).join('/');
  const toLogin = inject(Router).createUrlTree(['/login'], {
    queryParams: returnUrl !== '/' ? { returnUrl } : {},
  });
  if (!inject(DEMO_AUTO_SIGN_IN)) return toLogin;

  return auth.login({ ...DEMO_CREDENTIALS, remember: true }).pipe(
    map(() => true),
    catchError(() => of(toLogin)),
  );
};

/**
 * Matches the login/register routes only for anonymous users. Returning `false`
 * (not a redirect) lets the router fall through to the app routes, which
 * redirect signed-in users back to the dashboard (see GUEST_PATHS).
 */
export const guestGuard: CanMatchFn = () => !inject(AuthService).isAuthenticated();
