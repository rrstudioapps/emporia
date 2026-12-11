import { Permission } from '../core/auth/permissions';
import { IconName } from '../shared/ui/icon';

export interface NavItem {
  label: string;
  path: string;
  icon: IconName;
  badge?: string;
  /** Hidden from menus (and blocked by the route guard) without this permission. */
  permission?: Permission;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

/** Sidebar entries. Add a route in app.routes.ts and an entry here to extend the menu. */
export const NAVIGATION: NavSection[] = [
  {
    items: [
      { label: 'Overview', path: '/overview', icon: 'layout-dashboard' },
      { label: 'Orders', path: '/orders', icon: 'shopping-cart' },
      { label: 'Products', path: '/products', icon: 'tag' },
      { label: 'Inventory', path: '/inventory', icon: 'warehouse' },
      { label: 'Customers', path: '/customers', icon: 'users' },
      { label: 'Discounts', path: '/discounts', icon: 'percent' },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Settings', path: '/settings', icon: 'settings' },
    ],
  },
];

/** The navigation without the entries the current role may not open; empty sections are dropped. */
export function allowedNavigation(can: (permission: Permission) => boolean): NavSection[] {
  return NAVIGATION.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.permission || can(item.permission)),
  })).filter((section) => section.items.length > 0);
}
