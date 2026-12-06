'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardList,
  Compass,
  Cpu,
  Download,
  FileJson,
  FileText,
  FolderTree,
  Globe,
  History,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Package,
  PackageCheck,
  PanelLeftClose,
  PanelLeftDashed,
  PanelLeftOpen,
  Plus,
  Scale,
  Search,
  Server,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  Truck,
  User,
  Users,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { PRESET_EXTRA_LANGUAGES, resolveLocalized } from '@/lib/i18n/messages';
import {
  DEFAULT_SYSTEM_CONFIG,
  formatMoneyWithConfig,
  mergeSystemConfig,
  type SystemConfigData,
} from '@/lib/systemConfig';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { AppLoadingScreen } from '@/components/tm-ui/AppLoadingScreen';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import {
  canAccessAdminTab,
  filterAdminNavGroups,
  findNavBreadcrumbPath,
  flattenNavGroupItems,
} from '@/lib/adminRbac';
import {
  AdminExpandedSidebarNav,
  AdminMobileNavContent,
  AdminRailFlyoutContent,
  estimateRailFlyoutHeight,
  type SidebarNavGroup,
} from './AdminSidebarNav';
import {
  buildDefaultEnabledModuleMap,
  isTabEnabledByModuleMap,
} from '@/lib/moduleRegistry';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useMobileBar } from '@/components/tm-ui/MobileBarContext';
import { Page } from '@/components/tm-ui/Page';
import { BottomActionSheet } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import { ViewLoadingSkeleton } from '@/components/tm-ui/ViewLoadingSkeleton';
import type { PageAction } from '@/components/tm-ui/types';
import {
  type AuditLogItem,
  type CategoryItem,
  type CustomerItem,
  type CustomerSegmentItem,
  type FinanceTxItem,
  type InquiryItem,
  type MediaAssetItem,
  type MenuNavItem,
  type NotificationItem,
  type OrderItem,
  type ProductItem,
  type PromotionItem,
  type PurchaseOrderItem,
  type QuotationItem,
  formatVnd,
  type DashboardAnalyticsData,
  type RoleItem,
  type StaffItem,
  type StaticPageItem,
  type StockMovementItem,
  type SupplierItem,
  type WarehouseItem,
} from './types';
import type { CommandItem } from './CommandPalette';
import type { CompanyFormData } from './views/SettingsView';
import type { ContentPost } from './views/PostsView';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  getPathForTab,
  getTabFromPathname,
  isValidNavTab,
  STAFF_RESTRICTED_TABS,
  type NavTab,
} from '@/lib/adminRoutes';

const loadingView = () => <ViewLoadingSkeleton />;

const CommandPalette = dynamic(
  () => import('./CommandPalette').then((m) => m.CommandPalette),
  { ssr: false }
);
const QuickSettingsSlideover = dynamic(
  () => import('./QuickSettingsSlideover').then((m) => m.QuickSettingsSlideover),
  { ssr: false }
);

const AuditLogView = dynamic(() => import('./views/AuditLogView').then((m) => m.AuditLogView), {
  loading: loadingView,
});
const CategoriesView = dynamic(
  () => import('./views/CategoriesView').then((m) => m.CategoriesView),
  { loading: loadingView }
);
const CustomersView = dynamic(() => import('./views/CustomersView').then((m) => m.CustomersView), {
  loading: loadingView,
});
const FinanceView = dynamic(() => import('./views/FinanceView').then((m) => m.FinanceView), {
  loading: loadingView,
});
const InquiriesView = dynamic(() => import('./views/InquiriesView').then((m) => m.InquiriesView), {
  loading: loadingView,
});
const InventoryView = dynamic(() => import('./views/InventoryView').then((m) => m.InventoryView), {
  loading: loadingView,
});
const MediaView = dynamic(() => import('./views/MediaView').then((m) => m.MediaView), {
  loading: loadingView,
});
const MenusView = dynamic(() => import('./views/MenusView').then((m) => m.MenusView), {
  loading: loadingView,
});
const NotificationsView = dynamic(
  () => import('./views/NotificationsView').then((m) => m.NotificationsView),
  { loading: loadingView }
);
const OrdersView = dynamic(() => import('./views/OrdersView').then((m) => m.OrdersView), {
  loading: loadingView,
});
const PagesView = dynamic(() => import('./views/PagesView').then((m) => m.PagesView), {
  loading: loadingView,
});
const PosView = dynamic(() => import('./views/PosView').then((m) => m.PosView), {
  loading: loadingView,
});
const PostsView = dynamic(() => import('./views/PostsView').then((m) => m.PostsView), {
  loading: loadingView,
});
const ProductsView = dynamic(() => import('./views/ProductsView').then((m) => m.ProductsView), {
  loading: loadingView,
});
const PromotionsView = dynamic(
  () => import('./views/PromotionsView').then((m) => m.PromotionsView),
  { loading: loadingView }
);
const PurchasingView = dynamic(
  () => import('./views/PurchasingView').then((m) => m.PurchasingView),
  { loading: loadingView }
);
const QuotationsView = dynamic(
  () => import('./views/QuotationsView').then((m) => m.QuotationsView),
  { loading: loadingView }
);
const RedirectsView = dynamic(() => import('./views/RedirectsView').then((m) => m.RedirectsView), {
  loading: loadingView,
});
const ReportsView = dynamic(() => import('./views/ReportsView').then((m) => m.ReportsView), {
  loading: loadingView,
});
const RolesView = dynamic(() => import('./views/RolesView').then((m) => m.RolesView), {
  loading: loadingView,
});
const SettingsView = dynamic(() => import('./views/SettingsView').then((m) => m.SettingsView), {
  loading: loadingView,
});
const ProvidersView = dynamic(() => import('./views/ProvidersView').then((m) => m.ProvidersView), {
  loading: loadingView,
});
const ShippingView = dynamic(() => import('./views/ShippingView').then((m) => m.ShippingView), {
  loading: loadingView,
});
const StaffView = dynamic(() => import('./views/StaffView').then((m) => m.StaffView), {
  loading: loadingView,
});

const CORE_ENDPOINTS = ['/api/settings', '/api/settings/modules', '/api/notifications'] as const;

const COMMAND_PALETTE_ENDPOINTS = [
  '/api/posts',
  '/api/products',
  '/api/orders',
  '/api/customers',
  '/api/staff',
] as const;

const TAB_ENDPOINTS: Record<NavTab, readonly string[]> = {
  dashboard: ['/api/posts', '/api/products', '/api/orders', '/api/customers', '/api/categories'],
  pos: ['/api/products', '/api/categories', '/api/customers', '/api/promotions', '/api/orders'],
  orders: ['/api/orders', '/api/products'],
  shipping: ['/api/orders'],
  quotations: ['/api/quotations', '/api/customers', '/api/products'],
  products: ['/api/products', '/api/categories'],
  inventory: ['/api/warehouses', '/api/inventory/movements', '/api/products'],
  customers: ['/api/customers', '/api/customer-segments', '/api/orders'],
  inquiries: ['/api/inquiries', '/api/staff'],
  promotions: ['/api/promotions'],
  purchasing: ['/api/purchasing', '/api/suppliers', '/api/products', '/api/warehouses'],
  finance: ['/api/finance', '/api/orders', '/api/suppliers'],
  staff: ['/api/staff', '/api/warehouses'],
  reports: [
    '/api/orders',
    '/api/products',
    '/api/finance',
    '/api/customers',
    '/api/staff',
    '/api/inventory/movements',
  ],
  notifications: ['/api/notifications'],
  audit: ['/api/audit'],
  roles: ['/api/roles'],
  categories: ['/api/categories'],
  menus: ['/api/menus', '/api/pages', '/api/posts', '/api/categories'],
  pages: ['/api/pages'],
  redirects: [],
  media: ['/api/media'],
  content: ['/api/posts', '/api/categories'],
  'company-config': ['/api/settings'],
  'ai-providers': [],
  'infra-providers': [],
  languages: ['/api/posts'],
};

