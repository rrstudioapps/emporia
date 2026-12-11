import { UserRole } from './auth.models';

/**
 * Everything the UI may hide or block depending on the signed-in user's role.
 * The frontend only adapts the interface: a real backend must enforce the same rules
 * (the mock APIs do, answering 403 like a server would).
 */
export type Permission =
  | 'orders.manage' // mark as shipped, cancel
  | 'orders.refund' // refund an order
  | 'products.write' // create, edit, change prices, delete products
  | 'inventory.adjust' // adjust stock levels
  | 'customers.write' // create and edit customers
  | 'discounts.manage' // create, edit and delete discount codes
  | 'store.manage' // store settings
  | 'team.manage' // invite members, change roles, remove members, manage invites
  | 'developers.manage'; // create and revoke API keys, manage webhook endpoints

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  owner: [
    'orders.manage',
    'orders.refund',
    'products.write',
    'inventory.adjust',
    'customers.write',
    'discounts.manage',
    'store.manage',
    'team.manage',
    'developers.manage',
  ],
  admin: [
    'orders.manage',
    'orders.refund',
    'products.write',
    'inventory.adjust',
    'customers.write',
    'discounts.manage',
    'team.manage',
    'developers.manage',
  ],
  staff: ['orders.manage', 'inventory.adjust', 'customers.write'],
  viewer: [],
};

export function roleCan(role: UserRole | null | undefined, permission: Permission): boolean {
  return !!role && ROLE_PERMISSIONS[role].includes(permission);
}

export interface RoleOption {
  value: UserRole;
  label: string;
  description: string;
}

/** Labels and one-line descriptions, used by the Team page and the role preview menu. */
export const ROLE_OPTIONS: readonly RoleOption[] = [
  { value: 'owner', label: 'Owner', description: 'Full access, including store settings.' },
  { value: 'admin', label: 'Admin', description: 'Manages products, discounts, refunds and the team.' },
  { value: 'staff', label: 'Staff', description: 'Fulfils orders, adjusts stock and works with customers.' },
  { value: 'viewer', label: 'Viewer', description: 'Read-only access to the store data.' },
];

export const roleLabel = (role: UserRole): string => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;

/** Roles that can be given through invitations or role changes (there is exactly one owner). */
export const ASSIGNABLE_ROLES: readonly RoleOption[] = ROLE_OPTIONS.filter((r) => r.value !== 'owner');
