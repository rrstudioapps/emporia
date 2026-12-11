import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { AccessService } from './access.service';
import { Permission } from './permissions';

/**
 * Blocks a route the current role may not open. The "no access" page is shown in place,
 * keeping the requested URL in the address bar (like a 404). Pair it with
 * `runGuardsAndResolvers: 'always'` so a role change re-checks the open page.
 */
export function permissionGuard(permission: Permission): CanActivateFn {
  return () => {
    if (inject(AccessService).can(permission)) return true;
    const router = inject(Router);
    return new RedirectCommand(router.parseUrl('/no-access'), { skipLocationChange: true });
  };
}
