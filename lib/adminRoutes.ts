export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'orders'
  | 'shipping'
  | 'quotations'
  | 'products'
  | 'pricing'
  | 'attributes'
  | 'options'
  | 'data-center'
  | 'inventory'
  | 'customers'
  | 'inquiries'
  | 'promotions'
  | 'purchasing'
  | 'finance'
  | 'staff'
  | 'reports'
  | 'product-categories'
  | 'content-categories'
  | 'content'
  | 'pages'
  | 'redirects'
  | 'menus'
  | 'media'
  | 'notifications'
  | 'audit'
  | 'roles'
  | 'ai-chat'
  | 'ai-providers'
  | 'infra-providers'
  | 'company-config'
  | 'languages'
  | 'seed-studio';

export const ADMIN_TAB_TO_PATH: Record<NavTab, string> = {
  dashboard: '/',
  pos: '/pos',
  orders: '/orders',
  shipping: '/shipping',
  quotations: '/quotations',
  products: '/products',
  pricing: '/products/pricing',
  attributes: '/attributes',
  options: '/options',
  'data-center': '/data',
  inventory: '/inventory',
  customers: '/customers',
  inquiries: '/inquiries',
  promotions: '/promotions',
  purchasing: '/purchasing',
  finance: '/finance',
  staff: '/staff',
  reports: '/reports',
  'product-categories': '/product-categories',
  'content-categories': '/content-categories',
  content: '/posts',
  pages: '/pages',
  redirects: '/redirects',
  menus: '/menus',
  media: '/media',
  notifications: '/notifications',
  audit: '/audit',
  roles: '/roles',
  'ai-chat': '/ai/chat',
  'ai-providers': '/ai-providers',
  'infra-providers': '/infra-providers',
  'company-config': '/settings',
  languages: '/languages',
  'seed-studio': '/seed',
};

export const PATH_ALIAS_REDIRECTS: Record<string, string> = {
  '/dashboard': '/',
  '/content': '/posts',
  '/categories': '/product-categories',
  '/company-config': '/settings',
  '/ai-chat': '/ai/chat',
};

export const STAFF_RESTRICTED_TABS = new Set<NavTab>([
  'staff',
  'audit',
  'roles',
  'ai-providers',
  'infra-providers',
  'company-config',
  'languages',
  'seed-studio',
]);

/**
 * Tabs strictly restricted to `root` accounts (hidden from `admin`, `staff`, and portal roles).
 */
export const ROOT_ONLY_TABS = new Set<NavTab>(['seed-studio']);

const PATH_TO_TAB = new Map<string, NavTab>(
  (Object.entries(ADMIN_TAB_TO_PATH) as Array<[NavTab, string]>).map(([tab, path]) => [path, tab])
);

const VALID_TABS = new Set<NavTab>(Object.keys(ADMIN_TAB_TO_PATH) as NavTab[]);

export function isValidNavTab(value: string | null | undefined): value is NavTab {
  return Boolean(value && VALID_TABS.has(value as NavTab));
}

export function getPathForTab(tab: NavTab): string {
  return ADMIN_TAB_TO_PATH[tab] ?? '/';
}

export function getTabFromPathname(pathname: string | null | undefined): NavTab | null {
  if (!pathname) return 'dashboard';
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : '/';
  const direct = PATH_TO_TAB.get(normalized);
  if (direct) return direct;
  const aliasTarget = PATH_ALIAS_REDIRECTS[normalized];
  if (aliasTarget) return PATH_TO_TAB.get(aliasTarget) ?? null;
  return null;
}

export function getTabFromSlug(slug: string): NavTab | null {
  const normalized = `/${slug.trim().toLowerCase()}`;
  return PATH_TO_TAB.get(normalized) ?? null;
}
