'use client';

import { apiFetch } from '@/lib/apiClient';
import { notifyClientDataInvalidated } from '@/lib/clientApiCache';
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
  BadgeDollarSign,
  ClipboardList,
  Compass,
  Cpu,
  Database,
  DatabaseZap,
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
  ScanLine,
  Search,
  Server,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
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
import { APP_VERSION } from '@/lib/appMeta';
import { resolveLocalized } from '@/lib/i18n/messages';
import {
  DEFAULT_SYSTEM_CONFIG,
  formatMoneyWithConfig,
  mergeSystemConfig,
  type SystemConfigData,
} from '@/lib/systemConfig';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { AppLoadingScreen } from '@/components/tm-ui/AppLoadingScreen';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { ProfileSecuritySlideover } from '@/components/auth/ProfileSecuritySlideover';
import { UserAvatar } from '@/components/auth/UserAvatar';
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
import { CodeScannerModal } from '@/components/tm-ui/CodeScannerModal';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MOBILE_CUSTOM_FOOTER_SLOT_ID, useMobileBar } from '@/components/tm-ui/MobileBarContext';
import { HeaderActions, Page } from '@/components/tm-ui/Page';
import { BottomActionSheet } from '@/components/tm-ui/ResponsiveModal';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import { ViewLoadingSkeleton } from '@/components/tm-ui/ViewLoadingSkeleton';
import {
  type AuditLogItem,
  type CategoryItem,
  type CustomerItem,
  type CustomerSegmentItem,
  type FinanceTxItem,
  type InquiryItem,
  type MediaAssetItem,
  type MenuGroupItem,
  type MenuNavItem,
  type NotificationItem,
  type OrderItem,
  type ProductItem,
  type PromotionItem,
  type PurchaseOrderItem,
  type QuotationItem,
  type RoleItem,
  type StaffItem,
  type StaticPageItem,
  type StockMovementItem,
  type SupplierItem,
  type WarehouseItem,
} from './types';
import type { CommandItem } from './CommandPalette';
import {
  useAdminRealtimeEvents,
  type RealtimeStockOutPayload,
  type RealtimeStockUpdatedPayload,
} from './useAdminRealtimeEvents';
import type { CompanyFormData } from './views/SettingsView';
import type { ContentPost } from './views/PostsView';
import { Button } from '@/components/ui/button';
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
  ROOT_ONLY_TABS,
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
const AdminNotificationsSlideover = dynamic(
  () => import('./AdminNotificationsSlideover').then((m) => m.AdminNotificationsSlideover),
  { ssr: false }
);

const DashboardView = dynamic(() => import('./views/DashboardView').then((m) => m.DashboardView), {
  ssr: false,
  loading: loadingView,
});
const LanguagesView = dynamic(() => import('./views/LanguagesView').then((m) => m.LanguagesView), {
  ssr: false,
  loading: loadingView,
});

