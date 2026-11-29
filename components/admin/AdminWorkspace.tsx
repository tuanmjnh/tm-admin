'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  Download,
  Edit3,
  Eye,
  FileJson,
  FileText,
  Filter,
  FolderTree,
  Globe,
  History,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Package,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  User,
  Users,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import {
  PRESET_EXTRA_LANGUAGES,
  resolveLocalized,
  type LocalizedText,
} from '@/lib/i18n/messages';
import {
  DEFAULT_SYSTEM_CONFIG,
  formatMoneyWithConfig,
  mergeSystemConfig,
  type SystemConfigData,
} from '@/lib/systemConfig';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { AppLoadingScreen } from '@/components/tm-ui/AppLoadingScreen';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { mobileActionLayout, useMobileBar } from '@/components/tm-ui/MobileBarContext';
import { Page } from '@/components/tm-ui/Page';
import {
  BottomActionSheet,
  ConfirmModal,
  ResponsiveModal,
} from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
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
import { CommandPalette, type CommandItem } from './CommandPalette';
import { QuickSettingsSlideover } from './QuickSettingsSlideover';
import { AuditLogView } from './views/AuditLogView';
import { CategoriesView } from './views/CategoriesView';
import { CustomersView } from './views/CustomersView';
import { FinanceView } from './views/FinanceView';
import { InquiriesView } from './views/InquiriesView';
import { InventoryView } from './views/InventoryView';
import { MediaView } from './views/MediaView';
import { MenusView } from './views/MenusView';
import { NotificationsView } from './views/NotificationsView';
import { OrdersView } from './views/OrdersView';
import { PagesView } from './views/PagesView';
import { PosView } from './views/PosView';
import { ProductsView } from './views/ProductsView';
import { PromotionsView } from './views/PromotionsView';
import { PurchasingView } from './views/PurchasingView';
import { QuotationsView } from './views/QuotationsView';
import { ReportsView } from './views/ReportsView';
import { RolesView } from './views/RolesView';
import { SettingsView, type CompanyFormData } from './views/SettingsView';
import { ProvidersView } from './views/ProvidersView';
import { ShippingView } from './views/ShippingView';
import { StaffView } from './views/StaffView';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';
import {
  getPathForTab,
  getTabFromPathname,
  isValidNavTab,
  STAFF_RESTRICTED_TABS,
  type NavTab,
} from '@/lib/adminRoutes';

type PostFormatType = 'standard' | 'gallery' | 'video' | 'audio' | 'quote' | 'link' | 'dynamic';

