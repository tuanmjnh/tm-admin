import 'server-only';

export type AccountRole = 'admin' | 'staff' | 'customer' | 'supplier';

export type PolicyModule =
  | 'orders'
  | 'pos'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'promotions'
  | 'purchasing'
  | 'finance'
  | 'staff'
  | 'content'
  | 'audit'
  | 'workspace_settings'
  | 'settings';

export type PolicyAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

const STAFF_ALLOWED: Record<PolicyModule, PolicyAction[]> = {
  orders: ['view', 'create', 'edit', 'export'],
  pos: ['view', 'create'],
  products: ['view', 'create', 'edit'],
  inventory: ['view', 'create'],
  customers: ['view', 'create', 'edit'],
  promotions: ['view'],
  purchasing: ['view', 'create'],
  finance: ['view'],
  staff: [],
  content: ['view', 'create', 'edit'],
  audit: ['create'],
  workspace_settings: ['view'],
  settings: [],
};

export function canPerform(
  role: AccountRole,
  moduleName: PolicyModule,
  action: PolicyAction
): boolean {
  if (role === 'admin') return true;
  if (role === 'staff') {
    return STAFF_ALLOWED[moduleName]?.includes(action) ?? false;
  }
  return false;
}

export function getHomeRouteForRole(role: AccountRole): '/' | '/portal' | '/supplier' {
  if (role === 'customer') return '/portal';
  if (role === 'supplier') return '/supplier';
  return '/';
}
