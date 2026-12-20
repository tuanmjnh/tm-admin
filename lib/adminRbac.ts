import {
  filterMenuTree,
  grantsCapability,
  type MenuNode,
} from '@tuanmjnh/tm-core';
import type { NavTab } from '@/lib/adminRoutes';

export type PermissionMatrixLike = Record<string, readonly string[]>;

/**
 * Single source of truth mapping every Admin Workspace tab to its required capability
 * evaluated identically on both Sidebar Menu (`filterMenuTree`) and Route Guards.
 * `null` means any signed-in workspace user (admin/staff) can access it.
 */
export const TAB_REQUIRED_CAPABILITY: Record<NavTab, string | null> = {
  dashboard: null,
  pos: 'pos.view',
  orders: 'orders.view',
  shipping: 'shipping.view',
  quotations: 'orders.view',
  products: 'products.view',
  pricing: 'products.view',
  attributes: 'products.view',
  options: 'products.view',
  'data-center': 'data.view',
  inventory: 'inventory.view',
  customers: 'customers.view',
  inquiries: 'customers.view',
  promotions: 'promotions.view',
  purchasing: 'purchasing.view',
  finance: 'finance.view',
  staff: 'staff.view',
  reports: 'orders.view',
  content: 'content.view',
  pages: 'content.view',
  redirects: 'content.view',
  'product-categories': 'products.view',
  'content-categories': 'content.view',
  menus: 'content.view',
  media: 'content.view',
  notifications: null,
  audit: 'audit.view',
  roles: 'settings.view',
  'ai-chat': null,
  'ai-providers': 'settings.view',
  'infra-providers': 'settings.view',
  'company-config': 'settings.view',
  languages: 'settings.view',
  'seed-studio': 'settings.view',
};

/**
 * Converts a module/action matrix into flat `module.action` capability strings
 * compatible with `@tuanmjnh/tm-core`'s `grantsCapability()`.
 */
export function matrixToCapabilities(
  matrix: PermissionMatrixLike | null | undefined,
  isAdmin = false
): string[] {
  if (isAdmin) return ['*'];
  if (!matrix) return [];
  const caps: string[] = [];
  for (const [mod, actions] of Object.entries(matrix)) {
    if (!Array.isArray(actions)) continue;
    for (const action of actions) {
      if (action) {
        caps.push(`${mod}.${action}`);
      }
    }
  }
  return caps;
}

/**
 * Evaluates a single capability string (e.g. `orders.view`, `settings.edit`)
 * using `@tuanmjnh/tm-core`'s canonical `grantsCapability` evaluator.
 */
export function hasCapability(
  matrix: PermissionMatrixLike | null | undefined,
  capability: string,
  isAdmin = false
): boolean {
  const flat = matrixToCapabilities(matrix, isAdmin);
  return grantsCapability(flat, capability);
}

/**
 * Evaluates a `(moduleName, action)` pair through `@tuanmjnh/tm-core`.
 */
export function hasModuleAction(
  matrix: PermissionMatrixLike | null | undefined,
  moduleName: string,
  action: string,
  isAdmin = false
): boolean {
  return hasCapability(matrix, `${moduleName}.${action}`, isAdmin);
}

/**
 * Checks whether a user with the given permission matrix can access an Admin tab.
 */
export function canAccessAdminTab(
  tab: NavTab,
  matrix: PermissionMatrixLike | null | undefined,
  isAdmin = false
): boolean {
  const required = TAB_REQUIRED_CAPABILITY[tab];
  if (!required) return true;
  return hasCapability(matrix, required, isAdmin);
}

export interface AdminNavItem<TIcon = unknown> {
  id: NavTab;
  label: string;
  icon: TIcon;
}

export interface AdminNavGroup<TIcon = unknown> {
  id: string;
  label: string;
  icon?: TIcon;
  items: AdminNavItem<TIcon>[];
}

export interface AdminNavItemNode<TIcon = unknown> extends MenuNode {
  id: NavTab;
  label: string;
  icon: TIcon;
  kind: 'item';
  requiredPermission?: string | null;
}

export interface AdminNavGroupNode<TIcon = unknown> extends MenuNode {
  id: string;
  label: string;
  icon?: TIcon;
  children: AdminNavItemNode<TIcon>[];
}

/**
 * Returns every leaf navigation item inside a 2-level domain group.
 */
export function flattenNavGroupItems<TIcon>(
  group: Pick<AdminNavGroup<TIcon>, 'items'>
): AdminNavItem<TIcon>[] {
  return [...group.items];
}

/**
 * Resolves the 2-level breadcrumb labels (`groupLabel`, `itemLabel`)
 * for a given `NavTab` inside a filtered navigation tree.
 */
export function findNavBreadcrumbPath<TIcon>(
  groups: readonly AdminNavGroup<TIcon>[],
  tab: NavTab
): { groupId: string; groupLabel: string; itemLabel: string } | null {
  for (const group of groups) {
    const direct = group.items.find((item) => item.id === tab);
    if (direct) {
      return {
        groupId: group.id,
        groupLabel: group.label,
        itemLabel: direct.label,
      };
    }
  }
  return null;
}

/**
 * Filters 2-level Admin Sidebar groups using `@tuanmjnh/tm-core`'s `filterMenuTree`
 * so empty groups are pruned automatically and menu visibility always matches API RBAC.
 */
export function filterAdminNavGroups<TIcon>(
  groups: AdminNavGroup<TIcon>[],
  matrix: PermissionMatrixLike | null | undefined,
  isAdmin = false
): AdminNavGroup<TIcon>[] {
  const tree: AdminNavGroupNode<TIcon>[] = groups.map((g) => ({
    id: g.id,
    label: g.label,
    icon: g.icon,
    children: g.items.map((item) => ({
      ...item,
      kind: 'item',
      requiredPermission: TAB_REQUIRED_CAPABILITY[item.id] ?? null,
    })),
  }));

  const filtered = filterMenuTree(tree, (cap) => hasCapability(matrix, cap, isAdmin));

  return filtered
    .map((group) => ({
      id: group.id,
      label: group.label,
      icon: group.icon,
      items: (group.children ?? []).map((child) => ({
        id: child.id,
        label: child.label,
        icon: child.icon,
      })),
    }))
    .filter((group) => group.items.length > 0);
}