interface ContentPost {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  excerpt?: LocalizedText;
  body: LocalizedText;
  category: string;
  format?: PostFormatType;
  status: 'published' | 'draft' | 'scheduled';
  editorPreference: EditorEngine;
  thumbnail?: string;
  gallery?: string[];
  media?: Array<{ type: 'video' | 'audio' | 'iframe'; url: string; title?: string }>;
  quote?: { text?: LocalizedText; author?: string } | null;
  linkUrl?: string;
  tags?: string[];
  views: number;
  updatedAt: string;
  author: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function AdminWorkspace({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user: authUser,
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

  const isStaffRole = isAuthSignedIn && authUser?.role === 'staff';
  const isPortalOnlyRole =
    isAuthSignedIn && (authUser?.role === 'customer' || authUser?.role === 'supplier');
  const requiresWorkspaceSignIn = !authLoading && (!isAuthSignedIn || isPortalOnlyRole);

  const routeTab = getTabFromPathname(pathname);
  const rawActiveTab: NavTab = routeTab ?? 'dashboard';
  const activeTab: NavTab =
    isStaffRole && STAFF_RESTRICTED_TABS.has(rawActiveTab) ? 'dashboard' : rawActiveTab;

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

  // Redirect staff users away from restricted admin-only routes
  useEffect(() => {
    if (isStaffRole && routeTab && STAFF_RESTRICTED_TABS.has(routeTab)) {
      router.replace('/');
    }
  }, [isStaffRole, routeTab, router]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);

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
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentPost['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isSavingPost, setIsSavingPost] = useState(false);

  // Quick Preview Slideover
  const [previewPost, setPreviewPost] = useState<ContentPost | null>(null);

  // Full Editor Modal (multi-language)
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null);
  const [editingLocale, setEditingLocale] = useState<string>('vi');
  const [draftTitle, setDraftTitle] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftExcerpt, setDraftExcerpt] = useState<LocalizedText>({});
  const [draftBody, setDraftBody] = useState<LocalizedText>({});
  const [draftCategory, setDraftCategory] = useState('Tin tức');
  const [draftFormat, setDraftFormat] = useState<PostFormatType>('standard');
  const [draftStatus, setDraftStatus] = useState<ContentPost['status']>('draft');
  const [draftEngine, setDraftEngine] = useState<EditorEngine>('tiptap');
  const [draftThumbnail, setDraftThumbnail] = useState('');
  const [draftGalleryText, setDraftGalleryText] = useState('');
  const [draftMediaUrl, setDraftMediaUrl] = useState('');
  const [draftQuoteText, setDraftQuoteText] = useState<LocalizedText>({});
  const [draftQuoteAuthor, setDraftQuoteAuthor] = useState('');
  const [draftLinkUrl, setDraftLinkUrl] = useState('');
  const [draftTagsText, setDraftTagsText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ContentPost | null>(null);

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

  const loadFromServer = useCallback(async (withSpinner = false) => {
    if (withSpinner) setIsLoadingList(true);
    try {
      const [
        postsRes,
        settingsRes,
        categoriesRes,
        productsRes,
        ordersRes,
        customersRes,
        suppliersRes,
        purchasingRes,
        financeRes,
        staffRes,
        notificationsRes,
        mediaRes,
        menusRes,
        auditRes,
        warehousesRes,
        movementsRes,
        pagesRes,
        promotionsRes,
        rolesRes,
        inquiriesRes,
        quotationsRes,
        segmentsRes,
      ] = await Promise.all([
        apiFetch('/api/posts'),
        apiFetch('/api/settings'),
        apiFetch('/api/categories'),
        apiFetch('/api/products'),
        apiFetch('/api/orders'),
        apiFetch('/api/customers'),
        apiFetch('/api/suppliers'),
        apiFetch('/api/purchasing'),
        apiFetch('/api/finance'),
        apiFetch('/api/staff'),
        apiFetch('/api/notifications'),
        apiFetch('/api/media'),
        apiFetch('/api/menus'),
        apiFetch('/api/audit'),
        apiFetch('/api/warehouses'),
        apiFetch('/api/inventory/movements'),
        apiFetch('/api/pages'),
        apiFetch('/api/promotions'),
        apiFetch('/api/roles'),
        apiFetch('/api/inquiries'),
        apiFetch('/api/quotations'),
        apiFetch('/api/customer-segments'),
      ]);
      if (postsRes.ok) {
        const postsData = await postsRes.json();
        if (postsData.connected) {
          setDbConnected(true);
          if (Array.isArray(postsData.items)) {
            setPosts(postsData.items);
          }
        }
      }
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        if (settingsData.connected) {
          setDbConnected(true);
          if (settingsData.company) setCompanyForm(settingsData.company);
          if (settingsData.config) setConfigForm(mergeSystemConfig(settingsData.config));
        }
      }
      if (categoriesRes.ok) {
        const categoriesData = await categoriesRes.json();
        if (categoriesData.connected && Array.isArray(categoriesData.items)) {
          setDbConnected(true);
          setCategories(categoriesData.items);
        }
      }
      if (productsRes.ok) {
        const productsData = await productsRes.json();
        if (productsData.connected && Array.isArray(productsData.items)) {
          setDbConnected(true);
          setProducts(productsData.items);
        }
      }
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json();
        if (ordersData.connected && Array.isArray(ordersData.items)) {
          setDbConnected(true);
          setOrders(ordersData.items);
        }
      }
      if (customersRes.ok) {
        const customersData = await customersRes.json();
        if (customersData.connected && Array.isArray(customersData.items)) {
          setDbConnected(true);
          setCustomers(customersData.items);
        }
      }
      if (suppliersRes.ok) {
        const suppliersData = await suppliersRes.json();
        if (suppliersData.connected && Array.isArray(suppliersData.items)) {
          setDbConnected(true);
          setSuppliers(suppliersData.items);
        }
      }
      if (purchasingRes.ok) {
        const purchasingData = await purchasingRes.json();
        if (purchasingData.connected && Array.isArray(purchasingData.items)) {
          setDbConnected(true);
          setPurchaseOrders(purchasingData.items);
        }
      }
      if (financeRes.ok) {
        const financeData = await financeRes.json();
        if (financeData.connected && Array.isArray(financeData.items)) {
          setDbConnected(true);
          setFinanceTxs(financeData.items);
        }
      }
      if (staffRes.ok) {
        const staffData = await staffRes.json();
        if (staffData.connected && Array.isArray(staffData.items)) {
          setDbConnected(true);
          setStaff(staffData.items);
        }
      }
      if (notificationsRes.ok) {
        const notificationsData = await notificationsRes.json();
        if (notificationsData.connected && Array.isArray(notificationsData.items)) {
          setDbConnected(true);
          setNotifications(notificationsData.items);
        }
      }
      if (mediaRes.ok) {
        const mediaData = await mediaRes.json();
        if (mediaData.connected && Array.isArray(mediaData.items)) {
          setDbConnected(true);
          setMediaAssets(mediaData.items);
        }
      }
      if (menusRes.ok) {
        const menusData = await menusRes.json();
        if (menusData.connected && Array.isArray(menusData.items)) {
          setDbConnected(true);
          setMenus(menusData.items);
        }
      }
      if (auditRes.ok) {
        const auditData = await auditRes.json();
        if (auditData.connected && Array.isArray(auditData.items)) {
          setDbConnected(true);
          setAuditLogs(auditData.items);
        }
      }
      if (warehousesRes.ok) {
        const whData = await warehousesRes.json();
        if (whData.connected && Array.isArray(whData.items)) {
          setDbConnected(true);
          setWarehouses(whData.items);
        }
      }
      if (movementsRes.ok) {
        const mvData = await movementsRes.json();
        if (mvData.connected && Array.isArray(mvData.items)) {
          setDbConnected(true);
          setStockMovements(mvData.items);
        }
      }
      if (pagesRes.ok) {
        const pagesData = await pagesRes.json();
        if (pagesData.connected && Array.isArray(pagesData.items)) {
          setDbConnected(true);
          setStaticPages(pagesData.items);
        }
      }
      if (promotionsRes.ok) {
        const promoData = await promotionsRes.json();
        if (promoData.connected && Array.isArray(promoData.items)) {
          setDbConnected(true);
          setPromotions(promoData.items);
        }
      }
      if (rolesRes.ok) {
        const rolesData = await rolesRes.json();
        if (rolesData.connected && Array.isArray(rolesData.items)) {
          setDbConnected(true);
          setRoles(rolesData.items);
        }
      }
      if (inquiriesRes.ok) {
        const inqData = await inquiriesRes.json();
        if (inqData.connected && Array.isArray(inqData.items)) {
          setDbConnected(true);
          setInquiries(inqData.items);
        }
      }
      if (quotationsRes.ok) {
        const quotData = await quotationsRes.json();
        if (quotData.connected && Array.isArray(quotData.items)) {
          setDbConnected(true);
          setQuotations(quotData.items);
        }
      }
      if (segmentsRes.ok) {
        const segData = await segmentsRes.json();
        if (segData.connected && Array.isArray(segData.items)) {
          setDbConnected(true);
          setCustomerSegments(segData.items);
        }
      }
    } catch {
      // Fall back softly if server API is unavailable
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (authLoading || requiresWorkspaceSignIn) return;
    let cancelled = false;
    const init: RequestInit | undefined = isAuthSignedIn ? { cache: 'no-store' } : undefined;
    Promise.all([
      apiFetch('/api/posts', init),
      apiFetch('/api/settings', init),
      apiFetch('/api/categories', init),
      apiFetch('/api/products', init),
      apiFetch('/api/orders', init),
      apiFetch('/api/customers', init),
      apiFetch('/api/suppliers', init),
      apiFetch('/api/purchasing', init),
      apiFetch('/api/finance', init),
      apiFetch('/api/staff', init),
      apiFetch('/api/notifications', init),
      apiFetch('/api/media', init),
      apiFetch('/api/menus', init),
      apiFetch('/api/audit', init),
      apiFetch('/api/warehouses', init),
      apiFetch('/api/inventory/movements', init),
      apiFetch('/api/pages', init),
      apiFetch('/api/promotions', init),
      apiFetch('/api/roles', init),
      apiFetch('/api/inquiries', init),
      apiFetch('/api/quotations', init),
      apiFetch('/api/customer-segments', init),
    ])
      .then(
        async ([
          postsRes,
          settingsRes,
          categoriesRes,
          productsRes,
          ordersRes,
          customersRes,
          suppliersRes,
          purchasingRes,
          financeRes,
          staffRes,
          notificationsRes,
          mediaRes,
          menusRes,
          auditRes,
          warehousesRes,
          movementsRes,
          pagesRes,
          promotionsRes,
          rolesRes,
          inquiriesRes,
          quotationsRes,
          segmentsRes,
        ]) => {
          if (cancelled) return;
          if (settingsRes.status === 401 || ordersRes.status === 401) {
            void refreshStatus();
            return;
          }
          if (postsRes.ok) {
            const postsData = await postsRes.json();
            if (!cancelled && postsData.connected) {
              setDbConnected(true);
              if (Array.isArray(postsData.items)) setPosts(postsData.items);
            }
          }
          if (settingsRes.ok) {
            const settingsData = await settingsRes.json();
            if (!cancelled && settingsData.connected) {
              setDbConnected(true);
              if (settingsData.company) setCompanyForm(settingsData.company);
              if (settingsData.config) setConfigForm(mergeSystemConfig(settingsData.config));
            }
          }
          if (categoriesRes.ok) {
            const categoriesData = await categoriesRes.json();
            if (!cancelled && categoriesData.connected && Array.isArray(categoriesData.items)) {
              setDbConnected(true);
              setCategories(categoriesData.items);
            }
          }
          if (productsRes.ok) {
            const productsData = await productsRes.json();
            if (!cancelled && productsData.connected && Array.isArray(productsData.items)) {
              setDbConnected(true);
              setProducts(productsData.items);
            }
          }
          if (ordersRes.ok) {
            const ordersData = await ordersRes.json();
            if (!cancelled && ordersData.connected && Array.isArray(ordersData.items)) {
              setDbConnected(true);
              setOrders(ordersData.items);
            }
          }
          if (customersRes.ok) {
            const customersData = await customersRes.json();
            if (!cancelled && customersData.connected && Array.isArray(customersData.items)) {
              setDbConnected(true);
              setCustomers(customersData.items);
            }
          }
          if (suppliersRes.ok) {
            const suppliersData = await suppliersRes.json();
            if (!cancelled && suppliersData.connected && Array.isArray(suppliersData.items)) {
              setDbConnected(true);
              setSuppliers(suppliersData.items);
            }
          }
          if (purchasingRes.ok) {
            const purchasingData = await purchasingRes.json();
            if (!cancelled && purchasingData.connected && Array.isArray(purchasingData.items)) {
              setDbConnected(true);
              setPurchaseOrders(purchasingData.items);
            }
          }
          if (financeRes.ok) {
            const financeData = await financeRes.json();
            if (!cancelled && financeData.connected && Array.isArray(financeData.items)) {
              setDbConnected(true);
              setFinanceTxs(financeData.items);
            }
          }
          if (staffRes.ok) {
            const staffData = await staffRes.json();
            if (!cancelled && staffData.connected && Array.isArray(staffData.items)) {
              setDbConnected(true);
              setStaff(staffData.items);
            }
          }
          if (notificationsRes.ok) {
            const notificationsData = await notificationsRes.json();
            if (!cancelled && notificationsData.connected && Array.isArray(notificationsData.items)) {
              setDbConnected(true);
              setNotifications(notificationsData.items);
            }
          }
          if (mediaRes.ok) {
            const mediaData = await mediaRes.json();
            if (!cancelled && mediaData.connected && Array.isArray(mediaData.items)) {
              setDbConnected(true);
              setMediaAssets(mediaData.items);
            }
          }
          if (menusRes.ok) {
            const menusData = await menusRes.json();
            if (!cancelled && menusData.connected && Array.isArray(menusData.items)) {
              setDbConnected(true);
              setMenus(menusData.items);
            }
          }
          if (auditRes.ok) {
            const auditData = await auditRes.json();
            if (!cancelled && auditData.connected && Array.isArray(auditData.items)) {
              setDbConnected(true);
              setAuditLogs(auditData.items);
            }
          }
          if (warehousesRes.ok) {
            const whData = await warehousesRes.json();
            if (!cancelled && whData.connected && Array.isArray(whData.items) && whData.items.length > 0) {
              setDbConnected(true);
              setWarehouses(whData.items);
            }
          }
          if (movementsRes.ok) {
            const mvData = await movementsRes.json();
            if (!cancelled && mvData.connected && Array.isArray(mvData.items)) {
              setDbConnected(true);
              setStockMovements(mvData.items);
            }
          }
          if (pagesRes.ok) {
            const pagesData = await pagesRes.json();
            if (!cancelled && pagesData.connected && Array.isArray(pagesData.items)) {
              setDbConnected(true);
              setStaticPages(pagesData.items);
            }
          }
          if (promotionsRes.ok) {
            const promoData = await promotionsRes.json();
            if (!cancelled && promoData.connected && Array.isArray(promoData.items)) {
              setDbConnected(true);
              setPromotions(promoData.items);
            }
          }
          if (rolesRes.ok) {
            const rolesData = await rolesRes.json();
            if (!cancelled && rolesData.connected && Array.isArray(rolesData.items) && rolesData.items.length > 0) {
              setDbConnected(true);
              setRoles(rolesData.items);
            }
          }
          if (inquiriesRes.ok) {
            const inqData = await inquiriesRes.json();
            if (!cancelled && inqData.connected && Array.isArray(inqData.items)) {
              setDbConnected(true);
              setInquiries(inqData.items);
            }
          }
          if (quotationsRes.ok) {
            const quotData = await quotationsRes.json();
            if (!cancelled && quotData.connected && Array.isArray(quotData.items)) {
              setDbConnected(true);
              setQuotations(quotData.items);
            }
          }
          if (segmentsRes.ok) {
            const segData = await segmentsRes.json();
            if (!cancelled && segData.connected && Array.isArray(segData.items)) {
              setDbConnected(true);
              setCustomerSegments(segData.items);
            }
          }
        }
      )
      .catch(() => {
        // Ignore initial fetch errors
      })
      .finally(() => {
        if (!cancelled) setIsLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthSignedIn, requiresWorkspaceSignIn, refreshStatus]);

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

  const rawNavGroups: {
    id: string;
    label: string;
    items: {
      id: NavTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }[];
  }[] = [
    {
      id: 'business',
      label: t('navGroupBusiness'),
      items: [
        { id: 'dashboard', label: t('navOverview'), icon: LayoutDashboard },
        { id: 'pos', label: t('navPos'), icon: Store },
        { id: 'orders', label: t('navOrders'), icon: ShoppingBag },
        { id: 'shipping', label: t('navShipping'), icon: Truck },
        { id: 'quotations', label: t('navQuotations'), icon: ClipboardList },
        { id: 'products', label: t('navProducts'), icon: Package },
        { id: 'inventory', label: t('navInventory'), icon: Warehouse },
        { id: 'customers', label: t('navCustomers'), icon: Users },
        { id: 'inquiries', label: t('navInquiries'), icon: MessageSquare },
        { id: 'promotions', label: t('navPromotions'), icon: Tag },
        { id: 'purchasing', label: t('navPurchasing'), icon: Truck },
        { id: 'finance', label: t('navFinance'), icon: Wallet },
        { id: 'staff', label: t('navStaff'), icon: Briefcase },
        { id: 'reports', label: t('navReports'), icon: BarChart3 },
      ],
    },
    {
      id: 'content',
      label: t('navGroupContent'),
      items: [
        { id: 'content', label: t('navContent'), icon: FileText },
        { id: 'pages', label: t('navPages'), icon: BookOpen },
        { id: 'categories', label: t('navCategories'), icon: FolderTree },
        { id: 'menus', label: t('navMenus'), icon: Compass },
        { id: 'media', label: t('navMedia'), icon: ImageIcon },
      ],
    },
    {
      id: 'system',
      label: t('navGroupSystem'),
      items: [
        { id: 'notifications', label: t('navNotifications'), icon: Bell },
        { id: 'audit', label: t('navAudit'), icon: History },
        { id: 'roles', label: t('navRoles'), icon: ShieldCheck },
        {
          id: 'ai-providers',
          label: locale === 'vi' ? 'Nhà cung cấp AI' : 'AI Providers',
          icon: Star,
        },
        {
          id: 'infra-providers',
          label: locale === 'vi' ? 'Lưu trữ & Tích hợp' : 'Storage & Integrations',
          icon: Warehouse,
        },
        { id: 'company-config', label: t('navCompanyConfig'), icon: Building2 },
        { id: 'languages', label: t('navLanguages'), icon: Languages },
      ],
    },
  ];

  const navGroups = rawNavGroups
    .map((group) => ({
      ...group,
      items: isStaffRole
        ? group.items.filter((item) => !STAFF_RESTRICTED_TABS.has(item.id))
        : group.items,
    }))
    .filter((group) => group.items.length > 0);

  const navItems = navGroups.flatMap((g) => g.items);

  const statusMeta: Record<ContentPost['status'], { text: string; color: string }> = {
    published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    scheduled: { text: t('statusScheduled'), color: 'text-amber-600 dark:text-amber-400' },
  };

  const openCreatePost = () => {
    setEditingPost(null);
    setEditingLocale(defaultContentLocale);
    setDraftTitle({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftExcerpt({ [defaultContentLocale]: '' });
    setDraftBody({ [defaultContentLocale]: '' });
    setDraftCategory('Tin tức');
    setDraftFormat('standard');
    setDraftStatus('draft');
    setDraftEngine(configForm.defaultEditor);
    setDraftThumbnail('');
    setDraftGalleryText('');
    setDraftMediaUrl('');
    setDraftQuoteText({ [defaultContentLocale]: '' });
    setDraftQuoteAuthor('');
    setDraftLinkUrl('');
    setDraftTagsText('');
    setEditorModalOpen(true);
  };

  const openEditPost = (post: ContentPost, initialLocale?: string) => {
    setPreviewPost(null);
    setEditingPost(post);
    setEditingLocale(initialLocale ?? (enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale));
    setDraftTitle({ ...post.title });
    setDraftSlug({ ...post.slug });
    setDraftExcerpt({ ...(post.excerpt ?? {}) });
    setDraftBody({ ...post.body });
    setDraftCategory(post.category);
    setDraftFormat(post.format ?? 'standard');
    setDraftStatus(post.status);
    setDraftEngine(post.editorPreference);
    setDraftThumbnail(post.thumbnail ?? '');
    setDraftGalleryText((post.gallery ?? []).join('\n'));
    setDraftMediaUrl(post.media?.[0]?.url ?? '');
    setDraftQuoteText({ ...(post.quote?.text ?? {}) });
    setDraftQuoteAuthor(post.quote?.author ?? '');
    setDraftLinkUrl(post.linkUrl ?? '');
    setDraftTagsText((post.tags ?? []).join(', '));
    setEditorModalOpen(true);
  };

  const handleSavePost = async () => {
    if (isSavingPost) return;
    const nextTitle: LocalizedText = { ...draftTitle };
    const nextSlug: LocalizedText = { ...draftSlug };
    const nextBody: LocalizedText = { ...draftBody };

    let wasUntitled = false;
    if (!Object.values(nextTitle).some((v) => v.trim())) {
      wasUntitled = true;
      nextTitle[defaultContentLocale] =
        locale === 'vi' ? 'Bài viết chưa đặt tiêu đề' : 'Untitled article';
    }

    for (const lang of enabledLanguages) {
      const ttl = nextTitle[lang.code]?.trim();
      const rawSlug = nextSlug[lang.code]?.trim().replace(/^\/+|\/+$/g, '') ?? '';
      if (rawSlug) {
        nextSlug[lang.code] = rawSlug;
      } else if (ttl) {
        const base = slugify(ttl);
        nextSlug[lang.code] =
          wasUntitled && !editingPost
            ? `${base}-${Date.now().toString(36).slice(-4)}`
            : base;
      }
    }

    const parsedGallery = draftGalleryText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);
    const parsedTags = draftTagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    const trimmedMedia = draftMediaUrl.trim();
    const parsedMedia = trimmedMedia
      ? [{ type: (draftFormat === 'audio' ? 'audio' : 'video') as 'audio' | 'video', url: trimmedMedia, title: '' }]
      : [];
    const hasQuote = Object.values(draftQuoteText).some((v) => v.trim()) || Boolean(draftQuoteAuthor.trim());

    const payload = {
      title: nextTitle,
      slug: nextSlug,
      excerpt: { ...draftExcerpt },
      body: nextBody,
      category: draftCategory.trim() || 'Tin tức',
      format: draftFormat,
      status: draftStatus,
      editorPreference: draftEngine,
      thumbnail: draftThumbnail.trim(),
      gallery: parsedGallery,
      media: parsedMedia,
      quote: hasQuote ? { text: { ...draftQuoteText }, author: draftQuoteAuthor.trim() } : null,
      linkUrl: draftLinkUrl.trim(),
      tags: parsedTags,
    };

    const resolvedTitle = resolveLocalized(nextTitle, locale, defaultContentLocale);
    const authorName = authUser?.displayName?.trim() || 'Minh Tuấn';

    const formatApiError = (status: number, rawError?: string) => {
      if (status === 409) {
        return locale === 'vi'
          ? 'Đường dẫn (slug) bài viết đã tồn tại, vui lòng đổi slug khác.'
          : 'This URL slug already exists for this language.';
      }
      if (rawError) return rawError;
      return locale === 'vi' ? 'Không thể lưu bài viết lên máy chủ.' : 'Unable to save article.';
    };

    setIsSavingPost(true);
    try {
      if (editingPost) {
        if (dbConnected) {
          const res = await apiFetch(`/api/posts/${encodeURIComponent(editingPost.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.item) {
            showToast(formatApiError(res.status, data?.error));
            return;
          }
          setPosts((prev) => prev.map((p) => (p.id === editingPost.id ? data.item : p)));
          recordAudit('content', t('editPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
          showToast(t('toastSavedPost'));
          setEditorModalOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        setPosts((prev) =>
          prev.map((p) =>
            p.id === editingPost.id
              ? { ...p, ...payload, updatedAt: todayStr }
              : p
          )
        );
        recordAudit('content', t('editPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
        showToast(t('toastSavedPost'));
        setEditorModalOpen(false);
      } else {
        if (dbConnected) {
          const res = await apiFetch('/api/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, author: authorName }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.item) {
            showToast(formatApiError(res.status, data?.error));
            return;
          }
          setPosts((prev) => [data.item, ...prev]);
          recordAudit('content', t('createPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
          showToast(t('toastCreatedPost'));
          setEditorModalOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        const created: ContentPost = {
          id: `post-${Date.now()}`,
          ...payload,
          views: 0,
          updatedAt: todayStr,
          author: authorName,
        };
        setPosts((prev) => [created, ...prev]);
        recordAudit('content', t('createPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
        showToast(t('toastCreatedPost'));
        setEditorModalOpen(false);
      }
    } catch {
      showToast(locale === 'vi' ? 'Lỗi kết nối máy chủ khi lưu bài viết.' : 'Network error while saving article.');
    } finally {
      setIsSavingPost(false);
    }
  };

  const parseDmyDateValue = (raw?: string): number => {
    if (!raw) return 0;
    const parts = raw.split('/');
    if (parts.length === 3) {
      const [dd, mm, yyyy] = parts.map((n) => Number.parseInt(n, 10));
      if (Number.isFinite(dd) && Number.isFinite(mm) && Number.isFinite(yyyy)) {
        return yyyy * 10000 + mm * 100 + dd;
      }
    }
    const ts = Date.parse(raw);
    return Number.isNaN(ts) ? 0 : ts;
  };

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const inTitles = Object.values(p.title ?? {}).some((v) => String(v ?? '').toLowerCase().includes(q));
      const inSlugs = Object.values(p.slug ?? {}).some((v) => String(v ?? '').toLowerCase().includes(q));
      return inTitles || inSlugs || (p.category ?? '').toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'views') return ((a.views ?? 0) - (b.views ?? 0)) * dir;
      if (sortKey === 'title') {
        const ta = resolveLocalized(a.title ?? {}, locale, defaultContentLocale);
        const tb = resolveLocalized(b.title ?? {}, locale, defaultContentLocale);
        return ta.localeCompare(tb) * dir;
      }
      return (parseDmyDateValue(a.updatedAt) - parseDmyDateValue(b.updatedAt)) * dir;
    });
  }, [posts, search, statusFilter, sortKey, sortDir, locale, defaultContentLocale]);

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

  const postCategoryNames = useMemo(() => {
    const names = categories
      .filter((c) => c.type === 'post')
      .map((c) => resolveLocalized(c.name, defaultContentLocale, defaultContentLocale))
      .filter(Boolean);
    const fallback = ['Khuyến mãi', 'Sản phẩm', 'Tin tức', 'Hướng dẫn'];
    const merged = names.length > 0 ? names : fallback;
    if (draftCategory && !merged.includes(draftCategory)) {
      return [...merged, draftCategory];
    }
    return merged;
  }, [categories, defaultContentLocale, draftCategory]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const triggerSkeletonPreview = () => {
    if (dbConnected) {
      void loadFromServer(true);
      return;
    }
    setIsLoadingList(true);
    window.setTimeout(() => setIsLoadingList(false), 650);
  };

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
          openCreatePost();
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
    [locale, configForm.defaultEditor, defaultContentLocale, orders]
  );

  const contentActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-post',
        label: t('actionCreatePost'),
        icon: Plus,
        primary: true,
        onSelect: openCreatePost,
      },
      {
        id: 'refresh-posts',
        label: t('actionRefresh'),
        icon: RefreshCw,
        primary: true,
        tone: 'neutral',
        onSelect: triggerSkeletonPreview,
      },
      {
        id: 'bulk-clear',
        label: `${t('actionClearSelection')} (${selectedIds.length})`,
        icon: X,
        disabled: selectedIds.length === 0,
        onSelect: () => setSelectedIds([]),
      },
      {
        id: 'export-posts',
        label: t('actionExportList'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-articles.csv',
            [
              t('colTitle'),
              t('fieldSlug'),
              t('colCategory'),
              t('colStatus'),
              t('colEditor'),
              t('colViews'),
              t('colUpdated'),
            ],
            filteredPosts.map((p) => [
              resolveLocalized(p.title, locale, defaultContentLocale),
              resolveLocalized(p.slug, locale, defaultContentLocale),
              p.category,
              statusMeta[p.status].text,
              p.editorPreference,
              p.views,
              p.updatedAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-posts-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-articles.json', {
            exportedAt: new Date().toISOString(),
            total: filteredPosts.length,
            items: filteredPosts,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, selectedIds.length, configForm.defaultEditor, defaultContentLocale, filteredPosts]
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

  const statusFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'published', label: t('filterPublished'), onSelect: () => setStatusFilter('published') },
      { id: 'draft', label: t('filterDraft'), onSelect: () => setStatusFilter('draft') },
      { id: 'scheduled', label: t('filterScheduled'), onSelect: () => setStatusFilter('scheduled') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const activeFilterLabel =
    statusFilter === 'all'
      ? t('filterAll')
      : statusFilter === 'published'
        ? t('filterPublished')
        : statusFilter === 'draft'
          ? t('filterDraft')
          : t('filterScheduled');

  const columns: GridColumn<ContentPost>[] = [
    {
      key: 'title',
      label: t('colTitle'),
      sortable: true,
      render: (item) => {
        const displayTitle = resolveLocalized(item.title, locale, defaultContentLocale);
        const displaySlug = resolveLocalized(item.slug, locale, defaultContentLocale);
        return (
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900 dark:text-slate-100">
              {displayTitle}
            </div>
            {displaySlug && (
              <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                /{displaySlug}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'category',
      label: t('colCategory'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">{item.category}</span>
      ),
    },
    {
      key: 'languages',
      label: t('colLanguages'),
      widthClass: 'w-32',
      render: (item) => {
        const filled = enabledLanguages.filter((l) => item.title[l.code]?.trim());
        return (
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            <span>{filled.map((l) => l.code.toUpperCase()).join(' · ')}</span>
            {filled.length < enabledLanguages.length && (
              <span className="text-amber-600 dark:text-amber-400">
                ({filled.length}/{enabledLanguages.length})
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => {
        const meta = statusMeta[item.status] ?? statusMeta.draft;
        return (
          <span className={cn('text-xs font-medium', meta.color)}>
            {meta.text}
          </span>
        );
      },
    },
    {
      key: 'editor',
      label: t('colEditor'),
      widthClass: 'w-24',
      render: (item) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {item.editorPreference === 'tiptap' ? 'TipTap' : 'TinyMCE'}
        </span>
      ),
    },
    {
      key: 'views',
      label: t('colViews'),
      align: 'right',
      sortable: true,
      widthClass: 'w-24',
      render: (item) => (
        <span className="text-xs text-slate-700 dark:text-slate-200">
          {(item.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'updatedAt',
      label: t('colUpdated'),
      align: 'right',
      sortable: true,
      widthClass: 'w-28',
      render: (item) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">{item.updatedAt}</span>
      ),
    },
  ];

  const { inline: mobileInlineActions, overflow: mobileOverflowActions } = useMemo(
    () => mobileActionLayout(mobileBarActions, 3),
    [mobileBarActions]
  );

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

      {/* Desktop Left Sidebar */}
      <aside
        className={cn(
          'relative z-20 hidden h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-[var(--tm-hairline)] bg-white/75 backdrop-blur-md transition-[width] duration-200 dark:bg-[#0e1117]/80 lg:flex',
          sidebarCollapsed ? 'w-[68px]' : 'w-[244px]'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200/70 px-3.5 dark:border-white/[0.07]">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <BrandIcon size="md" />
            {!sidebarCollapsed && (
              <span className="font-display truncate text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                {t('brand')}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/8 dark:hover:text-white"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2.5" aria-label={t('brand')}>
          {navGroups.map((group, groupIdx) => (
            <div key={group.id} className="flex flex-col gap-1">
              {!sidebarCollapsed ? (
                <div className="px-2.5 pb-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {group.label}
                </div>
              ) : (
                groupIdx > 0 && (
                  <div className="mx-2 my-1 border-t border-slate-200/70 dark:border-white/[0.07]" />
                )
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <Link
                    key={item.id}
                    href={getPathForTab(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium transition-colors whitespace-nowrap',
                      active
                        ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/18 dark:text-indigo-200'
                        : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100',
                      sidebarCollapsed && 'justify-center px-0'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex h-full w-72 flex-col border-r border-slate-200 bg-white dark:border-white/10 dark:bg-[#10131a]"
            >
              <div className="flex h-14 items-center justify-between border-b border-slate-200/80 px-4 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-600 font-display text-xs font-bold text-white">
                    TM
                  </div>
                  <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t('brand')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={t('closeMenu')}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex flex-1 flex-col gap-4 overflow-y-auto p-3">
                {navGroups.map((group) => (
                  <div key={group.id} className="flex flex-col gap-1">
                    <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <Link
                          key={item.id}
                          href={getPathForTab(item.id)}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            'flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors',
                            active
                              ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]'
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Glass Bar */}
        <header className="tm-chrome-glass sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 px-3 dark:border-white/[0.07] sm:h-14 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('openMenu')}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/8 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="hidden font-medium text-slate-700 dark:text-slate-200 sm:inline">
                {companyForm.brandName}
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100 sm:text-xs">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Global Command Palette Trigger (Ctrl/Cmd + K) */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label={t('cmdTitle')}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-md border border-slate-200/80 bg-white/70 px-2.5 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100 sm:h-8 sm:min-h-0 sm:min-w-0"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">{t('cmdTriggerLabel')}</span>
              <kbd className="hidden rounded border border-slate-200/90 bg-slate-100/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400 md:inline">
                ⌘K
              </kbd>
            </button>

            {/* Notification Bell Slideover Trigger */}
            <button
              type="button"
              onClick={() => setNotiSlideoverOpen(true)}
              aria-label={t('navNotifications')}
              className="relative inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/10 sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white dark:bg-indigo-400 dark:ring-[#0e1117] sm:top-1.5 sm:right-1.5"
                />
              )}
            </button>

            {/* Quick Settings & Appearance Slideover Trigger (Icon-Only) */}
            <button
              type="button"
              onClick={() => setQuickSettingsOpen(true)}
              title={t('quickSettingsBtn')}
              aria-label={t('quickSettingsTitle')}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/10 sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            {/* Account & Role-Based Sign-In Trigger (Icon-Only) */}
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
                <button
                  type="button"
                  onClick={toggle}
                  title={isAuthSignedIn && authUser ? authUser.displayName : t('accountMenuLabel')}
                  aria-label={t('accountMenuLabel')}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-slate-200/80 bg-white/70 text-xs font-normal text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 sm:min-h-0 sm:w-8 sm:min-w-0"
                >
                  {isAuthSignedIn && authUser ? (
                    <span className="font-display text-[11px] text-indigo-600 dark:text-indigo-400">
                      {authUser.displayName.slice(0, 2).toUpperCase()}
                    </span>
                  ) : (
                    <User className="h-4 w-4" />
                  )}
                </button>
              )}
            />
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* TAB 1: OVERVIEW */}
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
                      onClick={() => setPreviewPost(post)}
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
          <Page
            title={t('contentTitle')}
            subtitle={t('contentSubtitle')}
            actions={contentActions}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('contentSearchPlaceholder')}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            totalCount={filteredPosts.length}
            loading={isLoadingList}
            filters={
              <DropdownMenu
                actions={statusFilterActions}
                align="left"
                sheetTitle={t('colStatus')}
                widthClass="w-44"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
                  >
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {t('colStatus')}: {activeFilterLabel}
                    </span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </button>
                )}
              />
            }
            footerLeft={
              <span className="font-mono tabular-nums">
                {filteredPosts.length} / {posts.length} {t('recordsCount')}
                {selectedIds.length > 0 ? ` · ${t('selectedCount')} ${selectedIds.length}` : ''}
              </span>
            }
            footerRight={
              <span>
                {t('kpiLanguages')}: {enabledLanguages.map((l) => l.code.toUpperCase()).join(' · ')}
              </span>
            }
          >
            <GridList
              items={filteredPosts}
              columns={columns}
              viewMode={viewMode}
              loading={isLoadingList}
              selectable
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={handleSort}
              onRowClick={(item) => setPreviewPost(item)}
              rowActions={(item) => [
                {
                  id: 'preview',
                  label: locale === 'vi' ? 'Xem nhanh (Slideover)' : 'Quick view',
                  icon: Eye,
                  onSelect: () => setPreviewPost(item),
                },
                {
                  id: 'edit',
                  label: t('actionEdit'),
                  icon: Edit3,
                  onSelect: () => openEditPost(item),
                },
                {
                  id: 'toggle-publish',
                  label:
                    item.status === 'published' ? t('actionMoveToDraft') : t('actionPublishNow'),
                  icon: Globe,
                  onSelect: () => {
                    const prevStatus = item.status;
                    const nextStatus = item.status === 'published' ? 'draft' : 'published';
                    setPosts((prev) =>
                      prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p))
                    );
                    if (dbConnected) {
                      void apiFetch(`/api/posts/${encodeURIComponent(item.id)}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: nextStatus }),
                      })
                        .then(async (res) => {
                          if (!res.ok) {
                            setPosts((prev) =>
                              prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                            );
                            showToast(
                              locale === 'vi'
                                ? 'Không thể cập nhật trạng thái bài viết.'
                                : 'Unable to update article status.'
                            );
                            return;
                          }
                          const data = await res.json().catch(() => null);
                          if (data?.item) {
                            setPosts((prev) =>
                              prev.map((p) => (p.id === item.id ? data.item : p))
                            );
                          }
                          showToast(t('toastUpdatedStatus'));
                        })
                        .catch(() => {
                          setPosts((prev) =>
                            prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                          );
                          showToast(
                            locale === 'vi'
                              ? 'Lỗi kết nối khi cập nhật trạng thái.'
                              : 'Connection error updating status.'
                          );
                        });
                    } else {
                      showToast(t('toastUpdatedStatus'));
                    }
                  },
                },
                {
                  id: 'delete',
                  label: t('actionDelete'),
                  icon: Trash2,
                  tone: 'danger',
                  onSelect: () => setDeleteTarget(item),
                },
              ]}
              renderCard={(item, actionsMenu) => {
                const displayTitle = resolveLocalized(item.title ?? {}, locale, defaultContentLocale);
                const displaySlug = resolveLocalized(item.slug ?? {}, locale, defaultContentLocale);
                const filled = enabledLanguages.filter((l) => item.title?.[l.code]?.trim());
                const meta = statusMeta[item.status] ?? statusMeta.draft;
                return (
                  <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewPost(item)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="font-display line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {displayTitle}
                        </h3>
                        {displaySlug && (
                          <p className="mt-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            /{displaySlug}
                          </p>
                        )}
                      </button>
                      <div className="shrink-0">{actionsMenu}</div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <span className={cn('font-medium', meta.color)}>
                          {meta.text}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">
                          {filled.map((l) => l.code.toUpperCase()).join('/')}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums">
                        {(item.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}{' '}
                        {t('viewsUnit')} · {item.updatedAt}
                      </span>
                    </div>
                  </article>
                );
              }}
              emptyTitle={
                posts.length === 0
                  ? locale === 'vi'
                    ? 'Chưa có bài viết nào'
                    : 'No articles yet'
                  : undefined
              }
              emptyDescription={
                posts.length === 0
                  ? locale === 'vi'
                    ? 'Bắt đầu tạo bài viết đa ngôn ngữ đầu tiên để quản lý nội dung và xuất bản lên website.'
                    : 'Create your first multi-language article to manage and publish content.'
                  : undefined
              }
              emptyAction={
                posts.length === 0 && !search.trim() && statusFilter === 'all' ? (
                  <Button size="md" onClick={openCreatePost}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('actionCreatePost')}</span>
                  </Button>
                ) : (
                  <Button
                    size="md"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('all');
                    }}
                  >
                    {t('resetFilters')}
                  </Button>
                )
              }
            />
          </Page>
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
        </div>
      </div>

      {/* Mobile Bottom Action Bar */}
      <nav
        aria-label={t('pageActions')}
        className="tm-chrome-glass fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-between gap-2 border-t border-slate-200/80 px-3 pb-safe dark:border-white/[0.08] lg:hidden"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {mobileInlineActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onClick={act.onSelect}
                className={cn(
                  'inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-45 whitespace-nowrap',
                  act.tone === 'neutral'
                    ? 'border border-slate-200 bg-white/90 text-slate-800 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-100'
                    : 'bg-indigo-600 text-white active:bg-indigo-700'
                )}
              >
                {Icon && <Icon className="h-4 w-4 shrink-0" />}
                <span className="truncate">{act.label}</span>
              </button>
            );
          })}
        </div>

        {mobileOverflowActions.length > 0 && (
          <button
            type="button"
            onClick={() => setMobileOverflowOpen(true)}
            aria-label={t('moreActions')}
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white/90 text-slate-700 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        )}
      </nav>

      <BottomActionSheet
        open={mobileOverflowOpen}
        onClose={() => setMobileOverflowOpen(false)}
        title={t('pageActions')}
        actions={mobileOverflowActions}
      />

      {/* QUICK PREVIEW SLIDEOVER (keeps underlying list visible) */}
      <ResponsiveSlideover
        open={Boolean(previewPost)}
        onClose={() => setPreviewPost(null)}
        title={
          previewPost
            ? resolveLocalized(previewPost.title, locale, defaultContentLocale)
            : ''
        }
        description={
          previewPost
            ? `${previewPost.category} · ${(statusMeta[previewPost.status] ?? statusMeta.draft).text} · ${previewPost.updatedAt}`
            : undefined
        }
        size="md"
        footer={
          previewPost && (
            <>
              <Button variant="outline" size="lg" onClick={() => setPreviewPost(null)}>
                {t('close')}
              </Button>
              <Button size="lg" onClick={() => openEditPost(previewPost)}>
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </Button>
            </>
          )
        }
      >
        {previewPost && (
          <div className="space-y-5">
            <div>
              <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('colLanguages')}
              </h4>
              <div className="mt-2 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {enabledLanguages.map((lang) => {
                  const titleVal = previewPost.title[lang.code]?.trim();
                  const slugVal = previewPost.slug[lang.code]?.trim();
                  return (
                    <div
                      key={lang.code}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {lang.nativeName}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            ({lang.code})
                          </span>
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {titleVal || t('missingTranslationHint')}
                        </p>
                        {slugVal && (
                          <p className="truncate font-mono text-[11px] text-slate-400">
                            /{slugVal}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditPost(previewPost, lang.code)}
                        className="shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        {t('actionEdit')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('fieldContent')} ({locale.toUpperCase()})
              </h4>
              <div
                className="tm-editor-prose rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-200"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichHtml(
                    resolveLocalized(
                      previewPost.body,
                      locale,
                      defaultContentLocale,
                      `<p>${t('missingTranslationHint')}</p>`
                    )
                  ),
                }}
              />
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* ADD LANGUAGE SLIDEOVER */}
      <ResponsiveSlideover
        open={addLangSlideoverOpen}
        onClose={() => setAddLangSlideoverOpen(false)}
        title={t('langQuickAddTitle')}
        description={t('langQuickAddSubtitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddLangSlideoverOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!newLangCode.trim()}
              onClick={() => handleAddCustomLanguage()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('langAddBtn')}
            </button>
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
                  className="flex min-h-[46px] items-center justify-between rounded-md border border-slate-200/90 px-3.5 py-2 text-left text-sm transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-white/10 dark:hover:bg-white/[0.04]"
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

      {/* MULTI-LANGUAGE CONTENT EDITOR MODAL */}
      <ResponsiveModal
        open={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        title={editingPost ? t('editPost') : t('createPost')}
        description={t('editorModalDesc')}
        size="xl"
        footer={
          <>
            <Button
              variant="outline"
              size="lg"
              disabled={isSavingPost}
              onClick={() => setEditorModalOpen(false)}
            >
              {t('close')}
            </Button>
            <Button size="lg" disabled={isSavingPost} onClick={() => void handleSavePost()}>
              {isSavingPost
                ? locale === 'vi'
                  ? 'Đang lưu...'
                  : 'Saving...'
                : t('savePost')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Dynamic Multi-Language Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('editingLocaleHint')}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {enabledLanguages.map((lang) => {
                const hasValue = Boolean(draftTitle[lang.code]?.trim());
                const active = editingLocale === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setEditingLocale(lang.code)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/12'
                    )}
                  >
                    <span>{lang.nativeName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {hasValue ? '✓' : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldTitle')} ({editingLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftTitle[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftTitle((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder={t('fieldTitlePlaceholder')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSlug')} ({editingLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftSlug[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftSlug((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder={t('fieldSlugPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldCategory')}
                </span>
                <AppSelect
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  {postCategoryNames.map((catName) => (
                    <option key={catName} value={catName}>
                      {catName}
                    </option>
                  ))}
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Định dạng bài viết
                </span>
                <AppSelect
                  value={draftFormat}
                  onChange={(e) => setDraftFormat(e.target.value as PostFormatType)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="standard">Chuẩn (Standard)</option>
                  <option value="gallery">Thư viện ảnh (Gallery)</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio / Podcast</option>
                  <option value="quote">Trích dẫn (Quote)</option>
                  <option value="link">Liên kết (Link)</option>
                  <option value="dynamic">Tùy biến (Dynamic)</option>
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldStatus')}
                </span>
                <AppSelect
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ContentPost['status'])}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="draft">{t('statusDraft')}</option>
                  <option value="published">{t('statusPublished')}</option>
                  <option value="scheduled">{t('statusScheduled')}</option>
                </AppSelect>
              </label>
            </div>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tóm tắt ngắn (Excerpt - {editingLocale.toUpperCase()})
              </span>
              <AppTextarea
                rows={2}
                maxLength={500}
                value={draftExcerpt[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftExcerpt((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder="Mô tả ngắn hiển thị trên thẻ bài viết & SEO..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Ảnh đại diện (Thumbnail URL)
              </span>
              <AppInput
                type="url"
                maxLength={500}
                value={draftThumbnail}
                onChange={(e) => setDraftThumbnail(e.target.value)}
                placeholder="https://.../cover.jpg"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Thẻ (Tags, phân cách bằng dấu phẩy)
              </span>
              <AppInput
                type="text"
                maxLength={300}
                value={draftTagsText}
                onChange={(e) => setDraftTagsText(e.target.value)}
                placeholder="tin-tuc, khuyen-mai, huong-dan"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            {draftFormat === 'gallery' && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Danh sách URL ảnh thư viện (mỗi dòng 1 URL)
                </span>
                <AppTextarea
                  rows={3}
                  maxLength={2000}
                  value={draftGalleryText}
                  onChange={(e) => setDraftGalleryText(e.target.value)}
                  placeholder="https://.../img1.jpg&#10;https://.../img2.jpg"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}

            {(draftFormat === 'video' || draftFormat === 'audio') && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {draftFormat === 'video' ? 'URL Video (YouTube / MP4)' : 'URL Audio / Podcast'}
                </span>
                <AppInput
                  type="url"
                  maxLength={500}
                  value={draftMediaUrl}
                  onChange={(e) => setDraftMediaUrl(e.target.value)}
                  placeholder={draftFormat === 'video' ? 'https://www.youtube.com/watch?v=...' : 'https://.../audio.mp3'}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}

            {draftFormat === 'quote' && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Nội dung trích dẫn
                  </span>
                  <AppInput
                    type="text"
                    maxLength={500}
                    value={draftQuoteText[editingLocale] ?? ''}
                    onChange={(e) =>
                      setDraftQuoteText((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                    }
                    placeholder="Nhập câu trích dẫn nổi bật..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Tác giả trích dẫn
                  </span>
                  <AppInput
                    type="text"
                    maxLength={120}
                    value={draftQuoteAuthor}
                    onChange={(e) => setDraftQuoteAuthor(e.target.value)}
                    placeholder="Tên tác giả / Nguồn"
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
              </>
            )}

            {draftFormat === 'link' && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Liên kết đích (External Link URL)
                </span>
                <AppInput
                  type="url"
                  maxLength={500}
                  value={draftLinkUrl}
                  onChange={(e) => setDraftLinkUrl(e.target.value)}
                  placeholder="https://example.com/resource"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}
          </div>

          <RichTextEditor
            key={`${editingPost?.id ?? 'new'}-${editingLocale}`}
            value={draftBody[editingLocale] ?? ''}
            onChange={(html) =>
              setDraftBody((prev) => ({ ...prev, [editingLocale]: html }))
            }
            engine={draftEngine}
            onEngineChange={setDraftEngine}
            allowEngineSwitch={configForm.allowEditorSwitch}
          />
        </div>
      </ResponsiveModal>

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const deletedPost = deleteTarget;
          const targetId = deleteTarget.id;
          const deletedTitle = resolveLocalized(deleteTarget.title ?? {}, locale, defaultContentLocale);
          setPosts((prev) => prev.filter((p) => p.id !== targetId));
          setSelectedIds((prev) => prev.filter((id) => id !== targetId));
          setDeleteTarget(null);
          if (dbConnected) {
            void apiFetch(`/api/posts/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            })
              .then((res) => {
                if (!res.ok) {
                  setPosts((prev) => [deletedPost, ...prev]);
                  showToast(
                    locale === 'vi'
                      ? 'Không thể xóa bài viết khỏi cơ sở dữ liệu.'
                      : 'Unable to delete article from database.'
                  );
                  return;
                }
                recordAudit('content', t('actionDelete'), deletedTitle, targetId, 'warning');
                showToast(t('toastDeletedPost'));
              })
              .catch(() => {
                setPosts((prev) => [deletedPost, ...prev]);
                showToast(
                  locale === 'vi'
                    ? 'Lỗi kết nối khi xóa bài viết.'
                    : 'Network error deleting article.'
                );
              });
          } else {
            recordAudit('content', t('actionDelete'), deletedTitle, targetId, 'warning');
            showToast(t('toastDeletedPost'));
          }
        }}
        title={t('deleteConfirmTitle')}
        message={
          deleteTarget
            ? `${resolveLocalized(deleteTarget.title ?? {}, locale, defaultContentLocale)}`
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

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
              <button
                type="button"
                onClick={() => void handleMarkAllNotificationsRead()}
                className="min-h-[40px] rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
              >
                {t('actionMarkAllRead')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setNotiSlideoverOpen(false);
                setActiveTab('notifications');
              }}
              className="btn-glass-primary min-h-[40px] px-4"
            >
              {t('viewAll')}
            </button>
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
      <QuickSettingsSlideover
        open={quickSettingsOpen}
        onClose={() => setQuickSettingsOpen(false)}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={setSidebarCollapsed}
        onOpenLanguages={() => setActiveTab('languages')}
        onReloadData={() => loadFromServer(true)}
        showToast={showToast}
      />

      {/* GLOBAL COMMAND PALETTE (Ctrl/Cmd + K) */}
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={
          [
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
                openCreatePost();
              },
            },
            {
              id: 'quick-appearance',
              group: 'quick',
              label: t('quickSettingsTitle'),
              subtitle: t('quickSettingsDesc'),
              icon: SlidersHorizontal,
              keywords: 'dark light theme appearance accent cache cai dat nhanh giao dien sang toi xoa cache',
              onSelect: () => setQuickSettingsOpen(true),
            },
            {
              id: 'quick-lang',
              group: 'quick',
              label: locale === 'vi' ? 'Switch to English (EN)' : 'Chuyển sang Tiếng Việt (VI)',
              icon: Globe,
              keywords: 'language ngon ngu vi en',
              onSelect: () => setLocale(locale === 'vi' ? 'en' : 'vi'),
            },
            ...navItems.map(
              (nav): CommandItem => ({
                id: `nav-${nav.id}`,
                group: 'nav',
                label: nav.label,
                icon: nav.icon,
                keywords: nav.id,
                onSelect: () => setActiveTab(nav.id),
              })
            ),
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
                  setPreviewPost(p);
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
