import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RedirectCommand,
  Router,
  RouterStateSnapshot,
  provideRouter,
} from '@angular/router';
import { AccessService } from './access.service';
import { permissionGuard } from './permission.guard';
import { Permission } from './permissions';

describe('permissionGuard', () => {
  const allowed = new Set<Permission>();

  const run = () =>
    TestBed.runInInjectionContext(() =>
      permissionGuard('orders.manage')({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  beforeEach(() => {
    allowed.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AccessService, useValue: { can: (p: Permission) => allowed.has(p) } },
      ],
    });
  });

  it('lets the user in when the role has the permission', () => {
    allowed.add('orders.manage');
    expect(run()).toBe(true);
  });

  it('redirects to /no-access without changing the address bar otherwise', () => {
    const result = run();
    expect(result).toBeInstanceOf(RedirectCommand);
    const command = result as RedirectCommand;
    expect(
      TestBed.inject(Router).serializeUrl(command.redirectTo as ReturnType<Router['parseUrl']>),
    ).toBe('/no-access');
    expect(command.navigationBehaviorOptions).toMatchObject({ skipLocationChange: true });
  });
});