const AuditLogView = dynamic(() => import('./views/AuditLogView').then((m) => m.AuditLogView), {
  ssr: false,
  loading: loadingView,
});
const CategoriesView = dynamic(
  () => import('./views/CategoriesView').then((m) => m.CategoriesView),
  { ssr: false, loading: loadingView }
);
const CustomersView = dynamic(() => import('./views/CustomersView').then((m) => m.CustomersView), {
  ssr: false,
  loading: loadingView,
});
const FinanceView = dynamic(() => import('./views/FinanceView').then((m) => m.FinanceView), {
  ssr: false,
  loading: loadingView,
});
const InquiriesView = dynamic(() => import('./views/InquiriesView').then((m) => m.InquiriesView), {
  ssr: false,
  loading: loadingView,
});
const InventoryView = dynamic(() => import('./views/InventoryView').then((m) => m.InventoryView), {
  ssr: false,
  loading: loadingView,
});
const MediaView = dynamic(() => import('./views/MediaView').then((m) => m.MediaView), {
  ssr: false,
  loading: loadingView,
});
const MenusView = dynamic(() => import('./views/MenusView').then((m) => m.MenusView), {
  ssr: false,
  loading: loadingView,
});
const NotificationsView = dynamic(
  () => import('./views/NotificationsView').then((m) => m.NotificationsView),
  { ssr: false, loading: loadingView }
);
const OrdersView = dynamic(() => import('./views/OrdersView').then((m) => m.OrdersView), {
  ssr: false,
  loading: loadingView,
});
const PagesView = dynamic(() => import('./views/PagesView').then((m) => m.PagesView), {
  ssr: false,
  loading: loadingView,
});
const PosView = dynamic(() => import('./views/PosView').then((m) => m.PosView), {
  ssr: false,
  loading: loadingView,
});
const PostsView = dynamic(() => import('./views/PostsView').then((m) => m.PostsView), {
  ssr: false,
  loading: loadingView,
});
const ProductsView = dynamic(() => import('./views/ProductsView').then((m) => m.ProductsView), {
  ssr: false,
  loading: loadingView,
});
const PricingView = dynamic(() => import('./views/PricingView').then((m) => m.PricingView), {
  ssr: false,
  loading: loadingView,
});
const AttributesView = dynamic(
  () => import('./views/AttributesView').then((m) => m.AttributesView),
  { ssr: false, loading: loadingView }
);
const OptionsView = dynamic(
  () => import('./views/OptionsView').then((m) => m.OptionsView),
  { ssr: false, loading: loadingView }
);
const DataCenterView = dynamic(
  () => import('./views/DataCenterView').then((m) => m.DataCenterView),
  { ssr: false, loading: loadingView }
);
const SeedStudioPanel = dynamic(
  () => import('./views/SeedStudioPanel').then((m) => m.SeedStudioPanel),
  { ssr: false, loading: loadingView }
);
const AiChatView = dynamic(
  () => import('./views/AiChatView').then((m) => m.AiChatView),
  { ssr: false, loading: loadingView }
);
const PromotionsView = dynamic(
  () => import('./views/PromotionsView').then((m) => m.PromotionsView),
  { ssr: false, loading: loadingView }
);
const PurchasingView = dynamic(
  () => import('./views/PurchasingView').then((m) => m.PurchasingView),
  { ssr: false, loading: loadingView }
);
const QuotationsView = dynamic(
  () => import('./views/QuotationsView').then((m) => m.QuotationsView),
  { ssr: false, loading: loadingView }
);
const RedirectsView = dynamic(() => import('./views/RedirectsView').then((m) => m.RedirectsView), {
  ssr: false,
  loading: loadingView,
});
const ReportsView = dynamic(() => import('./views/ReportsView').then((m) => m.ReportsView), {
  ssr: false,
  loading: loadingView,
});
const RolesView = dynamic(() => import('./views/RolesView').then((m) => m.RolesView), {
  ssr: false,
  loading: loadingView,
});
const SettingsView = dynamic(() => import('./views/SettingsView').then((m) => m.SettingsView), {
  ssr: false,
  loading: loadingView,
});
const ProvidersView = dynamic(() => import('./views/ProvidersView').then((m) => m.ProvidersView), {
  ssr: false,
  loading: loadingView,
});
const ShippingView = dynamic(() => import('./views/ShippingView').then((m) => m.ShippingView), {
  ssr: false,
  loading: loadingView,
});
const StaffView = dynamic(() => import('./views/StaffView').then((m) => m.StaffView), {
  ssr: false,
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
  pos: [
    '/api/products',
    '/api/categories',
    '/api/customers',
    '/api/promotions',
    '/api/orders',
    '/api/warehouses',
  ],
  orders: ['/api/orders', '/api/products'],
  shipping: ['/api/orders'],
  quotations: ['/api/quotations', '/api/customers', '/api/products', '/api/warehouses'],
  products: ['/api/products', '/api/categories'],
  pricing: ['/api/pricing/configs', '/api/products'],
  attributes: ['/api/attributes'],
  options: ['/api/options'],
  'data-center': ['/api/data/entities'],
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
  'product-categories': ['/api/categories'],
  'content-categories': ['/api/categories'],
  menus: ['/api/menus', '/api/pages', '/api/posts', '/api/categories'],
  pages: ['/api/pages'],
  redirects: [],
  media: ['/api/media'],
  content: ['/api/posts', '/api/categories'],
  'company-config': ['/api/settings'],
  'ai-chat': [],
  'ai-providers': [],
  'infra-providers': [],
  languages: ['/api/posts'],
  'seed-studio': [],
};

const TABLET_RAIL_MEDIA_QUERY = '(min-width: 768px) and (max-width: 1023px)';

function subscribeTabletRailViewport(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia(TABLET_RAIL_MEDIA_QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => mql.removeEventListener('change', onStoreChange);
}

function getTabletRailViewportSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(TABLET_RAIL_MEDIA_QUERY).matches;
}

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
    defaultContentLocale,
  } = useI18n();
  const { actions: mobileBarActions, pageMeta, hasCustomFooter } = useMobileBar();

  const isRootRole = isAuthSignedIn && authUser?.role === 'root';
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
  const isTabRestrictedByRoot = ROOT_ONLY_TABS.has(rawActiveTab) && !isRootRole;
  const isTabRestricted =
    isTabRestrictedByRoot ||
    (isStaffRole &&
      (STAFF_RESTRICTED_TABS.has(rawActiveTab) ||
        !canAccessAdminTab(rawActiveTab, authPermissions, isAdminRole)));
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

  // Redirect non-root or unauthorized staff users away from restricted routes
  useEffect(() => {
    if (!authLoading && routeTab && ROOT_ONLY_TABS.has(routeTab) && !isRootRole) {
      router.replace('/');
      return;
    }
    if (
      isStaffRole &&
      routeTab &&
      (STAFF_RESTRICTED_TABS.has(routeTab) ||
        !canAccessAdminTab(routeTab, authPermissions, isAdminRole))
    ) {
      router.replace('/');
    }
  }, [authLoading, authPermissions, isAdminRole, isRootRole, isStaffRole, routeTab, router]);

  const { appearance, cycleSidebarMode, updateAppearance } = useTheme();
  const sidebarMode = appearance.sidebarMode;
  const isTabletRailViewport = useSyncExternalStore(
    subscribeTabletRailViewport,
    getTabletRailViewportSnapshot,
    () => false
  );
  const effectiveSidebarMode =
    isTabletRailViewport && sidebarMode === 'expanded' ? 'rail' : sidebarMode;
  const handleSidebarToggle = useCallback(() => {
    if (isTabletRailViewport) {
      updateAppearance({
        sidebarMode: effectiveSidebarMode === 'rail' ? 'hidden' : 'expanded',
      });
      return;
    }
    cycleSidebarMode();
  }, [cycleSidebarMode, effectiveSidebarMode, isTabletRailViewport, updateAppearance]);
  const isRightHand = appearance.mobileHandMode === 'right';
  const [railFlyout, setRailFlyout] = useState<{
    groupId: string;
    top: number;
    left: number;
  } | null>(null);
  const railCloseTimerRef = useRef<number | null>(null);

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
    if (effectiveSidebarMode !== 'rail') {
      setRailFlyout(null);
    }
  }, [effectiveSidebarMode]);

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
  const [menuGroups, setMenuGroups] = useState<MenuGroupItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementItem[]>([]);
  const [staticPages, setStaticPages] = useState<StaticPageItem[]>([]);
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
  const [notiSlideoverOpen, setNotiSlideoverOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdInitialQuery, setCmdInitialQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [profileSecurityOpen, setProfileSecurityOpen] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [postCreateSignal, setPostCreateSignal] = useState(0);
  const [postPreviewRequest, setPostPreviewRequest] = useState<{
    post: ContentPost;
    seq: number;
  } | null>(null);

  // Company & Settings
  const [companyForm, setCompanyForm] = useState<CompanyFormData>({
    companyName: {
      vi: 'Công ty TNHH Giải pháp TM-Admin',
      en: 'TM-Admin Solutions Co., Ltd.',
    },
    brandName: 'TM-Admin',
    taxCode: '0316928471',
    email: 'contact@tm-admin.local',
    phone: '028 7300 8899',
    address: '214 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh',
    addresses: [],
    about: {
      vi: 'Hệ thống phân phối sản phẩm bán lẻ và giải pháp quản trị thương mại đa kênh.',
      en: 'Retail distribution and omnichannel commerce management solutions.',
    },
  });
  const [configForm, setConfigForm] = useState<SystemConfigData>(DEFAULT_SYSTEM_CONFIG);

  const [dbConnected, setDbConnected] = useState(false);

  const loadedEndpointsRef = useRef<Set<string>>(new Set());
  const inFlightEndpointsRef = useRef<Set<string>>(new Set());
  const requestGenerationRef = useRef(0);
  const [cacheTick, setCacheTick] = useState(0);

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
      const menusData = payloadByEndpoint['/api/menus'];
      if (menusData && Array.isArray(menusData.menuGroups)) {
        setMenuGroups(menusData.menuGroups as MenuGroupItem[]);
      }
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
      const reqGen = requestGenerationRef.current;
      const init: RequestInit | undefined = isAuthSignedIn ? { cache: 'no-store' } : undefined;

      try {
        const settled = await Promise.allSettled(
          targets.map((endpoint) => apiFetch(endpoint, init))
        );

        if (reqGen !== requestGenerationRef.current) {
          return { sawUnauthorized: false, payloadByEndpoint: {} };
        }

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
              if (obj && reqGen === requestGenerationRef.current) {
                loadedEndpointsRef.current.add(endpoint);
              }
              return [endpoint, obj] as const;
            } catch {
              return [endpoint, null] as const;
            }
          })
        );

        if (reqGen !== requestGenerationRef.current) {
          return { sawUnauthorized: false, payloadByEndpoint: {} };
        }

        setCacheTick((v) => v + 1);
        const payloadByEndpoint: Record<string, Record<string, unknown> | null> = {};
        for (const [endpoint, payload] of parsedEntries) {
          payloadByEndpoint[endpoint] = payload;
        }
        return { sawUnauthorized, payloadByEndpoint };
      } catch {
        return { sawUnauthorized: false, payloadByEndpoint: {} };
      } finally {
        if (reqGen === requestGenerationRef.current) {
          for (const ep of targets) inFlightEndpointsRef.current.delete(ep);
        }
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

  const invalidateAllDataCache = useCallback(() => {
    requestGenerationRef.current += 1;
    loadedEndpointsRef.current.clear();
    inFlightEndpointsRef.current.clear();
    notifyClientDataInvalidated();

    setPosts([]);
    setCategories([]);
    setProducts([]);
    setOrders([]);
    setQuotations([]);
    setCustomers([]);
    setCustomerSegments([]);
    setSuppliers([]);
    setPurchaseOrders([]);
    setFinanceTxs([]);
    setStaff([]);
    setNotifications([]);
    setMediaAssets([]);
    setMenus([]);
    setMenuGroups([]);
    setAuditLogs([]);
    setWarehouses([]);
    setStockMovements([]);
    setStaticPages([]);
    setPromotions([]);
    setRoles([]);
    setInquiries([]);

    setIsLoadingList(true);
    setCacheTick((v) => v + 1);
    const tabEndpoints = isTabDisabledByModule ? [] : TAB_ENDPOINTS[activeTab];
    void fetchEndpoints([...CORE_ENDPOINTS, ...tabEndpoints], { force: true });
  }, [activeTab, fetchEndpoints, isTabDisabledByModule]);

  const isEndpointLoading = useCallback(
    (endpoint: string) => {
      void cacheTick;
      if (authLoading) return true;
      if (requiresWorkspaceSignIn || !isAuthSignedIn) return false;
      if (isTabDisabledByModule) return false;
      return !loadedEndpointsRef.current.has(endpoint);
    },
    [authLoading, cacheTick, isAuthSignedIn, isTabDisabledByModule, requiresWorkspaceSignIn]
  );

  useEffect(() => {
    if (!isAuthSignedIn) {
      requestGenerationRef.current += 1;
      loadedEndpointsRef.current.clear();
      inFlightEndpointsRef.current.clear();
      setCacheTick((v) => v + 1);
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

  // Realtime SSE stream: syncs notifications, POS/catalog stock balances, orders, inquiries, and background job progress
  const sseState = useAdminRealtimeEvents({
    enabled: !authLoading && !requiresWorkspaceSignIn && isAuthSignedIn,
    onNotificationCreated: useCallback((incoming: NotificationItem) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
    }, []),
    onNotificationsReadAll: useCallback(() => {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    }, []),
    onStockUpdated: useCallback((payload: RealtimeStockUpdatedPayload) => {
      setProducts((prev) =>
        prev.map((prod) => {
          const matched =
            (payload.productId && prod.id === payload.productId) ||
            (payload.sku && prod.sku === payload.sku);
          if (!matched) return prod;
          const nextStock = Math.max(0, Number(payload.balanceAfter) || 0);
          const nextStatus =
            nextStock === 0 && prod.status === 'active'
              ? 'out_of_stock'
              : nextStock > 0 && prod.status === 'out_of_stock'
                ? 'active'
                : prod.status;
          return { ...prod, stock: nextStock, status: nextStatus };
        })
      );
    }, []),
    onStockOutOfStock: useCallback(
      (payload: RealtimeStockOutPayload) => {
        showToast(t('sseStockOutAlert').replace('{name}', payload.productName));
      },
      [showToast, t]
    ),
    onOrderEvent: useCallback(() => {
      if (loadedEndpointsRef.current.has('/api/orders')) {
        void fetchEndpoints(['/api/orders'], { force: true });
      }
    }, [fetchEndpoints]),
    onInquiryCreated: useCallback(() => {
      if (loadedEndpointsRef.current.has('/api/inquiries')) {
        void fetchEndpoints(['/api/inquiries'], { force: true });
      }
    }, [fetchEndpoints]),
  });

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
      id: 'sales',
      label: t('navSubOrdersFulfillment'),
      icon: ShoppingBag,
      items: [
        { id: 'pos', label: t('navPos'), icon: Store },
        { id: 'orders', label: t('navOrders'), icon: ShoppingBag },
        { id: 'quotations', label: t('navQuotations'), icon: ClipboardList },
        { id: 'shipping', label: t('navShipping'), icon: Truck },
      ],
    },
    {
      id: 'crm',
      label: t('navSubCrmPromotions'),
      icon: Users,
      items: [
        { id: 'customers', label: t('navCustomers'), icon: Users },
        { id: 'inquiries', label: t('navInquiries'), icon: MessageSquare },
        { id: 'promotions', label: t('navPromotions'), icon: Tag },
      ],
    },
    {
      id: 'supply',
      label: t('navDomainSupply'),
      icon: Package,
      items: [
        { id: 'products', label: t('navProducts'), icon: Package },
        { id: 'product-categories', label: t('navProductCategories'), icon: FolderTree },
        { id: 'pricing', label: t('navPricing'), icon: BadgeDollarSign },
        { id: 'attributes', label: t('navAttributes'), icon: Tag },
        { id: 'options', label: t('navOptions'), icon: SlidersHorizontal },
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
      items: [
        { id: 'ai-chat', label: t('navAiChat'), icon: Sparkles },
        { id: 'content', label: t('navContent'), icon: FileText },
        { id: 'pages', label: t('navPages'), icon: BookOpen },
        { id: 'content-categories', label: t('navContentCategories'), icon: FolderTree },
        { id: 'media', label: t('navMedia'), icon: ImageIcon },
        { id: 'menus', label: t('navMenus'), icon: Compass },
        { id: 'redirects', label: t('navRedirects'), icon: Link2 },
      ],
    },
    {
      id: 'system',
      label: t('navDomainSystem'),
      icon: Settings,
      items: [
        { id: 'data-center', label: t('navDataCenter'), icon: Database },
        { id: 'seed-studio', label: t('navSeedStudio'), icon: DatabaseZap },
        { id: 'roles', label: t('navRoles'), icon: ShieldCheck },
        { id: 'audit', label: t('navAudit'), icon: History },
        { id: 'company-config', label: t('navCompanyConfig'), icon: Building2 },
        { id: 'languages', label: t('navLanguages'), icon: Languages },
        { id: 'ai-providers', label: t('navAiProviders'), icon: Cpu },
        { id: 'infra-providers', label: t('navInfraProviders'), icon: Server },
      ],
    },
  ];

  const inventoryMode = configForm.inventory?.mode ?? 'full';

  const isNavItemVisibleByModuleAndStaff = (tab: NavTab) => {
    if (ROOT_ONLY_TABS.has(tab) && !isRootRole) return false;
    if (!isTabEnabledByModuleMap(tab, enabledModulesMap)) return false;
    if (inventoryMode === 'off' && (tab === 'inventory' || tab === 'purchasing')) return false;
    if (inventoryMode === 'simple' && tab === 'purchasing') return false;
    if (isStaffRole && STAFF_RESTRICTED_TABS.has(tab)) return false;
    return true;
  };

  const navGroups = filterAdminNavGroups(
    rawNavGroups.map((group) => ({
      ...group,
      items: group.items.filter((item) => isNavItemVisibleByModuleAndStaff(item.id)),
    })),
    authPermissions,
    isAdminRole
  );

  const navItems = navGroups.flatMap((g) => flattenNavGroupItems(g));
  const activeBreadcrumb = findNavBreadcrumbPath(navGroups, activeTab);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const lowStockCount = useMemo(
    () =>
      inventoryMode === 'off'
        ? 0
        : products.filter((p) => p.manageStock !== false && p.stock <= p.lowStockThreshold).length,
    [products, inventoryMode]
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

  const handleSaveSettings = useCallback(
    async (scope: 'company' | 'config') => {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
              scope === 'company' ? { company: companyForm } : { config: configForm }
            ),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            showToast(data?.error || t('errorGeneric'));
            return;
          }
          if (scope === 'company' && data?.company) {
            setCompanyForm(data.company as CompanyFormData);
          }
          if (scope === 'config' && data?.config) {
            setConfigForm(mergeSystemConfig(data.config as Partial<SystemConfigData>));
          }
        } catch {
          showToast(t('errorGeneric'));
          return;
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

  const getMobileTabShortLabel = (tabId: NavTab, fallback: string) => {
    if (tabId === 'pos') return t('mobileNavPosShort');
    return fallback;
  };

  const handleGlobalCodeScan = useCallback(
    (rawCode: string): boolean => {
      const cleaned = rawCode.trim();
      if (!cleaned) return false;
      const needle = cleaned.toLowerCase();

      const matchedOrder = orders.find((o) => o.orderCode.trim().toLowerCase() === needle);
      if (matchedOrder) {
        setActiveTab('orders');
        showToast(`${t('scannerDetectedToast')}: ${matchedOrder.orderCode}`);
        return true;
      }

      const matchedProduct = products.find((p) => {
        if (p.sku?.trim().toLowerCase() === needle) return true;
        if (p.barcode?.trim().toLowerCase() === needle) return true;
        return (
          p.variants?.some(
            (v) =>
              v.sku?.trim().toLowerCase() === needle ||
              v.barcode?.trim().toLowerCase() === needle
          ) ?? false
        );
      });
      if (matchedProduct) {
        setActiveTab('products');
        showToast(`${t('scannerDetectedToast')}: ${matchedProduct.sku}`);
        return true;
      }

      const matchedCustomer = customers.find(
        (c) =>
          c.customerCode?.trim().toLowerCase() === needle ||
          c.phone?.replace(/\s+/g, '').toLowerCase() === needle.replace(/\s+/g, '')
      );
      if (matchedCustomer) {
        setActiveTab('customers');
        showToast(`${t('scannerDetectedToast')}: ${matchedCustomer.customerCode}`);
        return true;
      }

      const matchedStaff = staff.find(
        (s) => s.staffCode?.trim().toLowerCase() === needle
      );
      if (matchedStaff) {
        setActiveTab('staff');
        showToast(`${t('scannerDetectedToast')}: ${matchedStaff.staffCode}`);
        return true;
      }

      setCmdInitialQuery(cleaned);
      setCmdOpen(true);
      showToast(`${t('scannerDetectedToast')}: ${cleaned}`);
      return true;
    },
    [customers, orders, products, setActiveTab, showToast, staff, t]
  );

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? t('navOverview');
  const activeNavSubtitleMap: Record<NavTab, string> = {
    dashboard: t('navSubDashboard'),
    pos: t('navSubPos'),
    orders: t('navSubOrders'),
    shipping: t('navSubShipping'),
    quotations: t('navSubQuotations'),
    products: t('navSubProducts'),
    pricing: t('navSubPricing'),
    attributes: t('navSubAttributes'),
    options: t('navSubOptions'),
    'data-center': t('navSubDataCenter'),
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
    'product-categories': t('navSubProductCategories'),
    'content-categories': t('navSubContentCategories'),
    menus: t('menusSubtitle'),
    media: t('navSubMedia'),
    notifications: t('notificationsSubtitle'),
    audit: t('auditSubtitle'),
    roles: t('rolesSubtitle'),
    'ai-chat': t('navSubAiChat'),
    'ai-providers': t('navSubAiProviders'),
    'infra-providers': t('navSubInfraProviders'),
    'company-config': t('navSubSettings'),
    languages: t('languagesSubtitle'),
    'seed-studio': t('navSubSeedStudio'),
  };
  const activeNavSubtitle = activeNavSubtitleMap[activeTab] ?? t('navSubDashboard');
  const activeRailGroup = railFlyout
    ? navGroups.find((g) => g.id === railFlyout.groupId) ?? null
    : null;

  if (routeTab === null) {
    return <>{children}</>;
  }

  if (requiresWorkspaceSignIn) {
    const portalHref = authUser?.role === 'supplier' ? '/supplier' : '/portal';
    return (
      <div className="relative flex min-h-screen w-full items-center justify-center p-4 text-slate-900 dark:text-slate-100">
        <AnimatePresence>
          {authLoading && (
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
            {isPortalOnlyRole ? t('authGatePortalTitle') : t('authGateRequiredTitle')}
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {isPortalOnlyRole ? t('authGatePortalDesc') : t('authGateRequiredDesc')}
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
                    ? t('authGateOpenSupplierPortal')
                    : t('authGateOpenCustomerPortal')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void authLogout().then(() => router.push('/login'));
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                >
                  <LogOut className="h-4 w-4" />
                  {t('authGateSwitchAccount')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => router.push('/login')}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              >
                <LogIn className="h-4 w-4" />
                {t('authGateSignInAdmin')}
              </button>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-slate-200/70 pt-4 text-xs text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
            <button
              type="button"
              onClick={() => router.push('/portal')}
              className="transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              {t('authGateCustomerPortalLink')}
            </button>
            <button
              type="button"
              onClick={() => router.push('/supplier')}
              className="transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              {t('authGateSupplierPortalLink')}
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
        {authLoading && (
          <AppLoadingScreen variant="splash" phase="workspace" />
        )}
      </AnimatePresence>
      <AppBackdrop grid />

      {/* Desktop & Tablet Left Sidebar — 3 Modes: Expanded (244px on lg+) | Rail (64px, default on md tablet) | Hidden (0px) */}
      {effectiveSidebarMode !== 'hidden' && (
        <aside
          className={cn(
            'relative z-20 hidden h-full min-h-0 shrink-0 flex-col overflow-hidden bg-white/75 backdrop-blur-md transition-[width] duration-200 dark:bg-[#0e1117]/80 md:flex',
            effectiveSidebarMode === 'rail' ? 'w-[64px]' : 'w-[64px] lg:w-[244px]'
          )}
        >
          <div
            className={cn(
              'flex h-14 shrink-0 items-center',
              effectiveSidebarMode === 'rail'
                ? 'justify-center px-2'
                : 'justify-center px-2 lg:justify-between lg:px-3.5'
            )}
          >
            {effectiveSidebarMode === 'rail' ? (
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleSidebarToggle}
                      aria-label={t('sidebarActionToHidden')}
                      className="flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-slate-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:hover:bg-white/[0.06]"
                    >
                      <BrandIcon size="md" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {t('sidebarActionToHidden')}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <>
                <Link href="/" className="flex min-w-0 items-center gap-2.5" title={t('brand')}>
                  <BrandIcon size="md" />
                  <span className="font-display hidden truncate text-[15px] font-medium tracking-tight text-slate-900 dark:text-white lg:inline">
                    {t('brand')}
                  </span>
                </Link>
                <TooltipProvider delayDuration={180}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={handleSidebarToggle}
                        aria-label={t('sidebarActionToRail')}
                        className="hidden shrink-0 text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white lg:inline-flex"
                      >
                        <PanelLeftClose className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      {t('sidebarActionToRail')}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </>
            )}
          </div>

          {effectiveSidebarMode === 'expanded' ? (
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

              <div className="shrink-0 space-y-1 px-3 py-2.5 text-center">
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
                <p className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                  v{APP_VERSION}
                </p>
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
                  className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--tm-surface-subtle)]/70 text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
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
                <div className="mt-2 flex w-full shrink-0 flex-col items-center gap-1.5 px-1 pt-2.5">
                  <div className="flex items-center justify-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href="/privacy"
                          aria-label={t('legalPrivacyTitle')}
                          className="flex h-7 w-[26px] items-center justify-center rounded-md bg-[var(--tm-surface-subtle)]/50 text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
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
                          className="flex h-7 w-[26px] items-center justify-center rounded-md bg-[var(--tm-surface-subtle)]/50 text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
                        >
                          <Scale className="h-3.5 w-3.5" />
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent side="right">{t('legalTermsTitle')}</TooltipContent>
                    </Tooltip>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-default font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                        v{APP_VERSION}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="right">v{APP_VERSION}</TooltipContent>
                  </Tooltip>
                </div>
              </TooltipProvider>
            </div>
          )}
        </aside>
      )}

      {/* Desktop & Tablet Rail Hover Flyout Popover (Portal to body; pure fixed outer wrapper with pl-2 hover bridge so unlayered .glass-panel never overrides position: fixed) */}
      {typeof document !== 'undefined' &&
        effectiveSidebarMode === 'rail' &&
        railFlyout &&
        activeRailGroup &&
        createPortal(
          <div
            role="menu"
            aria-label={activeRailGroup.label}
            onMouseEnter={cancelCloseRailFlyout}
            onMouseLeave={scheduleCloseRailFlyout}
            style={{ top: railFlyout.top, left: railFlyout.left }}
            className="fixed z-[110] hidden pl-2 md:block"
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

      {/* Mobile Navigation Bottom Sheet (< 768px, 2-column grid + 1-hand bottom Back bar) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileMenuOpen && (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center md:hidden"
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
                  className="relative z-10 flex max-h-[82dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl dark:bg-[#10131a]"
                >
                  <div className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-slate-300 dark:bg-white/15" />
                  <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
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

                    <div className="space-y-1.5 pt-3 text-center">
                      <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        <Link
                          href="/privacy"
                          onClick={() => setMobileMenuOpen(false)}
                          className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-white"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{t('legalPrivacyShort')}</span>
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
                          <span>{t('legalTermsShort')}</span>
                        </Link>
                      </div>
                      <p className="font-mono text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500">
                        v{APP_VERSION}
                      </p>
                    </div>
                  </nav>

                  <footer
                    className={cn(
                      'flex shrink-0 items-center justify-between gap-2 bg-[var(--tm-surface-subtle)]/60 px-3 py-2.5 pb-safe',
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
            {effectiveSidebarMode === 'hidden' && (
              <TooltipProvider delayDuration={180}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleSidebarToggle}
                      aria-label={t('sidebarActionToExpanded')}
                      className="hidden shrink-0 md:inline-flex"
                    >
                      <PanelLeftOpen />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start">
                    {t('sidebarActionToExpanded')}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                {activeBreadcrumb && (
                  <span className="hidden min-w-0 items-center gap-1.5 truncate text-xs text-slate-400 dark:text-slate-500 md:inline-flex">
                    <span className="truncate">{activeBreadcrumb.groupLabel}</span>
                    <span aria-hidden="true">/</span>
                  </span>
                )}
                <h1 className="font-display truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                  {pageMeta?.title || activeNavLabel}
                </h1>
              </div>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {pageMeta?.subtitle || activeNavSubtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {mobileBarActions.length > 0 && (
              <div className="hidden items-center gap-1.5 border-r border-[var(--tm-hairline-strong)] pr-2 md:flex">
                <HeaderActions actions={mobileBarActions} />
              </div>
            )}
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
              title={
                sseState === 'connected'
                  ? `${t('navNotifications')} · ${t('sseLiveBadge')}`
                  : sseState === 'reconnecting'
                    ? `${t('navNotifications')} · ${t('sseReconnectingBadge')}`
                    : t('navNotifications')
              }
              aria-label={t('navNotifications')}
              className="relative"
            >
              <Bell />
              {unreadNotificationsCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white dark:bg-indigo-400 dark:ring-[#0e1117]"
                />
              ) : sseState === 'connected' ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0e1117]"
                />
              ) : null}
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
                        id: 'account-security',
                        label: t('profileSecurityMenuBtn'),
                        icon: ShieldCheck,
                        onSelect: () => setProfileSecurityOpen(true),
                      },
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
                      <UserAvatar
                        src={authUser.avatar}
                        displayName={authUser.displayName}
                        email={authUser.email}
                        size="sm"
                        className="h-full w-full border-0"
                      />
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

        {/* Scrollable Content Viewport (zero horizontal overflow; clears fixed mobile bottom nav) */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pb-[var(--tm-mobile-nav-offset)] md:pb-0">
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
          <DashboardView
            posts={posts}
            orders={orders}
            configForm={configForm}
            isAuthSignedIn={isAuthSignedIn}
            pendingOrdersCount={pendingOrdersCount}
            lowStockCount={lowStockCount}
            onNavigate={setActiveTab}
            onCreatePost={() => {
              setActiveTab('content');
              setPostCreateSignal((n) => n + 1);
            }}
            onPreviewPost={(post) => {
              setActiveTab('content');
              setPostPreviewRequest({ post, seq: Date.now() });
            }}
            showToast={showToast}
          />
        )}

        {/* TAB: POS COUNTER SALES */}
        {activeTab === 'pos' && (
          <PosView
            products={products}
            setProducts={setProducts}
            categories={categories}
            customers={customers}
            setCustomers={setCustomers}
            warehouses={warehouses}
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
            suppliers={suppliers}
            warehouses={warehouses}
            inventoryPolicy={configForm.inventory}
            onOpenShipping={() => setActiveTab('shipping')}
            dbConnected={dbConnected}
            showToast={showToast}
          />
        )}

        {/* TAB: SHIPPING */}
        {activeTab === 'shipping' && (
          <ShippingView orders={orders} staff={staff} showToast={showToast} />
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
            warehouses={warehouses}
            companyForm={companyForm}
            dbConnected={dbConnected}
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
            inventoryPolicy={configForm.inventory}
            dbConnected={dbConnected}
            loading={!dbConnected && isEndpointLoading('/api/settings')}
            showToast={showToast}
          />
        )}

        {/* TAB: PRICE LISTS */}
        {activeTab === 'pricing' && <PricingView showToast={showToast} />}

        {/* TAB: PRODUCT ATTRIBUTES */}
        {activeTab === 'attributes' && <AttributesView showToast={showToast} />}

        {/* TAB: PRODUCT OPTIONS */}
        {activeTab === 'options' && <OptionsView showToast={showToast} />}

        {/* TAB: DATA CENTER */}
        {activeTab === 'data-center' && <DataCenterView showToast={showToast} />}

        {/* TAB: SEED STUDIO (ROOT ONLY) */}
        {activeTab === 'seed-studio' && isRootRole && (
          <SeedStudioPanel
            showToast={showToast}
            standalone
            onDataMutated={invalidateAllDataCache}
          />
        )}

        {/* TAB: INTERNAL AI CHAT */}
        {activeTab === 'ai-chat' && <AiChatView showToast={showToast} />}

        {/* TAB: WAREHOUSES & STOCK LEDGER */}
        {activeTab === 'inventory' && inventoryMode !== 'off' && (
          <InventoryView
            warehouses={warehouses}
            setWarehouses={setWarehouses}
            movements={stockMovements}
            setMovements={setStockMovements}
            products={products}
            setProducts={setProducts}
            inventoryPolicy={configForm.inventory}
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
        {activeTab === 'purchasing' && inventoryMode === 'full' && (
          <PurchasingView
            purchaseOrders={purchaseOrders}
            setPurchaseOrders={setPurchaseOrders}
            suppliers={suppliers}
            setSuppliers={setSuppliers}
            products={products}
            setProducts={setProducts}
            warehouses={warehouses}
            orders={orders}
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
            dbConnected={dbConnected}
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
          <AuditLogView logs={auditLogs} dbConnected={dbConnected} showToast={showToast} />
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

        {/* TAB: PRODUCT CATEGORIES */}
        {activeTab === 'product-categories' && (
          <CategoriesView
            categories={categories}
            setCategories={setCategories}
            categoryType="product"
            dbConnected={dbConnected}
            loading={isEndpointLoading('/api/categories')}
            showToast={showToast}
          />
        )}

        {/* TAB: CONTENT CATEGORIES */}
        {activeTab === 'content-categories' && (
          <CategoriesView
            categories={categories}
            setCategories={setCategories}
            categoryType="post"
            dbConnected={dbConnected}
            loading={isEndpointLoading('/api/categories')}
            showToast={showToast}
          />
        )}

        {/* TAB: NAVIGATION MENUS */}
        {activeTab === 'menus' && (
          <MenusView
            menus={menus}
            setMenus={setMenus}
            menuGroups={menuGroups}
            setMenuGroups={setMenuGroups}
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
            company={companyForm}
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
            warehouses={warehouses}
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
          <LanguagesView posts={posts} showToast={showToast} />
        )}
        </>
        )}
        </div>
      </div>

      {/* Custom Mobile Footer Slot (replaces bottom nav inside edit pages) */}
      <div
        id={MOBILE_CUSTOM_FOOTER_SLOT_ID}
        className={cn(
          'tm-chrome-glass fixed inset-x-0 bottom-0 z-30 border-t border-[var(--tm-hairline-strong)] px-3.5 pt-2 pb-safe md:hidden',
          !hasCustomFooter && 'hidden'
        )}
      />

      {/* One-Hand Mobile Bottom Bar (< 768px) — Evenly Spaced Nav + Quick QR/Barcode Scan + Actions */}
      <nav
        aria-label={t('mobileNavTitle')}
        className={cn(
          'tm-chrome-glass fixed inset-x-0 bottom-0 z-30 flex w-full items-center gap-0.5 border-t border-[var(--tm-hairline-strong)] px-1 pt-1 pb-safe md:hidden',
          isRightHand ? 'flex-row-reverse' : 'flex-row',
          hasCustomFooter && 'hidden'
        )}
      >
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label={t('openMenu')}
          className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[9.5px] leading-none font-normal tracking-tight text-slate-600 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <Menu className="h-4 w-4 shrink-0" />
          <span className="w-full truncate text-center">{t('mobileMenuBtn')}</span>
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
                'flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[9.5px] leading-none font-normal tracking-tight transition-colors',
                active
                  ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                  : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="w-full truncate text-center">
                {getMobileTabShortLabel(tab.id, tab.label)}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label={t('scannerModalTitle')}
          className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[9.5px] leading-none font-normal tracking-tight text-indigo-700 transition-colors hover:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-white shadow-xs dark:bg-indigo-500">
            <ScanLine className="h-3.5 w-3.5" />
          </span>
          <span className="w-full truncate text-center">{t('mobileScanBtn')}</span>
        </button>

        {mobileBarActions.length === 1 && (() => {
          const single = mobileBarActions[0];
          const Icon = single.icon ?? MoreHorizontal;
          return (
            <button
              type="button"
              disabled={single.disabled}
              onClick={single.onSelect}
              aria-label={single.label}
              className={cn(
                'flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[9.5px] leading-none font-normal tracking-tight transition-colors disabled:opacity-45',
                single.tone === 'danger'
                  ? 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
                  : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="w-full truncate text-center">{single.label}</span>
            </button>
          );
        })()}

        {mobileBarActions.length > 1 && (
          <button
            type="button"
            onClick={() => setMobileOverflowOpen(true)}
            aria-label={t('pageActions')}
            className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[9.5px] leading-none font-normal tracking-tight text-slate-600 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <MoreHorizontal className="h-4 w-4 shrink-0" />
            <span className="w-full truncate text-center">{t('mobileActionsShort')}</span>
          </button>
        )}
      </nav>

      <BottomActionSheet
        open={mobileOverflowOpen}
        onClose={() => setMobileOverflowOpen(false)}
        title={t('pageActions')}
        actions={mobileBarActions}
      />



      {/* QUICK NOTIFICATIONS BELL SLIDEOVER */}
      {notiSlideoverOpen && (
        <AdminNotificationsSlideover
          open={notiSlideoverOpen}
          onClose={() => setNotiSlideoverOpen(false)}
          notifications={notifications}
          unreadCount={unreadNotificationsCount}
          onMarkAllRead={() => void handleMarkAllNotificationsRead()}
          onToggleRead={(item) => void handleToggleNotificationRead(item)}
          onViewAll={() => {
            setNotiSlideoverOpen(false);
            setActiveTab('notifications');
          }}
        />
      )}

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

      {/* SELF-SERVICE PROFILE, 2FA & PASSKEY SLIDEOVER (ALL ROLES) */}
      {profileSecurityOpen && (
        <ProfileSecuritySlideover
          open={profileSecurityOpen}
          onClose={() => setProfileSecurityOpen(false)}
          showToast={showToast}
        />
      )}

      {/* GLOBAL COMMAND PALETTE (Ctrl/Cmd + K) */}
      {cmdOpen && (
        <CommandPalette
          open={cmdOpen}
          onClose={() => {
            setCmdOpen(false);
            setCmdInitialQuery('');
          }}
          initialQuery={cmdInitialQuery}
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
                label: t('cmdSwitchLocaleLabel'),
                icon: Globe,
                keywords: 'language ngon ngu vi en',
                onSelect: () => setLocale(locale === 'vi' ? 'en' : 'vi'),
              },
              ...navGroups.flatMap((group) =>
                group.items.map(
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
                )
              ),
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
                  keywords: `${p.sku} ${p.barcode ?? ''} ${(p.variants ?? []).map((v) => `${v.sku} ${v.barcode ?? ''}`).join(' ')} ${p.categoryName}`,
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

      {/* GLOBAL QR & BARCODE QUICK SCANNER */}
      {scannerOpen && (
        <CodeScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleGlobalCodeScan}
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
                className="fixed right-4 bottom-20 z-[200] flex max-w-md items-center gap-2 rounded-md border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-xs font-normal text-white shadow-2xl dark:border-white/15 dark:bg-white dark:text-slate-950 md:bottom-6"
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