export function AdminWorkspace({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user: authUser,
    permissions: authPermissions,
    authenticated: isAuthSignedIn,
    loading: authLoading,
    refreshStatus,
    logout: authLogout,
  } = useAuth();
  const {
    locale,
    setLocale,
    t,
    contentLanguages,
    enabledLanguages,
    defaultContentLocale,
    addContentLanguage,
    toggleContentLanguage,
    setDefaultContentLanguage,
  } = useI18n();
  const { actions: mobileBarActions } = useMobileBar();

  const isAdminRole =
    isAuthSignedIn && (authUser?.role === 'root' || authUser?.role === 'admin');
  const isStaffRole = isAuthSignedIn && authUser?.role === 'staff';
  const isPortalOnlyRole =
    isAuthSignedIn && (authUser?.role === 'customer' || authUser?.role === 'supplier');
  const requiresWorkspaceSignIn = !authLoading && (!isAuthSignedIn || isPortalOnlyRole);

  const [enabledModulesMap, setEnabledModulesMap] = useState<Record<string, boolean>>(() =>
    buildDefaultEnabledModuleMap()
  );

  const routeTab = getTabFromPathname(pathname);
  const rawActiveTab: NavTab = routeTab ?? 'dashboard';
  const isTabRestricted =
    isStaffRole &&
    (STAFF_RESTRICTED_TABS.has(rawActiveTab) ||
      !canAccessAdminTab(rawActiveTab, authPermissions, isAdminRole));
  const isTabDisabledByModule =
    !isTabRestricted && !isTabEnabledByModuleMap(rawActiveTab, enabledModulesMap);
  const activeTab: NavTab = isTabRestricted ? 'dashboard' : rawActiveTab;

  const setActiveTab = useCallback(
    (tab: NavTab) => {
      const targetPath = getPathForTab(tab);
      if (pathname !== targetPath) {
        router.push(targetPath);
      }
    },
    [pathname, router]
  );

  // Backwards-compatible client redirect if navigated to legacy /?tab=...
  useEffect(() => {
    if (typeof window === 'undefined' || pathname !== '/') return;
    const param = new URLSearchParams(window.location.search).get('tab');
    if (isValidNavTab(param) && param !== 'dashboard') {
      router.replace(getPathForTab(param));
    }
  }, [pathname, router]);

  // Redirect staff users away from unauthorized routes (evaluated via @tuanmjnh/tm-core)
  useEffect(() => {
    if (
      isStaffRole &&
      routeTab &&
      (STAFF_RESTRICTED_TABS.has(routeTab) ||
        !canAccessAdminTab(routeTab, authPermissions, isAdminRole))
    ) {
      router.replace('/');
    }
  }, [authPermissions, isAdminRole, isStaffRole, routeTab, router]);

  const { appearance, cycleSidebarMode } = useTheme();
  const sidebarMode = appearance.sidebarMode;
  const isRightHand = appearance.mobileHandMode === 'right';
  const [railFlyout, setRailFlyout] = useState<{
    groupId: string;
    top: number;
    left: number;
  } | null>(null);
  const railCloseTimerRef = useRef<number | null>(null);
  const [splashMinDone, setSplashMinDone] = useState(false);

  const openRailFlyout = useCallback((groupId: string, estHeight: number, el: HTMLElement) => {
    if (railCloseTimerRef.current !== null) {
      window.clearTimeout(railCloseTimerRef.current);
      railCloseTimerRef.current = null;
    }
    const rect = el.getBoundingClientRect();
    const clampedTop = Math.max(8, Math.min(rect.top, window.innerHeight - estHeight - 12));
    setRailFlyout({ groupId, top: clampedTop, left: rect.right });
  }, []);

  const scheduleCloseRailFlyout = useCallback(() => {
    if (railCloseTimerRef.current !== null) {
      window.clearTimeout(railCloseTimerRef.current);
    }
    railCloseTimerRef.current = window.setTimeout(() => {
      setRailFlyout(null);
      railCloseTimerRef.current = null;
    }, 150);
  }, []);

  const cancelCloseRailFlyout = useCallback(() => {
    if (railCloseTimerRef.current !== null) {
      window.clearTimeout(railCloseTimerRef.current);
      railCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (sidebarMode !== 'rail') {
      setRailFlyout(null);
    }
  }, [sidebarMode]);

  useEffect(() => {
    if (!railFlyout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRailFlyout(null);
    };
    const onResize = () => setRailFlyout(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [railFlyout]);

  useEffect(() => {
    return () => {
      if (railCloseTimerRef.current !== null) {
        window.clearTimeout(railCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSplashMinDone(true), 650);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (authLoading || routeTab === null) return;
    if (!isAuthSignedIn || !authUser) {
      router.replace('/login');
      return;
    }
    if (authUser.role === 'customer') {
      router.replace('/portal');
    } else if (authUser.role === 'supplier') {
      router.replace('/supplier');
    }
  }, [authLoading, isAuthSignedIn, authUser, routeTab, router]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileOverflowOpen, setMobileOverflowOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Dashboard
  const [chartRange, setChartRange] = useState<'7d' | '30d'>('7d');
  const [dashAnalytics, setDashAnalytics] = useState<DashboardAnalyticsData | null>(null);

  // Domain collections
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [quotations, setQuotations] = useState<QuotationItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [customerSegments, setCustomerSegments] = useState<CustomerSegmentItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderItem[]>([]);
  const [financeTxs, setFinanceTxs] = useState<FinanceTxItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>([]);
  const [menus, setMenus] = useState<MenuNavItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementItem[]>([]);
  const [staticPages, setStaticPages] = useState<StaticPageItem[]>([]);
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [notiSlideoverOpen, setNotiSlideoverOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [postCreateSignal, setPostCreateSignal] = useState(0);
  const [postPreviewRequest, setPostPreviewRequest] = useState<{
    post: ContentPost;
    seq: number;
  } | null>(null);

  // Company & Settings
  const [companyForm, setCompanyForm] = useState<CompanyFormData>({
    companyName: {
      vi: 'Công ty TNHH Giải pháp Sen Tuấn',
      en: 'Sen Tuan Solutions Co., Ltd.',
    },
    brandName: 'Sen Tuấn Commerce',
    taxCode: '0316928471',
    email: 'contact@sentuan.vn',
    phone: '028 7300 8899',
    address: '214 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh',
    about: {
      vi: 'Hệ thống phân phối sản phẩm bán lẻ và giải pháp quản trị thương mại đa kênh.',
      en: 'Retail distribution and omnichannel commerce management solutions.',
    },
  });
  const [configForm, setConfigForm] = useState<SystemConfigData>(DEFAULT_SYSTEM_CONFIG);

  // Add Language Slideover
  const [addLangSlideoverOpen, setAddLangSlideoverOpen] = useState(false);
  const [newLangCode, setNewLangCode] = useState('');
  const [newLangName, setNewLangName] = useState('');
  const [dbConnected, setDbConnected] = useState(false);

  const loadedEndpointsRef = useRef<Set<string>>(new Set());
  const inFlightEndpointsRef = useRef<Set<string>>(new Set());

  const hydrateEndpointPayloads = useCallback(
    (
      payloadByEndpoint: Record<string, Record<string, unknown> | null>,
      options?: { preserveNonEmptyDefaults?: boolean }
    ) => {
      const applyItems = <T,>(
        endpoint: string,
        setter: React.Dispatch<React.SetStateAction<T[]>>,
        requireNonEmpty = false
      ) => {
        const data = payloadByEndpoint[endpoint];
        if (!data || !data.connected || !Array.isArray(data.items)) return;
        if (requireNonEmpty && data.items.length === 0) return;
        setDbConnected(true);
        setter(data.items as T[]);
      };

      const settingsData = payloadByEndpoint['/api/settings'];
      if (settingsData && settingsData.connected) {
        setDbConnected(true);
        if (settingsData.company) setCompanyForm(settingsData.company as CompanyFormData);
        if (settingsData.config) {
          setConfigForm(mergeSystemConfig(settingsData.config as Partial<SystemConfigData>));
        }
      }

      const modulesData = payloadByEndpoint['/api/settings/modules'];
      if (modulesData && modulesData.enabledMap && typeof modulesData.enabledMap === 'object') {
        setEnabledModulesMap(modulesData.enabledMap as Record<string, boolean>);
      }

      applyItems('/api/posts', setPosts);
      applyItems('/api/categories', setCategories);
      applyItems('/api/products', setProducts);
      applyItems('/api/orders', setOrders);
      applyItems('/api/customers', setCustomers);
      applyItems('/api/suppliers', setSuppliers);
      applyItems('/api/purchasing', setPurchaseOrders);
      applyItems('/api/finance', setFinanceTxs);
      applyItems('/api/staff', setStaff);
      applyItems('/api/notifications', setNotifications);
      applyItems('/api/media', setMediaAssets);
      applyItems('/api/menus', setMenus);
      applyItems('/api/audit', setAuditLogs);
      applyItems('/api/warehouses', setWarehouses, Boolean(options?.preserveNonEmptyDefaults));
      applyItems('/api/inventory/movements', setStockMovements);
      applyItems('/api/pages', setStaticPages);
      applyItems('/api/promotions', setPromotions);
      applyItems('/api/roles', setRoles, Boolean(options?.preserveNonEmptyDefaults));
      applyItems('/api/inquiries', setInquiries);
      applyItems('/api/quotations', setQuotations);
      applyItems('/api/customer-segments', setCustomerSegments);
    },
    []
  );

  const requestEndpoints = useCallback(
    async (
      endpoints: readonly string[],
      options?: { force?: boolean }
    ): Promise<{
      sawUnauthorized: boolean;
      payloadByEndpoint: Record<string, Record<string, unknown> | null>;
    }> => {
      const unique = Array.from(new Set(endpoints));
      const targets = options?.force
        ? unique
        : unique.filter(
            (ep) => !loadedEndpointsRef.current.has(ep) && !inFlightEndpointsRef.current.has(ep)
          );

      if (targets.length === 0) {
        return { sawUnauthorized: false, payloadByEndpoint: {} };
      }

      for (const ep of targets) inFlightEndpointsRef.current.add(ep);
      const init: RequestInit | undefined = isAuthSignedIn ? { cache: 'no-store' } : undefined;

      try {
        const settled = await Promise.allSettled(
          targets.map((endpoint) => apiFetch(endpoint, init))
        );

        let sawUnauthorized = false;
        const parsedEntries = await Promise.all(
          targets.map(async (endpoint, idx) => {
            const entry = settled[idx];
            if (!entry || entry.status !== 'fulfilled') {
              return [endpoint, null] as const;
            }
            const res = entry.value;
            if (res.status === 401) {
              sawUnauthorized = true;
              return [endpoint, null] as const;
            }
            if (!res.ok) {
              return [endpoint, null] as const;
            }
            try {
              const parsed = await res.json();
              const obj =
                parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
              if (obj) {
                loadedEndpointsRef.current.add(endpoint);
              }
              return [endpoint, obj] as const;
            } catch {
              return [endpoint, null] as const;
            }
          })
        );

        const payloadByEndpoint: Record<string, Record<string, unknown> | null> = {};
        for (const [endpoint, payload] of parsedEntries) {
          payloadByEndpoint[endpoint] = payload;
        }
        return { sawUnauthorized, payloadByEndpoint };
      } catch {
        return { sawUnauthorized: false, payloadByEndpoint: {} };
      } finally {
        for (const ep of targets) inFlightEndpointsRef.current.delete(ep);
      }
    },
    [isAuthSignedIn]
  );

  const fetchEndpoints = useCallback(
    async (endpoints: readonly string[], options?: { force?: boolean }) => {
      try {
        const { payloadByEndpoint } = await requestEndpoints(endpoints, options);
        hydrateEndpointPayloads(payloadByEndpoint);
      } finally {
        setIsLoadingList(false);
      }
    },
    [hydrateEndpointPayloads, requestEndpoints]
  );

  const loadFromServer = useCallback(
    async (withSpinner = false) => {
      if (withSpinner) setIsLoadingList(true);
      await fetchEndpoints([...CORE_ENDPOINTS, ...TAB_ENDPOINTS[activeTab]], {
        force: true,
      });
    },
    [activeTab, fetchEndpoints]
  );

  useEffect(() => {
    if (!isAuthSignedIn) {
      loadedEndpointsRef.current.clear();
      inFlightEndpointsRef.current.clear();
    }
  }, [isAuthSignedIn]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setCmdOpen((open) => !open);
        return;
      }
      if (key === 'b') {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        cycleSidebarMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cycleSidebarMode]);

  // On-demand per-tab data loading (core + active tab endpoints only)
  useEffect(() => {
    if (authLoading || requiresWorkspaceSignIn) return;
    let cancelled = false;
    const tabEndpoints = isTabDisabledByModule ? [] : TAB_ENDPOINTS[activeTab];
    const needed = [...CORE_ENDPOINTS, ...tabEndpoints];
    requestEndpoints(needed)
      .then(({ sawUnauthorized, payloadByEndpoint }) => {
        if (cancelled) return;
        if (sawUnauthorized) {
          void refreshStatus();
          return;
        }
        hydrateEndpointPayloads(payloadByEndpoint, { preserveNonEmptyDefaults: true });
      })
      .catch(() => {
        // Ignore initial fetch errors
      })
      .finally(() => {
        if (!cancelled) setIsLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    isAuthSignedIn,
    requiresWorkspaceSignIn,
    activeTab,
    isTabDisabledByModule,
    requestEndpoints,
    hydrateEndpointPayloads,
    refreshStatus,
  ]);

  // Lazy-populate global search records only when Command Palette opens
  useEffect(() => {
    if (!cmdOpen || authLoading || requiresWorkspaceSignIn) return;
    let cancelled = false;
    requestEndpoints(COMMAND_PALETTE_ENDPOINTS)
      .then(({ payloadByEndpoint }) => {
        if (!cancelled) {
          hydrateEndpointPayloads(payloadByEndpoint);
        }
      })
      .catch(() => {
        // Ignore command palette prefetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [
    cmdOpen,
    authLoading,
    requiresWorkspaceSignIn,
    requestEndpoints,
    hydrateEndpointPayloads,
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const recordAudit = useCallback(
    (
      module: AuditLogItem['module'],
      action: string,
      summary: string,
      targetCode = '',
      severity: AuditLogItem['severity'] = 'info'
    ) => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const localEntry: AuditLogItem = {
        id: `aud-${Date.now()}`,
        module,
        action,
        summary,
        actor: 'Minh Tuấn',
        targetCode,
        severity,
        createdAt: stamp,
      };
      setAuditLogs((prev) => [localEntry, ...prev]);
      if (dbConnected) {
        void apiFetch('/api/audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            module,
            action,
            summary,
            actor: 'Minh Tuấn',
            targetCode,
            severity,
          }),
        }).catch(() => {
          // Ignore audit log network errors
        });
      }
    },
    [dbConnected]
  );

  const rawNavGroups: SidebarNavGroup[] = [
    {
      id: 'overview',
      label: t('navDomainOverview'),
      icon: LayoutDashboard,
      items: [
        { id: 'dashboard', label: t('navOverview'), icon: LayoutDashboard },
        { id: 'reports', label: t('navReports'), icon: BarChart3 },
        { id: 'notifications', label: t('navNotifications'), icon: Bell },
      ],
    },
    {
      id: 'commerce',
      label: t('navDomainCommerce'),
      icon: ShoppingBag,
      items: [],
      subGroups: [
        {
          id: 'orders-fulfillment',
          label: t('navSubOrdersFulfillment'),
          items: [
            { id: 'pos', label: t('navPos'), icon: Store },
            { id: 'orders', label: t('navOrders'), icon: ShoppingBag },
            { id: 'quotations', label: t('navQuotations'), icon: ClipboardList },
            { id: 'shipping', label: t('navShipping'), icon: Truck },
          ],
        },
        {
          id: 'crm-promotions',
          label: t('navSubCrmPromotions'),
          items: [
            { id: 'customers', label: t('navCustomers'), icon: Users },
            { id: 'inquiries', label: t('navInquiries'), icon: MessageSquare },
            { id: 'promotions', label: t('navPromotions'), icon: Tag },
          ],
        },
      ],
    },
    {
      id: 'supply',
      label: t('navDomainSupply'),
      icon: Package,
      items: [
        { id: 'products', label: t('navProducts'), icon: Package },
        { id: 'inventory', label: t('navInventory'), icon: Warehouse },
        { id: 'purchasing', label: t('navPurchasing'), icon: PackageCheck },
      ],
    },
    {
      id: 'finance-people',
      label: t('navDomainFinancePeople'),
      icon: Wallet,
      items: [
        { id: 'finance', label: t('navFinance'), icon: Wallet },
        { id: 'staff', label: t('navStaff'), icon: Briefcase },
      ],
    },
    {
      id: 'content',
      label: t('navDomainContent'),
      icon: FileText,
      items: [],
      subGroups: [
        {
          id: 'editorial-media',
          label: t('navSubEditorialMedia'),
          items: [
            { id: 'content', label: t('navContent'), icon: FileText },
            { id: 'pages', label: t('navPages'), icon: BookOpen },
            { id: 'media', label: t('navMedia'), icon: ImageIcon },
          ],
        },
        {
          id: 'structure-seo',
          label: t('navSubStructureSeo'),
          items: [
            { id: 'categories', label: t('navCategories'), icon: FolderTree },
            { id: 'menus', label: t('navMenus'), icon: Compass },
            { id: 'redirects', label: t('navRedirects'), icon: Link2 },
          ],
        },
      ],
    },
    {
      id: 'system',
      label: t('navDomainSystem'),
      icon: Settings,
      items: [],
      subGroups: [
        {
          id: 'security-access',
          label: t('navSubSecurityAccess'),
          items: [
            { id: 'roles', label: t('navRoles'), icon: ShieldCheck },
            { id: 'audit', label: t('navAudit'), icon: History },
          ],
        },
        {
          id: 'config-integrations',
          label: t('navSubConfigIntegrations'),
          items: [
            { id: 'company-config', label: t('navCompanyConfig'), icon: Building2 },
            { id: 'languages', label: t('navLanguages'), icon: Languages },
            { id: 'ai-providers', label: t('navAiProviders'), icon: Cpu },
            { id: 'infra-providers', label: t('navInfraProviders'), icon: Server },
          ],
        },
      ],
    },
  ];

  const isNavItemVisibleByModuleAndStaff = (tab: NavTab) => {
    if (!isTabEnabledByModuleMap(tab, enabledModulesMap)) return false;
    if (isStaffRole && STAFF_RESTRICTED_TABS.has(tab)) return false;
    return true;
  };

  const navGroups = filterAdminNavGroups(
    rawNavGroups.map((group) => ({
      ...group,
      items: group.items.filter((item) => isNavItemVisibleByModuleAndStaff(item.id)),
      ...(group.subGroups
        ? {
            subGroups: group.subGroups.map((sub) => ({
              ...sub,
              items: sub.items.filter((item) => isNavItemVisibleByModuleAndStaff(item.id)),
            })),
          }
        : {}),
    })),
    authPermissions,
    isAdminRole
  );

  const navItems = navGroups.flatMap((g) => flattenNavGroupItems(g));
  const activeBreadcrumb = findNavBreadcrumbPath(navGroups, activeTab);

  const statusMeta: Record<ContentPost['status'], { text: string; color: string }> = {
    published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    scheduled: { text: t('statusScheduled'), color: 'text-amber-600 dark:text-amber-400' },
  };



  const missingTranslationsCount = useMemo(() => {
    return posts.filter((p) =>
      enabledLanguages.some((l) => !p.title[l.code]?.trim())
    ).length;
  }, [posts, enabledLanguages]);

  const translationCoveragePct = useMemo(() => {
    const totalSlots = posts.length * enabledLanguages.length;
    if (totalSlots === 0) return 100;
    let filled = 0;
    for (const p of posts) {
      for (const l of enabledLanguages) {
        if (p.title[l.code]?.trim()) filled++;
      }
    }
    return Math.round((filled / totalSlots) * 100);
  }, [posts, enabledLanguages]);

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const completedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'completed').length,
    [orders]
  );

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const lowStockCount = useMemo(
    () => products.filter((p) => p.stock <= p.lowStockThreshold).length,
    [products]
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (dbConnected) {
      try {
        await apiFetch('/api/notifications', { method: 'PATCH' });
      } catch {
        // Ignore network error
      }
    }
    showToast(t('toastMarkedAllRead'));
  };

  const handleToggleNotificationRead = async (item: NotificationItem) => {
    const nextRead = !item.read;
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: nextRead } : n))
    );
    if (dbConnected) {
      try {
        await apiFetch(`/api/notifications/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ read: nextRead }),
        });
      } catch {
        // Ignore network error
      }
    }
  };

  const triggerPostsRefresh = useCallback(() => {
    setIsLoadingList(true);
    if (dbConnected) {
      void fetchEndpoints(['/api/posts', '/api/categories'], { force: true });
      return;
    }
    window.setTimeout(() => setIsLoadingList(false), 650);
  }, [dbConnected, fetchEndpoints]);

  const handleAddCustomLanguage = async (preset?: {
    code: string;
    name: string;
    nativeName: string;
  }) => {
    const payload = preset ?? {
      code: newLangCode,
      name: newLangName || newLangCode.toUpperCase(),
      nativeName: newLangName || newLangCode.toUpperCase(),
    };
    const ok = await addContentLanguage(payload);
    if (ok) {
      showToast(t('toastAddedLanguage'));
      setNewLangCode('');
      setNewLangName('');
      setAddLangSlideoverOpen(false);
    } else {
      showToast(t('langAlreadyExists'));
    }
  };

  const handleSaveSettings = useCallback(
    async (scope: 'company' | 'config') => {
      if (dbConnected) {
        try {
          await apiFetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
              scope === 'company' ? { company: companyForm } : { config: configForm }
            ),
          });
        } catch {
          // Ignore network error
        }
      }
      recordAudit(
        'settings',
        scope === 'company' ? t('toastSavedCompany') : t('toastSavedConfig'),
        scope === 'company'
          ? companyForm.brandName
          : `${configForm.finance.baseCurrency} · ${configForm.dateTime.timezone}`,
        scope
      );
      showToast(scope === 'company' ? t('toastSavedCompany') : t('toastSavedConfig'));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dbConnected, companyForm, configForm, locale, recordAudit]
  );

  // Page Actions per active tab
  const dashboardActions: PageAction[] = useMemo(
    () => [
      {
        id: 'new-post',
        label: t('actionNewPost'),
        icon: Plus,
        primary: true,
        onSelect: () => {
          setActiveTab('content');
          setPostCreateSignal((n) => n + 1);
        },
      },
      {
        id: 'go-config',
        label: t('actionSettings'),
        icon: Settings,
        primary: true,
        tone: 'neutral',
        onSelect: () => setActiveTab('company-config'),
      },
      {
        id: 'export-summary',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-orders-summary.csv',
            [
              t('colOrderCode'),
              t('colCustomer'),
              t('colTotal'),
              t('colPayment'),
              t('colStatus'),
              t('colUpdated'),
            ],
            orders.map((o) => [
              o.orderCode,
              o.customerName,
              o.total,
              o.paymentStatus,
              o.status,
              o.createdAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-summary-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-orders-summary.json', {
            exportedAt: new Date().toISOString(),
            totalOrders: orders.length,
            totalRevenue,
            items: orders,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, orders, totalRevenue]
  );

  const languageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'add-language',
        label: t('actionAddLanguage'),
        icon: Plus,
        primary: true,
        onSelect: () => setAddLangSlideoverOpen(true),
      },
      {
        id: 'export-languages-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-languages.csv',
            [t('langColCode'), t('langColName'), t('langColRole'), t('langColState')],
            contentLanguages.map((l) => [
              l.code,
              `${l.nativeName} (${l.name})`,
              l.isDefault ? t('langRoleDefault') : t('langRoleSecondary'),
              l.enabled ? t('langStateActive') : t('langStateDisabled'),
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-languages-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-languages.json', {
            exportedAt: new Date().toISOString(),
            total: contentLanguages.length,
            items: contentLanguages,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, contentLanguages]
  );



  const mobileQuickTabs = (() => {
    const preferredOrder: NavTab[] = ['dashboard', 'pos', 'orders', 'products', 'content'];
    const picked: typeof navItems = [];
    for (const id of preferredOrder) {
      const found = navItems.find((n) => n.id === id);
      if (found && picked.length < 3) picked.push(found);
    }
    for (const item of navItems) {
      if (picked.length >= 3) break;
      if (!picked.some((p) => p.id === item.id)) picked.push(item);
    }
    return picked;
  })();

  useEffect(() => {
    if (!isAuthSignedIn || activeTab !== 'dashboard') return;
    let cancelled = false;
    void apiFetch('/api/analytics/dashboard')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DashboardAnalyticsData | null) => {
        if (!cancelled && data) setDashAnalytics(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthSignedIn, activeTab]);

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? t('navOverview');
  const activeNavSubtitleMap: Record<NavTab, string> = {
    dashboard: t('navSubDashboard'),
    pos: t('navSubPos'),
    orders: t('navSubOrders'),
    shipping: t('navSubShipping'),
    quotations: t('navSubQuotations'),
    products: t('navSubProducts'),
    inventory: t('navSubInventory'),
    customers: t('navSubCustomers'),
    inquiries: t('navSubContacts'),
    promotions: t('navSubPromotions'),
    purchasing: t('navSubPurchasing'),
    finance: t('navSubFinance'),
    staff: t('navSubEmployees'),
    reports: t('reportsSubtitle'),
    content: t('navSubPosts'),
    pages: t('navSubPages'),
    redirects: t('redirectsSubtitle'),
    categories: t('navSubCategories'),
    menus: t('menusSubtitle'),
    media: t('navSubMedia'),
    notifications: t('notificationsSubtitle'),
    audit: t('auditSubtitle'),
    roles: t('rolesSubtitle'),
    'ai-providers':
      locale === 'vi'
        ? 'Quản lý các nhà cung cấp AI và mô hình xử lý trên thiết bị'
        : 'Manage AI providers and on-device model capabilities',
    'infra-providers':
      locale === 'vi'
        ? 'Kết nối kho lưu trữ hình ảnh, tệp tin và dịch vụ tích hợp'
        : 'Configure media storage providers and external integrations',
    'company-config': t('navSubSettings'),
    languages: t('languagesSubtitle'),
  };
  const activeNavSubtitle = activeNavSubtitleMap[activeTab] ?? t('navSubDashboard');
  const activeRailGroup = railFlyout
    ? navGroups.find((g) => g.id === railFlyout.groupId) ?? null
    : null;
  const rawSeries =
    chartRange === '7d'
      ? (dashAnalytics?.series7d ?? [])
      : (dashAnalytics?.series30d ?? []);
  const maxSeriesRevenue = Math.max(1, ...rawSeries.map((pt) => pt.revenue));
  const chartData = rawSeries.map((pt) => ({
    label: pt.label,
    orders: pt.orders,
    revenue: pt.revenue,
    pct: pt.revenue > 0 ? Math.max(8, Math.round((pt.revenue / maxSeriesRevenue) * 100)) : 4,
  }));

  if (routeTab === null) {
    return <>{children}</>;
  }

  if (requiresWorkspaceSignIn) {
    const portalHref = authUser?.role === 'supplier' ? '/supplier' : '/portal';
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center p-4 text-slate-900 dark:text-slate-100">
        <AnimatePresence>
          {(authLoading || !splashMinDone) && (
            <AppLoadingScreen variant="splash" phase="workspace" />
          )}
        </AnimatePresence>
        <AppBackdrop grid />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/90 p-7 shadow-xl backdrop-blur-md dark:border-white/[0.08] dark:bg-[#11151d]/90"
        >
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandIcon size="md" />
              <span className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                {t('brand')}
              </span>
            </div>
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>

          <h1 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {isPortalOnlyRole
              ? locale === 'vi'
                ? 'Khu vực quản trị nội bộ'
                : 'Internal Admin Workspace'
              : locale === 'vi'
                ? 'Yêu cầu đăng nhập quản trị'
                : 'Workspace Sign-In Required'}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isPortalOnlyRole
              ? locale === 'vi'
                ? 'Tài khoản hiện tại chỉ áp dụng cho cổng đối tác/khách hàng. Vui lòng chuyển sang cổng phù hợp hoặc đăng xuất để đổi sang tài khoản quản trị.'
                : 'Your current account is scoped to the external portal. Open your portal below or sign out to switch to a staff or admin account.'
              : locale === 'vi'
                ? 'Hệ thống quản trị đã được bảo vệ bằng tài khoản. Vui lòng đăng nhập để truy cập dữ liệu vận hành, đơn hàng và cấu hình doanh nghiệp.'
                : 'This workspace is protected by account authentication. Sign in with an administrator or staff account to access operational data and settings.'}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            {isPortalOnlyRole ? (
              <>
                <button
                  type="button"
                  onClick={() => router.push(portalHref)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
                >
                  <LogIn className="h-4 w-4" />
                  {authUser?.role === 'supplier'
                    ? locale === 'vi'
                      ? 'Mở Cổng Nhà cung cấp'
                      : 'Open Supplier Portal'
                    : locale === 'vi'
                      ? 'Mở Cổng Khách hàng'
                      : 'Open Customer Portal'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void authLogout().then(() => router.push('/login'));
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                >
                  <LogOut className="h-4 w-4" />
                  {locale === 'vi' ? 'Đăng xuất & đổi tài khoản' : 'Sign out & switch account'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => router.push('/login')}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              >
                <LogIn className="h-4 w-4" />
                {locale === 'vi' ? 'Đăng nhập TM-Admin' : 'Sign in to TM-Admin'}
              </button>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-slate-200/70 pt-4 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
            <button
              type="button"
              onClick={() => router.push('/portal')}
              className="transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              {locale === 'vi' ? 'Cổng Khách hàng' : 'Customer Portal'}
            </button>
            <button
              type="button"
              onClick={() => router.push('/supplier')}
              className="transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              {locale === 'vi' ? 'Cổng Nhà cung cấp' : 'Supplier Portal'}
            </button>
          </div>

          <div className="mt-3 flex items-center justify-center gap-2.5 text-[11px] text-slate-400 dark:text-slate-500">
            <Link
              href="/privacy"
              className="underline-offset-4 transition-colors hover:text-slate-700 hover:underline dark:hover:text-slate-200"
            >
              {t('legalPrivacyTitle')}
            </Link>
            <span>·</span>
            <Link
              href="/terms"
              className="underline-offset-4 transition-colors hover:text-slate-700 hover:underline dark:hover:text-slate-200"
            >
              {t('legalTermsTitle')}
            </Link>
          </div>
        </motion.div>
        {children}
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh w-full overflow-hidden text-slate-900 dark:text-slate-100">
      <AnimatePresence>
        {(authLoading || !splashMinDone) && (
          <AppLoadingScreen variant="splash" phase="workspace" />
        )}
      </AnimatePresence>
      <AppBackdrop grid />

      {/* Desktop Left Sidebar — 3 Modes: Expanded (244px) | Rail (64px) | Hidden (0px) */}
      {sidebarMode !== 'hidden' && (
        <aside
          className={cn(
            'relative z-20 hidden h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-[var(--tm-hairline)] bg-white/75 backdrop-blur-md transition-[width] duration-200 dark:bg-[#0e1117]/80 lg:flex',
            sidebarMode === 'rail' ? 'w-[64px]' : 'w-[244px]'
          )}
        >
          <div
            className={cn(
              'flex h-14 shrink-0 items-center border-b border-slate-200/70 dark:border-white/[0.07]',
              sidebarMode === 'rail' ? 'justify-center px-2' : 'px-3.5'
            )}
          >
            <Link href="/" className="flex min-w-0 items-center gap-2.5" title={t('brand')}>
              <BrandIcon size="md" />
              {sidebarMode === 'expanded' && (
                <span className="font-display truncate text-[15px] font-medium tracking-tight text-slate-900 dark:text-white">
                  {t('brand')}
                </span>
              )}
            </Link>
          </div>

          {sidebarMode === 'expanded' ? (
            <>
              <AdminExpandedSidebarNav
                groups={navGroups}
                activeTab={activeTab}
                counts={{
                  notifications: unreadNotificationsCount,
                  orders: pendingOrdersCount,
                  inventory: lowStockCount,
                }}
              />

              <div className="shrink-0 border-t border-[var(--tm-hairline)] px-3 py-2.5">
                <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Link
                    href="/privacy"
                    className="underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
                  >
                    {t('legalPrivacyShort')}
                  </Link>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <Link
                    href="/terms"
                    className="underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
                  >
                    {t('legalTermsShort')}
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-between py-2.5">
              <nav
                className="flex flex-col items-center gap-1.5 overflow-y-auto px-1.5"
                aria-label={t('brand')}
              >
                <button
                  type="button"
                  onClick={() => setCmdOpen(true)}
                  title={`${t('cmdTitle')} (⌘K)`}
                  aria-label={t('cmdTitle')}
                  className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/70 text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <Search className="h-4 w-4" />
                </button>
                {navGroups.map((group) => {
                  const groupFlatItems = flattenNavGroupItems(group);
                  const GroupIcon = group.icon ?? groupFlatItems[0]?.icon ?? LayoutDashboard;
                  const groupHasActive = groupFlatItems.some((item) => item.id === activeTab);
                  const flyoutOpen = railFlyout?.groupId === group.id;
                  const estHeight = estimateRailFlyoutHeight(group);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      aria-label={group.label}
                      aria-expanded={flyoutOpen}
                      aria-haspopup="menu"
                      onMouseEnter={(e) => openRailFlyout(group.id, estHeight, e.currentTarget)}
                      onFocus={(e) => openRailFlyout(group.id, estHeight, e.currentTarget)}
                      onMouseLeave={scheduleCloseRailFlyout}
                      onClick={(e) => {
                        if (flyoutOpen) {
                          setRailFlyout(null);
                        } else {
                          openRailFlyout(group.id, estHeight, e.currentTarget);
                        }
                      }}
                      className={cn(
                        'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-md transition-colors',
                        groupHasActive || flyoutOpen
                          ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                          : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100'
                      )}
                    >
                      <GroupIcon className="h-4 w-4 shrink-0" />
                      {groupHasActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r bg-indigo-600 dark:bg-indigo-400"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <TooltipProvider delayDuration={150}>
                <div className="mt-2 flex w-full shrink-0 items-center justify-center gap-1 border-t border-[var(--tm-hairline)] px-1 pt-2.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href="/privacy"
                        aria-label={t('legalPrivacyTitle')}
                        className="flex h-7 w-[26px] items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 text-slate-500 transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">{t('legalPrivacyTitle')}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href="/terms"
                        aria-label={t('legalTermsTitle')}
                        className="flex h-7 w-[26px] items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 text-slate-500 transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                      >
                        <Scale className="h-3.5 w-3.5" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">{t('legalTermsTitle')}</TooltipContent>
                  </Tooltip>
                </div>
              </TooltipProvider>
            </div>
          )}
        </aside>
      )}

      {/* Desktop Rail Hover Flyout Popover (Portal to body; pure fixed outer wrapper with pl-2 hover bridge so unlayered .glass-panel never overrides position: fixed) */}
      {typeof document !== 'undefined' &&
        sidebarMode === 'rail' &&
        railFlyout &&
        activeRailGroup &&
        createPortal(
          <div
            role="menu"
            aria-label={activeRailGroup.label}
            onMouseEnter={cancelCloseRailFlyout}
            onMouseLeave={scheduleCloseRailFlyout}
            style={{ top: railFlyout.top, left: railFlyout.left }}
            className="fixed z-[110] hidden pl-2 lg:block"
          >
            <AdminRailFlyoutContent
              group={activeRailGroup}
              activeTab={activeTab}
              counts={{
                notifications: unreadNotificationsCount,
                orders: pendingOrdersCount,
                inventory: lowStockCount,
              }}
              onSelectItem={() => setRailFlyout(null)}
            />
          </div>,
          document.body
        )}

      {/* Mobile Navigation Bottom Sheet (< 1024px, 2-column grid + 1-hand bottom Back bar) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileMenuOpen && (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
                role="dialog"
                aria-modal="true"
                aria-label={t('mobileNavTitle')}
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setMobileMenuOpen(false)}
                  className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
                />
                <motion.div
                  initial={{ opacity: 0, y: 28 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 28 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 flex max-h-[82dvh] w-full flex-col rounded-t-2xl border-t border-[var(--tm-hairline-strong)] bg-white shadow-2xl dark:bg-[#10131a]"
                >
                  <div className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-white/15" />
                  <div className="flex shrink-0 items-center justify-between border-b border-[var(--tm-hairline)] px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="font-display truncate text-sm font-medium text-slate-900 dark:text-white">
                        {t('mobileNavTitle')}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {t('mobileNavSubtitle')}
                      </p>
                    </div>
                  </div>

                  <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
                    <AdminMobileNavContent
                      groups={navGroups}
                      activeTab={activeTab}
                      counts={{
                        notifications: unreadNotificationsCount,
                        orders: pendingOrdersCount,
                        inventory: lowStockCount,
                      }}
                      onSelectItem={() => setMobileMenuOpen(false)}
                    />

                    <div className="flex items-center justify-center gap-3 border-t border-[var(--tm-hairline)] pt-3 text-[11px] text-slate-500 dark:text-slate-400">
                      <Link
                        href="/privacy"
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{t('legalPrivacyTitle')}</span>
                      </Link>
                      <span aria-hidden="true" className="opacity-50">
                        ·
                      </span>
                      <Link
                        href="/terms"
                        onClick={() => setMobileMenuOpen(false)}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white"
                      >
                        <Scale className="h-3.5 w-3.5" />
                        <span>{t('legalTermsTitle')}</span>
                      </Link>
                    </div>
                  </nav>

                  <footer
                    className={cn(
                      'flex shrink-0 items-center justify-between gap-2 border-t border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 px-3 py-2.5 pb-safe',
                      isRightHand ? 'flex-row-reverse' : 'flex-row'
                    )}
                  >
                    <Button
                      variant="outline"
                      size="md"
                      onClick={() => setMobileMenuOpen(false)}
                      className="gap-1.5"
                    >
                      {isRightHand ? (
                        <>
                          <span>{t('mobileBackBtn')}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          <ArrowLeft className="h-3.5 w-3.5" />
                          <span>{t('mobileBackBtn')}</span>
                        </>
                      )}
                    </Button>

                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          router.push('/login');
                        }}
                        className="gap-1.5"
                      >
                        <User className="h-3.5 w-3.5" />
                        <span className="max-w-[92px] truncate">
                          {isAuthSignedIn && authUser
                            ? authUser.displayName
                            : t('accountMenuLabel')}
                        </span>
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setQuickSettingsOpen(true);
                        }}
                        aria-label={t('quickSettingsTitle')}
                      >
                        <SlidersHorizontal />
                      </Button>
                    </div>
                  </footer>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Main Column */}
      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Glass Header (h-14, 2-line page identity, no mobile top-left hamburger) */}
        <header className="tm-chrome-glass sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 dark:border-white/[0.07] sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <TooltipProvider delayDuration={180}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={cycleSidebarMode}
                    aria-label={
                      sidebarMode === 'expanded'
                        ? t('sidebarActionToRail')
                        : sidebarMode === 'rail'
                          ? t('sidebarActionToHidden')
                          : t('sidebarActionToExpanded')
                    }
                    className="hidden shrink-0 lg:inline-flex"
                  >
                    {sidebarMode === 'expanded' ? (
                      <PanelLeftClose />
                    ) : sidebarMode === 'rail' ? (
                      <PanelLeftDashed />
                    ) : (
                      <PanelLeftOpen />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start">
                  {sidebarMode === 'expanded'
                    ? t('sidebarActionToRail')
                    : sidebarMode === 'rail'
                      ? t('sidebarActionToHidden')
                      : t('sidebarActionToExpanded')}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                {activeBreadcrumb && (
                  <span className="hidden min-w-0 items-center gap-1.5 truncate text-xs text-slate-400 dark:text-slate-500 md:inline-flex">
                    <span className="truncate">{activeBreadcrumb.groupLabel}</span>
                    {activeBreadcrumb.subGroupLabel && (
                      <>
                        <span aria-hidden="true">/</span>
                        <span className="truncate">{activeBreadcrumb.subGroupLabel}</span>
                      </>
                    )}
                    <span aria-hidden="true">/</span>
                  </span>
                )}
                <span className="font-display truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                  {activeNavLabel}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {activeNavSubtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Global Command Palette Trigger (Ctrl/Cmd + K) */}
            <Button
              variant="outline"
              size="md"
              onClick={() => setCmdOpen(true)}
              aria-label={t('cmdTitle')}
              className="!w-8 !px-0 text-slate-500 md:!w-auto md:!px-2.5 dark:text-slate-400"
            >
              <Search />
              <span className="hidden md:inline">{t('cmdTriggerLabel')}</span>
              <kbd className="hidden rounded border border-slate-200/90 bg-slate-100/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400 md:inline">
                ⌘K
              </kbd>
            </Button>

            {/* Notification Bell Slideover Trigger */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setNotiSlideoverOpen(true)}
              aria-label={t('navNotifications')}
              className="relative"
            >
              <Bell />
              {unreadNotificationsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white dark:bg-indigo-400 dark:ring-[#0e1117]"
                />
              )}
            </Button>

            {/* Quick Settings & Appearance Slideover Trigger (with connection status dot) */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setQuickSettingsOpen(true)}
              title={t('quickSettingsBtn')}
              aria-label={t('quickSettingsTitle')}
              className="relative"
            >
              <SlidersHorizontal />
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-1.5 bottom-1.5 h-1.5 w-1.5 rounded-full ring-2 ring-white dark:ring-[#0e1117]',
                  dbConnected ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
            </Button>

            {/* Account Avatar Trigger (Outermost Right, rounded-full with active indicator) */}
            <DropdownMenu
              actions={
                isAuthSignedIn && authUser
                  ? [
                      {
                        id: 'account-switch',
                        label: `${authUser.displayName} (${authUser.email})`,
                        icon: User,
                        onSelect: () => router.push('/login'),
                      },
                      {
                        id: 'account-logout',
                        label: t('accountSignOutAction'),
                        icon: LogOut,
                        tone: 'danger',
                        onSelect: () => {
                          void authLogout().then(() => showToast(t('toastSignedOut')));
                        },
                      },
                    ]
                  : [
                      {
                        id: 'account-login',
                        label: t('accountSignInAction'),
                        icon: LogIn,
                        onSelect: () => router.push('/login'),
                      },
                    ]
              }
              sheetTitle={t('accountMenuLabel')}
              widthClass="w-56"
              trigger={({ toggle }) => (
                <Button
                  variant="outline"
                  size="icon"
                  onClick={toggle}
                  title={isAuthSignedIn && authUser ? authUser.displayName : t('accountMenuLabel')}
                  aria-label={t('accountMenuLabel')}
                  className="relative !rounded-full"
                >
                  {isAuthSignedIn && authUser ? (
                    <>
                      <span className="font-display text-[11px] text-indigo-600 dark:text-indigo-400">
                        {authUser.displayName.slice(0, 2).toUpperCase()}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1117]"
                      />
                    </>
                  ) : (
                    <User />
                  )}
                </Button>
              )}
            />
          </div>
        </header>

        {/* Scrollable Content Viewport (zero horizontal overflow) */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        {/* TAB 1: OVERVIEW */}
        {isTabDisabledByModule ? (
          <Page title={t('modDisabledPageTitle')} subtitle={t('modDisabledPageDesc')}>
            <BentoGrid>
              <BentoCard span={12} solid bodyClassName="flex flex-col items-start gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {t('modDisabledPageDesc')}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveTab('dashboard')}
                    className="h-8 rounded-md font-normal"
                  >
                    {t('modDisabledGoOverview')}
                  </Button>
                  {isAdminRole && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setActiveTab('company-config')}
                      className="h-8 rounded-md font-normal"
                    >
                      {t('modDisabledOpenSettings')}
                    </Button>
                  )}
                </div>
              </BentoCard>
            </BentoGrid>
          </Page>
        ) : (
        <>
        {activeTab === 'dashboard' && (
          <Page
            title={t('overviewTitle')}
            subtitle={t('overviewSubtitle')}
            actions={dashboardActions}
          >
            <BentoGrid>
              <BentoCard span={3} spanSm={3} blur>
                <div className="pt-3.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiRevenue')}</p>
                  <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyWithConfig(totalRevenue, configForm)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    {t('kpiRevenueDelta')}
                  </p>
                </div>
              </BentoCard>

              <BentoCard span={3} spanSm={3} blur>
                <div className="pt-3.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiOrders')}</p>
                  <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {completedOrdersCount} / {orders.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('kpiOrdersDelta')}
                  </p>
                </div>
              </BentoCard>

              <BentoCard span={3} spanSm={3} blur>
                <div className="pt-3.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiPosts')}</p>
                  <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {posts.filter((p) => p.status === 'published').length} / {posts.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('kpiPostsSub')}
                  </p>
                </div>
              </BentoCard>

              <BentoCard span={3} spanSm={3} blur>
                <div className="pt-3.5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiLanguages')}</p>
                  <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {enabledLanguages.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t('kpiLanguagesSub')}: {translationCoveragePct}%
                  </p>
                </div>
              </BentoCard>

              <BentoCard
                span={8}
                spanSm={6}
                title={t('chartTitle')}
                subtitle={t('chartSubtitle')}
                action={
                  <div className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setChartRange('7d')}
                      className={cn(
                        'h-6 rounded-md px-2 text-[11px] font-medium transition-colors',
                        chartRange === '7d'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {t('range7d')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartRange('30d')}
                      className={cn(
                        'h-6 rounded-md px-2 text-[11px] font-medium transition-colors',
                        chartRange === '30d'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {t('range30d')}
                    </button>
                  </div>
                }
              >
                <div className="mt-3 flex h-44 items-end gap-2.5 sm:gap-4">
                  {chartData.length === 0 ? (
                    <div className="flex h-full w-full items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                      {t('dashAnalyticsRealBadge')}
                    </div>
                  ) : (
                    chartData.map((bar) => (
                      <div
                        key={bar.label}
                        className="flex flex-1 flex-col items-center gap-2"
                        title={`${bar.label}: ${formatVnd(bar.revenue, locale)}`}
                      >
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {bar.orders}
                        </span>
                        <div className="flex h-32 w-full items-end rounded-md bg-slate-200/60 p-1 dark:bg-white/[0.04]">
                          <div
                            style={{ height: `${bar.pct}%` }}
                            className="w-full rounded-sm bg-indigo-600/85 transition-all duration-200 dark:bg-indigo-500/80"
                          />
                        </div>
                        <span className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                          {bar.label}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </BentoCard>

              <BentoCard
                span={4}
                spanSm={6}
                title={t('opsTitle')}
                subtitle={t('opsSubtitle')}
              >
                <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      {t('opsPendingOrders')}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {pendingOrdersCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shipping')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      {t('dashOpsActiveShipments')}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-sky-600 dark:text-sky-400">
                      {dashAnalytics?.summary.activeShipments ?? 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{t('opsLowStock')}</span>
                    <span className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                      {lowStockCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('finance')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      {t('dashOpsNetCashflow30d')}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatVnd(dashAnalytics?.summary.netCashflow30d ?? 0, locale)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('finance')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      {t('dashOpsReceivables')}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                      {formatVnd(dashAnalytics?.summary.receivablesTotal ?? 0, locale)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      {t('opsMissingTranslations')}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                      {missingTranslationsCount}
                    </span>
                  </button>
                </div>
              </BentoCard>

              <BentoCard
                span={12}
                spanSm={6}
                solid
                title={t('recentPostsTitle')}
                subtitle={t('recentPostsSubtitle')}
                action={
                  <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  >
                    {t('viewAll')}
                  </button>
                }
                flush
              >
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {posts.slice(0, 4).map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        setActiveTab('content');
                        setPostPreviewRequest({ post, seq: Date.now() });
                      }}
                      className="flex min-h-[54px] w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-white/[0.025]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
                          {resolveLocalized(post.title, locale, defaultContentLocale)}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{post.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className={statusMeta[post.status].color}>
                            {statusMeta[post.status].text}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">
                            {enabledLanguages
                              .filter((l) => post.title[l.code]?.trim())
                              .map((l) => l.code.toUpperCase())
                              .join(' / ')}
                          </span>
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {post.updatedAt}
                      </span>
                    </button>
                  ))}
                </div>
              </BentoCard>
            </BentoGrid>
          </Page>
        )}

        {/* TAB: POS COUNTER SALES */}
        {activeTab === 'pos' && (
          <PosView
            products={products}
            setProducts={setProducts}
            categories={categories}
            customers={customers}
            setOrders={setOrders}
            setFinanceTxs={setFinanceTxs}
            companyBrandName={companyForm.brandName}
            companyAddress={companyForm.address}
            companyPhone={companyForm.phone}
            configForm={configForm}
            promotions={promotions}
            onRedeemPromotion={(promo) => {
              const nextUsed = promo.usedCount + 1;
              setPromotions((prev) =>
                prev.map((p) => (p.id === promo.id ? { ...p, usedCount: nextUsed } : p))
              );
              if (dbConnected) {
                void apiFetch(`/api/promotions/${encodeURIComponent(promo.id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ usedCount: nextUsed }),
                });
              }
            }}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: ORDERS */}
        {activeTab === 'orders' && (
          <OrdersView
            orders={orders}
            setOrders={setOrders}
            products={products}
            setProducts={setProducts}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: SHIPPING */}
        {activeTab === 'shipping' && (
          <ShippingView orders={orders} showToast={showToast} />
        )}

        {/* TAB: QUOTATIONS */}
        {activeTab === 'quotations' && (
          <QuotationsView
            quotations={quotations}
            setQuotations={setQuotations}
            customers={customers}
            products={products}
            setProducts={setProducts}
            setOrders={setOrders}
            showToast={showToast}
          />
        )}

        {/* TAB: PRODUCTS & INVENTORY */}
        {activeTab === 'products' && (
          <ProductsView
            products={products}
            setProducts={setProducts}
            categories={categories}
            defaultEditor={configForm.defaultEditor}
            allowEditorSwitch={configForm.allowEditorSwitch}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: WAREHOUSES & STOCK LEDGER */}
        {activeTab === 'inventory' && (
          <InventoryView
            warehouses={warehouses}
            setWarehouses={setWarehouses}
            movements={stockMovements}
            setMovements={setStockMovements}
            products={products}
            setProducts={setProducts}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('products', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: CUSTOMERS */}
        {activeTab === 'customers' && (
          <CustomersView
            customers={customers}
            setCustomers={setCustomers}
            customerSegments={customerSegments}
            setCustomerSegments={setCustomerSegments}
            orders={orders}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: CUSTOMER & WHOLESALE INQUIRIES */}
        {activeTab === 'inquiries' && (
          <InquiriesView
            inquiries={inquiries}
            setInquiries={setInquiries}
            staff={staff}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('orders', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: PROMOTIONS & VOUCHERS */}
        {activeTab === 'promotions' && (
          <PromotionsView
            promotions={promotions}
            setPromotions={setPromotions}
            configForm={configForm}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('orders', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: PURCHASING & SUPPLIERS */}
        {activeTab === 'purchasing' && (
          <PurchasingView
            purchaseOrders={purchaseOrders}
            setPurchaseOrders={setPurchaseOrders}
            suppliers={suppliers}
            setSuppliers={setSuppliers}
            products={products}
            setProducts={setProducts}
            warehouses={warehouses}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: FINANCE & CASHFLOW */}
        {activeTab === 'finance' && (
          <FinanceView
            transactions={financeTxs}
            setTransactions={setFinanceTxs}
            orders={orders}
            setOrders={setOrders}
            suppliers={suppliers}
            setSuppliers={setSuppliers}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: STAFF (HR) */}
        {activeTab === 'staff' && (
          <StaffView
            staff={staff}
            setStaff={setStaff}
            warehouses={warehouses}
            setTransactions={setFinanceTxs}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: REPORTS & ANALYTICS */}
        {activeTab === 'reports' && (
          <ReportsView
            orders={orders}
            products={products}
            financeTxs={financeTxs}
            customers={customers}
            staff={staff}
            stockMovements={stockMovements}
            configForm={configForm}
            showToast={showToast}
          />
        )}

        {/* TAB: NOTIFICATIONS & ACTIVITY */}
        {activeTab === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            setNotifications={setNotifications}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: ACTIVITY & AUDIT LOG */}
        {activeTab === 'audit' && (
          <AuditLogView logs={auditLogs} showToast={showToast} />
        )}

        {/* TAB: ROLES & PERMISSIONS */}
        {activeTab === 'roles' && (
          <RolesView
            roles={roles}
            setRoles={setRoles}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('settings', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: CATEGORIES */}
        {activeTab === 'categories' && (
          <CategoriesView
            categories={categories}
            setCategories={setCategories}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: NAVIGATION MENUS */}
        {activeTab === 'menus' && (
          <MenusView
            menus={menus}
            setMenus={setMenus}
            staticPages={staticPages}
            posts={posts}
            categories={categories}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode) =>
              recordAudit('menus', action, summary, targetCode)
            }
          />
        )}

        {/* TAB: STATIC PAGES & SEO */}
        {activeTab === 'pages' && (
          <PagesView
            pages={staticPages}
            setPages={setStaticPages}
            defaultEditor={configForm.defaultEditor}
            allowEditorSwitch={configForm.allowEditorSwitch}
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('content', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: SEO REDIRECTS */}
        {activeTab === 'redirects' && (
          <RedirectsView
            dbConnected={dbConnected}
            showToast={showToast}
            onRecordAudit={(action, summary, targetCode, severity) =>
              recordAudit('content', action, summary, targetCode, severity)
            }
          />
        )}

        {/* TAB: MEDIA LIBRARY */}
        {activeTab === 'media' && (
          <MediaView
            assets={mediaAssets}
            setAssets={setMediaAssets}
            dbConnected={dbConnected}
            showToast={showToast}
            onOpenProviders={() => setActiveTab('infra-providers')}
          />
        )}

        {/* TAB: CONTENT & MULTI-LANGUAGE DUAL EDITOR */}
        {activeTab === 'content' && (
          <PostsView
            posts={posts}
            setPosts={setPosts}
            categories={categories}
            defaultEditor={configForm.defaultEditor}
            allowEditorSwitch={configForm.allowEditorSwitch}
            authorName={authUser?.displayName?.trim() || 'Minh Tuấn'}
            dbConnected={dbConnected}
            isLoadingList={isLoadingList}
            onRefresh={triggerPostsRefresh}
            createSignal={postCreateSignal}
            previewRequest={postPreviewRequest}
            onRecordAudit={recordAudit}
            showToast={showToast}
          />
        )}

        {/* TAB 3: COMPANY & SYSTEM SETTINGS */}
        {activeTab === 'company-config' && (
          <SettingsView
            companyForm={companyForm}
            setCompanyForm={setCompanyForm}
            configForm={configForm}
            setConfigForm={setConfigForm}
            onSave={handleSaveSettings}
            onOpenLanguagesTab={() => setActiveTab('languages')}
            onModulesChanged={(nextMap) => setEnabledModulesMap(nextMap)}
            showToast={showToast}
          />
        )}

        {/* TAB: AI PROVIDERS MANAGEMENT */}
        {activeTab === 'ai-providers' && (
          <ProvidersView group="ai" showToast={showToast} />
        )}

        {/* TAB: STORAGE, GOOGLE & INFRA PROVIDERS */}
        {activeTab === 'infra-providers' && (
          <ProvidersView group="infra" showToast={showToast} />
        )}

        {/* TAB 4: DYNAMIC MULTI-LANGUAGE MANAGEMENT */}
        {activeTab === 'languages' && (
          <Page
            title={t('languagesTitle')}
            subtitle={t('languagesSubtitle')}
            actions={languageActions}
          >
            <BentoGrid>
              <BentoCard
                span={12}
                spanSm={6}
                solid
                title={t('langListTitle')}
                subtitle={t('langListSubtitle')}
                flush
              >
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400">
                        <th className="px-4 py-2.5 font-medium">{t('langColName')}</th>
                        <th className="px-4 py-2.5 font-medium">{t('langColCode')}</th>
                        <th className="px-4 py-2.5 font-medium">{t('langColCoverage')}</th>
                        <th className="px-4 py-2.5 font-medium">{t('langColRole')}</th>
                        <th className="px-4 py-2.5 font-medium">{t('langColState')}</th>
                        <th className="w-12 px-4 py-2.5 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                      {contentLanguages.map((lang) => {
                        const translatedCount = posts.filter((p) =>
                          p.title[lang.code]?.trim()
                        ).length;
                        const pct =
                          posts.length > 0 ? Math.round((translatedCount / posts.length) * 100) : 0;

                        const langRowActions: PageAction[] = [
                          {
                            id: 'set-default',
                            label: t('langSetDefault'),
                            icon: Star,
                            disabled: lang.isDefault,
                            onSelect: () => {
                              setDefaultContentLanguage(lang.code);
                              showToast(t('toastUpdatedDefaultLang'));
                            },
                          },
                          {
                            id: 'toggle-enabled',
                            label: lang.enabled ? t('langDisable') : t('langEnable'),
                            icon: Globe,
                            disabled: lang.isDefault,
                            onSelect: () => {
                              toggleContentLanguage(lang.code);
                              showToast(t('toastToggledLang'));
                            },
                          },
                        ];

                        return (
                          <tr
                            key={lang.code}
                            className="h-12 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.025]"
                          >
                            <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                              <span>{lang.nativeName}</span>
                              <span className="ml-2 text-xs font-normal text-slate-400">
                                {lang.name}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                              {lang.code}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                              {translatedCount}/{posts.length} ({pct}%)
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                              <StatusBadge
                                label={lang.isDefault ? t('langRoleDefault') : t('langRoleSecondary')}
                                tone={lang.isDefault ? 'accent' : 'neutral'}
                              />
                            </td>
                            <td className="px-4 py-2.5 text-xs">
                              <StatusBadge
                                label={lang.enabled ? t('langStateActive') : t('langStateDisabled')}
                                tone={lang.enabled ? 'success' : 'neutral'}
                                dot
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <RowActions
                                actions={langRowActions}
                                label={t('rowActionsLabel')}
                                sheetTitle={lang.nativeName}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </BentoCard>
            </BentoGrid>
          </Page>
        )}
        </>
        )}
        </div>
      </div>

      {/* One-Hand Mobile Bottom Bar (< 1024px) — Nav Cluster (Menu + Top 3 Tabs) + Page Actions */}
      <nav
        aria-label={t('mobileNavTitle')}
        className={cn(
          'tm-chrome-glass fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-[var(--tm-hairline-strong)] px-2 pt-1.5 pb-safe lg:hidden',
          isRightHand ? 'flex-row-reverse' : 'flex-row'
        )}
      >
        <div
          className={cn(
            'flex min-w-0 items-center gap-0.5',
            isRightHand ? 'flex-row-reverse' : 'flex-row'
          )}
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={t('openMenu')}
            className="flex h-11 min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-md px-1.5 text-[10px] font-normal text-slate-600 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('mobileMenuBtn')}</span>
          </button>

          {mobileQuickTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <Link
                key={tab.id}
                href={getPathForTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-11 min-w-[54px] max-w-[74px] flex-col items-center justify-center gap-0.5 rounded-md px-1.5 text-[10px] font-normal transition-colors',
                  active
                    ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="w-full truncate text-center">{tab.label}</span>
              </Link>
            );
          })}
        </div>

        {mobileBarActions.length === 1 && (
          <div className="flex shrink-0 items-center">
            {(() => {
              const single = mobileBarActions[0];
              const Icon = single.icon;
              return (
                <Button
                  size="md"
                  variant={
                    single.tone === 'danger'
                      ? 'destructive'
                      : single.tone === 'neutral'
                        ? 'outline'
                        : 'default'
                  }
                  disabled={single.disabled}
                  onClick={single.onSelect}
                  className="max-w-[136px] shrink-0"
                >
                  {Icon && <Icon />}
                  <span className="truncate">{single.label}</span>
                </Button>
              );
            })()}
          </div>
        )}

        {mobileBarActions.length > 1 && (
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="default"
              size="md"
              onClick={() => setMobileOverflowOpen(true)}
              aria-label={t('pageActions')}
              className="shrink-0 gap-1"
            >
              <MoreHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">{t('pageActions')}</span>
            </Button>
          </div>
        )}
      </nav>

      <BottomActionSheet
        open={mobileOverflowOpen}
        onClose={() => setMobileOverflowOpen(false)}
        title={t('pageActions')}
        actions={mobileBarActions}
      />



      {/* ADD LANGUAGE SLIDEOVER */}
      <ResponsiveSlideover
        open={addLangSlideoverOpen}
        onClose={() => setAddLangSlideoverOpen(false)}
        title={t('langQuickAddTitle')}
        description={t('langQuickAddSubtitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="md" onClick={() => setAddLangSlideoverOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              size="md"
              disabled={!newLangCode.trim()}
              onClick={() => handleAddCustomLanguage()}
            >
              {t('langAddBtn')}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-2">
            {PRESET_EXTRA_LANGUAGES.map((preset) => {
              const exists = contentLanguages.some((l) => l.code === preset.code);
              return (
                <button
                  key={preset.code}
                  type="button"
                  disabled={exists}
                  onClick={() => handleAddCustomLanguage(preset)}
                  className="flex h-10 items-center justify-between rounded-md border border-slate-200/90 px-3 text-left text-xs transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-white/10 dark:hover:bg-white/[0.04]"
                >
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {preset.nativeName}
                    </span>
                    <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                      {preset.name}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                    {exists ? '✓' : `+ ${preset.code}`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('langCustomCode')}
              </span>
              <AppInput
                type="text"
                value={newLangCode}
                onChange={(e) => setNewLangCode(e.target.value)}
                placeholder="th, id, es..."
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('langCustomName')}
              </span>
              <AppInput
                type="text"
                value={newLangName}
                onChange={(e) => setNewLangName(e.target.value)}
                placeholder="Tiếng Thái / Español..."
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
        </div>
      </ResponsiveSlideover>



      {/* QUICK NOTIFICATIONS BELL SLIDEOVER */}
      <ResponsiveSlideover
        open={notiSlideoverOpen}
        onClose={() => setNotiSlideoverOpen(false)}
        title={t('notificationsTitle')}
        description={
          unreadNotificationsCount > 0
            ? `${unreadNotificationsCount} ${t('notiUnreadOnly').toLowerCase()}`
            : t('notificationsSubtitle')
        }
        size="sm"
        footer={
          <>
            {unreadNotificationsCount > 0 && (
              <Button
                variant="outline"
                size="md"
                onClick={() => void handleMarkAllNotificationsRead()}
              >
                {t('actionMarkAllRead')}
              </Button>
            )}
            <Button
              size="md"
              onClick={() => {
                setNotiSlideoverOpen(false);
                setActiveTab('notifications');
              }}
            >
              {t('viewAll')}
            </Button>
          </>
        }
      >
        {notifications.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('notiEmpty')}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {notifications.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleToggleNotificationRead(item)}
                className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    item.read
                      ? 'bg-slate-300 dark:bg-slate-700'
                      : item.severity === 'warning'
                        ? 'bg-amber-500'
                        : item.severity === 'success'
                          ? 'bg-emerald-500'
                          : 'bg-indigo-500'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'text-xs font-medium',
                      item.read
                        ? 'text-slate-600 dark:text-slate-400'
                        : 'text-slate-900 dark:text-slate-100'
                    )}
                  >
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {item.message}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                    {item.actor} · {item.createdAt}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </ResponsiveSlideover>

      {/* QUICK SETTINGS & APPEARANCE SLIDEOVER */}
      {quickSettingsOpen && (
        <QuickSettingsSlideover
          open={quickSettingsOpen}
          onClose={() => setQuickSettingsOpen(false)}
          onOpenLanguages={() => setActiveTab('languages')}
          onReloadData={() => loadFromServer(true)}
          showToast={showToast}
        />
      )}

      {/* GLOBAL COMMAND PALETTE (Ctrl/Cmd + K) */}
      {cmdOpen && (
        <CommandPalette
          open={cmdOpen}
          onClose={() => setCmdOpen(false)}
          sidebarHidden={sidebarMode === 'hidden'}
          items={
            [
              {
                id: 'quick-sidebar-mode',
                group: 'quick',
                label:
                  sidebarMode === 'hidden'
                    ? t('sidebarActionToExpanded')
                    : sidebarMode === 'expanded'
                      ? t('sidebarActionToRail')
                      : t('sidebarActionToHidden'),
                subtitle: t('sidebarCycleHint'),
                icon:
                  sidebarMode === 'hidden'
                    ? PanelLeftOpen
                    : sidebarMode === 'expanded'
                      ? PanelLeftClose
                      : PanelLeftDashed,
                keywords:
                  'sidebar menu thanh ben thu gon an hien navigation layout ctrl b',
                onSelect: () => cycleSidebarMode(),
              },
              {
                id: 'quick-pos',
                group: 'quick',
                label: t('navPos'),
                subtitle: t('posSubtitle'),
                icon: Store,
                keywords: 'pos ban hang tai quay thanh toan',
                onSelect: () => setActiveTab('pos'),
              },
              {
                id: 'quick-new-post',
                group: 'quick',
                label: t('actionCreatePost'),
                subtitle: t('navContent'),
                icon: Plus,
                keywords: 'article post viet bai moi',
                onSelect: () => {
                  setActiveTab('content');
                  setPostCreateSignal((n) => n + 1);
                },
              },
              {
                id: 'quick-appearance',
                group: 'quick',
                label: t('quickSettingsTitle'),
                subtitle: t('quickSettingsDesc'),
                icon: SlidersHorizontal,
                keywords:
                  'dark light theme appearance accent cache cai dat nhanh giao dien sang toi xoa cache',
                onSelect: () => setQuickSettingsOpen(true),
              },
              {
                id: 'quick-lang',
                group: 'quick',
                label:
                  locale === 'vi' ? 'Switch to English (EN)' : 'Chuyển sang Tiếng Việt (VI)',
                icon: Globe,
                keywords: 'language ngon ngu vi en',
                onSelect: () => setLocale(locale === 'vi' ? 'en' : 'vi'),
              },
              ...navGroups.flatMap((group) => [
                ...group.items.map(
                  (nav): CommandItem => ({
                    id: `nav-${nav.id}`,
                    group: 'nav',
                    label: nav.label,
                    subtitle: activeNavSubtitleMap[nav.id],
                    badge: group.label,
                    active: activeTab === nav.id,
                    icon: nav.icon,
                    keywords: `${nav.id} ${getPathForTab(nav.id)} ${group.label} ${activeNavSubtitleMap[nav.id] ?? ''}`,
                    onSelect: () => setActiveTab(nav.id),
                  })
                ),
                ...(group.subGroups ?? []).flatMap((sub) =>
                  sub.items.map(
                    (nav): CommandItem => ({
                      id: `nav-${nav.id}`,
                      group: 'nav',
                      label: nav.label,
                      subtitle: activeNavSubtitleMap[nav.id],
                      badge: `${group.label} · ${sub.label}`,
                      active: activeTab === nav.id,
                      icon: nav.icon,
                      keywords: `${nav.id} ${getPathForTab(nav.id)} ${group.label} ${sub.label} ${activeNavSubtitleMap[nav.id] ?? ''}`,
                      onSelect: () => setActiveTab(nav.id),
                    })
                  )
                ),
              ]),
              {
                id: 'legal-privacy',
                group: 'legal',
                label: t('legalPrivacyTitle'),
                subtitle: t('legalPrivacyDesc'),
                badge: t('legalPrivacyShort'),
                icon: ShieldCheck,
                keywords:
                  'privacy policy chinh sach bao mat quyen rieng tu google oauth du lieu /privacy',
                onSelect: () => router.push('/privacy'),
              },
              {
                id: 'legal-terms',
                group: 'legal',
                label: t('legalTermsTitle'),
                subtitle: t('legalTermsDesc'),
                badge: t('legalTermsShort'),
                icon: Scale,
                keywords:
                  'terms of service dieu khoan su dung phap ly legal quy dinh /terms',
                onSelect: () => router.push('/terms'),
              },
              ...orders.slice(0, 6).map(
                (o): CommandItem => ({
                  id: `ord-${o.id}`,
                  group: 'record',
                  label: `${o.orderCode} · ${o.customerName}`,
                  subtitle: formatMoneyWithConfig(o.total, configForm),
                  icon: ShoppingBag,
                  keywords: `${o.orderCode} ${o.customerName} ${o.customerPhone}`,
                  onSelect: () => setActiveTab('orders'),
                })
              ),
              ...products.slice(0, 8).map(
                (p): CommandItem => ({
                  id: `prod-${p.id}`,
                  group: 'record',
                  label: resolveLocalized(p.name, locale, defaultContentLocale),
                  subtitle: `${p.sku} · ${formatMoneyWithConfig(p.price, configForm)}`,
                  icon: Package,
                  keywords: `${p.sku} ${p.categoryName}`,
                  onSelect: () => setActiveTab('products'),
                })
              ),
              ...customers.slice(0, 6).map(
                (c): CommandItem => ({
                  id: `cust-${c.id}`,
                  group: 'record',
                  label: c.name,
                  subtitle: `${c.customerCode} · ${c.phone}`,
                  icon: Users,
                  keywords: `${c.customerCode} ${c.phone} ${c.email}`,
                  onSelect: () => setActiveTab('customers'),
                })
              ),
              ...posts.slice(0, 6).map(
                (p): CommandItem => ({
                  id: `post-${p.id}`,
                  group: 'record',
                  label: resolveLocalized(p.title, locale, defaultContentLocale),
                  subtitle: p.category,
                  icon: FileText,
                  keywords: `${p.category} ${p.author}`,
                  onSelect: () => {
                    setActiveTab('content');
                    setPostPreviewRequest({ post: p, seq: Date.now() });
                  },
                })
              ),
              ...staff.slice(0, 6).map(
                (s): CommandItem => ({
                  id: `stf-${s.id}`,
                  group: 'record',
                  label: s.fullName,
                  subtitle: `${s.staffCode} · ${s.department}`,
                  icon: Briefcase,
                  keywords: `${s.staffCode} ${s.department} ${s.position}`,
                  onSelect: () => setActiveTab('staff'),
                })
              ),
            ] satisfies CommandItem[]
          }
        />
      )}

      {/* Feedback Toast (Portaled above all Modals, Slideovers & Menus) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.16 }}
                className="fixed right-4 bottom-20 z-[200] flex max-w-md items-center gap-2 rounded-md border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-xs font-normal text-white shadow-2xl dark:border-white/15 dark:bg-white dark:text-slate-950 lg:bottom-6"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                <span className="leading-snug">{toastMessage}</span>
                <button
                  type="button"
                  onClick={() => setToastMessage(null)}
                  aria-label={t('close')}
                  className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-70 transition-opacity hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      {children}
    </div>
  );
}
