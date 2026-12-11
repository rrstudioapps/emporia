import { Observable } from 'rxjs';
import { AccessService } from '../auth/access.service';
import { Permission } from '../auth/permissions';
import { mockError } from './mock-response';

/**
 * Server-side check of the mock APIs: like a real backend they refuse with 403 what the
 * current role may not do, even if the UI forgot to hide the button. Returns null when allowed.
 */
export function mockForbidden(access: AccessService, permission: Permission): Observable<never> | null {
  return access.can(permission) ? null : mockError("Your role doesn't allow this action.", 403);
}
