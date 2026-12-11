import { UserRole } from './auth.models';
import { ASSIGNABLE_ROLES, Permission, ROLE_OPTIONS, roleCan, roleLabel } from './permissions';

const ALL: Permission[] = [
  'orders.manage',
  'orders.refund',
  'products.write',
  'inventory.adjust',
  'customers.write',
  'discounts.manage',
  'store.manage',
  'team.manage',
  'developers.manage',
];

/** Expected matrix, written out on purpose so a change to ROLE_PERMISSIONS must be a conscious one. */
const EXPECTED: Record<UserRole, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== 'store.manage'),
  staff: ['orders.manage', 'inventory.adjust', 'customers.write'],
  viewer: [],
};

describe('permissions', () => {
  for (const role of Object.keys(EXPECTED) as UserRole[]) {
    describe(role, () => {
      it.each(ALL)('%s', (permission) => {
        expect(roleCan(role, permission)).toBe(EXPECTED[role].includes(permission));
      });
    });
  }

  it('grants nothing without a role', () => {
    for (const p of ALL) {
      expect(roleCan(null, p)).toBe(false);
      expect(roleCan(undefined, p)).toBe(false);
    }
  });

  it('labels every role and keeps the owner out of the assignable ones', () => {
    expect(ROLE_OPTIONS.map((r) => r.value)).toEqual(['owner', 'admin', 'staff', 'viewer']);
    expect(ASSIGNABLE_ROLES.map((r) => r.value)).toEqual(['admin', 'staff', 'viewer']);
    expect(roleLabel('admin')).toBe('Admin');
  });
});
