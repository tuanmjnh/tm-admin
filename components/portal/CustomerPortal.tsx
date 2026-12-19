'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Clock,
  Globe,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  PackageCheck,
  Search,
  Send,
  ShieldCheck,
  Sun,
  Truck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { ProfileSecuritySlideover } from '@/components/auth/ProfileSecuritySlideover';
import { UserAvatar } from '@/components/auth/UserAvatar';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { AppLoadingScreen } from '@/components/tm-ui/AppLoadingScreen';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import {
  formatVnd,
  type InquiryItem,
  type OrderItem,
  type QuotationItem,
  type QuotationStatus,
} from '@/components/admin/types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface LookupOrderResult {
  orderCode: string;
  customerLabel: string;
  channel: OrderItem['channel'];
  status: OrderItem['status'];
  paymentStatus: OrderItem['paymentStatus'];
  subtotal: number;
  discount: number;
  total: number;
  items: Array<{
    sku: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  createdAt: string;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

export function CustomerPortal() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, authenticated, loading: authLoading, getAuthHeader, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'track' | 'quotations' | 'inquiry'>('track');
  const [securityOpen, setSecurityOpen] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated || !user) {
      router.replace('/login');
      return;
    }
    if (user.role === 'supplier') {
      router.replace('/supplier');
    }
  }, [authLoading, authenticated, user, router]);

  // Authenticated customer's own order history & quotations (server-scoped)
  const [myOrders, setMyOrders] = useState<LookupOrderResult[]>([]);
  const [loadingMyOrders, setLoadingMyOrders] = useState(false);
  const [myQuotations, setMyQuotations] = useState<QuotationItem[]>([]);
  const [loadingMyQuotations, setLoadingMyQuotations] = useState(false);
  const [quotationFeedback, setQuotationFeedback] = useState<string | null>(null);
  const [quotationActionTarget, setQuotationActionTarget] = useState<{
    quotation: QuotationItem;
    action: 'accept' | 'reject';
  } | null>(null);
  const [respondingQuotation, setRespondingQuotation] = useState(false);

  // Track Order state
  const [orderCode, setOrderCode] = useState('');
  const [orderPhone, setOrderPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupOrder, setLookupOrder] = useState<LookupOrderResult | null>(null);

  useEffect(() => {
    if (!authenticated || !user || (user.role !== 'customer' && user.role !== 'admin')) {
      return;
    }
    let cancelled = false;
    async function fetchAccountData() {
      setLoadingMyOrders(true);
      setLoadingMyQuotations(true);
      try {
        const [ordersRes, quotesRes] = await Promise.all([
          fetch('/api/v1/portal/my-orders', {
            headers: getAuthHeader(),
            cache: 'no-store',
          }),
          fetch('/api/v1/portal/my-quotations', {
            headers: getAuthHeader(),
            cache: 'no-store',
          }),
        ]);
        if (!cancelled && ordersRes.ok) {
          const data = await ordersRes.json();
          if (Array.isArray(data?.items)) {
            setMyOrders(data.items as LookupOrderResult[]);
          }
        }
        if (!cancelled && quotesRes.ok) {
          const data = await quotesRes.json();
          if (Array.isArray(data?.items)) {
            setMyQuotations(data.items as QuotationItem[]);
          }
        }
      } catch {
        // Keep current state on transient network failure
      } finally {
        if (!cancelled) {
          setLoadingMyOrders(false);
          setLoadingMyQuotations(false);
        }
      }
    }
    void fetchAccountData();
    return () => {
      cancelled = true;
    };
  }, [authenticated, user, getAuthHeader]);

  // Inquiry Form state
  const [inqType, setInqType] = useState<InquiryItem['type']>('contact');
  const [inqName, setInqName] = useState(user?.displayName ?? '');
  const [inqCompany, setInqCompany] = useState('');
  const [inqPhone, setInqPhone] = useState('');
  const [inqEmail, setInqEmail] = useState(user?.email ?? '');
  const [inqSubject, setInqSubject] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [submittingInq, setSubmittingInq] = useState(false);
  const [inqError, setInqError] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  const orderStatusSteps: Array<{
    key: Exclude<OrderItem['status'], 'cancelled'>;
    label: string;
    icon: typeof Clock;
  }> = [
    { key: 'pending', label: t('orderStatusPending'), icon: Clock },
    { key: 'confirmed', label: t('orderStatusConfirmed'), icon: CheckCircle2 },
    { key: 'shipping', label: t('orderStatusShipping'), icon: Truck },
    { key: 'completed', label: t('orderStatusCompleted'), icon: PackageCheck },
  ];

  const channelLabel: Record<OrderItem['channel'], string> = {
    pos: t('orderChannelPos'),
    website: t('orderChannelWebsite'),
    wholesale: t('orderChannelWholesale'),
  };

  const paymentLabel: Record<OrderItem['paymentStatus'], { text: string; color: string }> = {
    unpaid: { text: t('paymentUnpaid'), color: 'text-amber-600 dark:text-amber-400' },
    partial: { text: t('paymentPartial'), color: 'text-sky-600 dark:text-sky-400' },
    paid: { text: t('paymentPaid'), color: 'text-emerald-600 dark:text-emerald-400' },
    refunded: { text: t('paymentRefunded'), color: 'text-slate-500 dark:text-slate-400' },
  };

  const quotationStatusMeta: Record<
    QuotationStatus,
    { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }
  > = {
    draft: { label: t('quotationStatusDraft'), tone: 'neutral' },
    sent: { label: t('quotationStatusSent'), tone: 'info' },
    accepted: { label: t('quotationStatusAccepted'), tone: 'success' },
    rejected: { label: t('quotationStatusRejected'), tone: 'danger' },
    expired: { label: t('quotationStatusExpired'), tone: 'warning' },
    converted: { label: t('quotationStatusConverted'), tone: 'success' },
  };

  const handleConfirmQuotationAction = async () => {
    if (!quotationActionTarget || respondingQuotation) return;
    setRespondingQuotation(true);
    setQuotationFeedback(null);
    try {
      const res = await fetch('/api/v1/portal/my-quotations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader(),
        },
        body: JSON.stringify({
          quotationId: quotationActionTarget.quotation.id,
          action: quotationActionTarget.action,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.item) {
        const updated = data.item as QuotationItem;
        setMyQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
        setQuotationFeedback(t('portalQuotationUpdated'));
      } else {
        setQuotationFeedback(data?.error || t('portalApiError'));
      }
    } catch {
      setQuotationFeedback(t('portalApiError'));
    } finally {
      setRespondingQuotation(false);
      setQuotationActionTarget(null);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = orderCode.trim().toUpperCase();
    const phone = normalizePhone(orderPhone);
    if (!code || phone.length < 4) {
      setLookupOrder(null);
      setLookupError(t('portalTrackNotFound'));
      return;
    }

    setSearching(true);
    setLookupError('');
    setLookupOrder(null);

    try {
      const res = await fetch(
        `/api/v1/public/orders/lookup?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.found && data.order) {
          setLookupOrder(data.order);
          setSearching(false);
          return;
        }
      }
      if (res.status === 404) {
        setLookupError(t('portalTrackNotFound'));
      } else {
        setLookupError(t('portalApiError'));
      }
    } catch {
      setLookupError(t('portalApiError'));
    } finally {
      setSearching(false);
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inqName.trim() || !inqSubject.trim() || !inqMessage.trim()) return;
    setSubmittingInq(true);
    setInqError('');

    const payload = {
      type: inqType,
      customerName: inqName.trim(),
      company: inqCompany.trim(),
      phone: inqPhone.trim(),
      email: inqEmail.trim(),
      subject: inqSubject.trim(),
      message: inqMessage.trim(),
    };

    try {
      const res = await fetch('/api/v1/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setSubmittedTicket(data?.ticketCode || '');
        setInqSubject('');
        setInqMessage('');
        setSubmittingInq(false);
        return;
      }
      if (res.status === 400) {
        setInqError(
          locale === 'vi'
            ? 'Vui lòng kiểm tra lại thông tin liên hệ và nội dung yêu cầu.'
            : 'Please check your contact information and inquiry details.'
        );
      } else {
        setInqError(t('portalApiError'));
      }
    } catch {
      setInqError(t('portalApiError'));
    } finally {
      setSubmittingInq(false);
    }
  };

  const currentStepIdx = lookupOrder
    ? orderStatusSteps.findIndex((s) => s.key === lookupOrder.status)
    : -1;

  if (authLoading || !authenticated || !user) {
    return (
      <div className="min-h-screen w-full">
        <AppLoadingScreen variant="splash" phase="workspace" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100">
      <AppBackdrop />

      {/* Top Glass Bar */}
      <header className="tm-chrome-glass sticky top-0 z-30 border-b border-[var(--tm-hairline)]">
        <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandIcon size="md" />
            <span className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              {t('navCustomerPortal')}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="uppercase">{locale}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t('toggleTheme')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200/90 bg-white/80 text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/10"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {authenticated && user ? (
              <div className="flex items-center gap-1.5">
                {(user.role === 'admin' || user.role === 'staff') && (
                  <Link
                    href="/"
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t('portalBackToAdmin')}</span>
                  </Link>
                )}
                <span className="hidden text-xs font-medium text-slate-600 dark:text-slate-300 md:inline">
                  {user.displayName}
                  {user.linkedEntityCode ? ` · ${user.linkedEntityCode}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setSecurityOpen(true)}
                  title={t('profileSecurityTitle')}
                  aria-label={t('profileSecurityTitle')}
                  className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200/90 bg-white/80 text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  {user.avatar ? (
                    <UserAvatar
                      src={user.avatar}
                      displayName={user.displayName}
                      email={user.email}
                      size="sm"
                      className="h-full w-full border-0"
                    />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('accountSignOutAction')}</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{t('authBtnSignIn')}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Header */}
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {t('portalTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            {t('portalSubtitle')}
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200/90 bg-white/75 p-1 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 rounded-md px-4 text-xs font-normal transition-colors',
              activeTab === 'track'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            <Search className="h-3.5 w-3.5" />
            <span>{t('portalTabTrack')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('quotations')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 rounded-md px-4 text-xs font-normal transition-colors',
              activeTab === 'quotations'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>
              {t('portalTabQuotations')} ({myQuotations.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inquiry')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 rounded-md px-4 text-xs font-normal transition-colors',
              activeTab === 'inquiry'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{t('portalTabInquiry')}</span>
          </button>
        </div>

        {activeTab === 'track' ? (
          <div className="space-y-4">
            {authenticated && user && (user.role === 'customer' || user.role === 'admin') && (
              <BentoCard
                title={locale === 'vi' ? 'Đơn hàng gắn với tài khoản của bạn' : 'Your Account Orders'}
                subtitle={
                  locale === 'vi'
                    ? `Hiển thị tự động theo tài khoản ${user.email}`
                    : `Automatically scoped to ${user.email}`
                }
                flush
              >
                {loadingMyOrders ? (
                  <div className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi' ? 'Đang tải danh sách đơn hàng...' : 'Loading your orders...'}
                  </div>
                ) : myOrders.length === 0 ? (
                  <div className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi'
                      ? 'Chưa có đơn hàng nào khớp trực tiếp với email hoặc mã khách hàng của bạn. Bạn vẫn có thể tra cứu nhanh bằng mã đơn bên dưới.'
                      : 'No orders matched your account email or customer code yet. You can still look up any order by code below.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {myOrders.map((ord) => (
                      <button
                        key={ord.orderCode}
                        type="button"
                        onClick={() => {
                          setLookupOrder(ord);
                          setLookupError('');
                        }}
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {ord.orderCode}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {ord.createdAt} · {ord.items.length}{' '}
                            {locale === 'vi' ? 'sản phẩm' : 'items'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatVnd(ord.total, locale)}
                          </div>
                          <div className={cn('mt-0.5 text-[11px] font-medium', paymentLabel[ord.paymentStatus].color)}>
                            {paymentLabel[ord.paymentStatus].text}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </BentoCard>
            )}

            <BentoCard>
              <form onSubmit={(e) => void handleTrackOrder(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('portalOrderCodeLabel')}
                    </span>
                    <AppInput
                      type="text"
                      value={orderCode}
                      onChange={(e) => setOrderCode(e.target.value)}
                      placeholder="DH-2611-4821"
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('portalPhoneLabel')}
                    </span>
                    <AppInput
                      type="text"
                      value={orderPhone}
                      onChange={(e) => setOrderPhone(e.target.value)}
                      placeholder="0908 421 890"
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={searching || !orderCode.trim() || !orderPhone.trim()}
                    className="btn-glass-primary !h-9 gap-2 px-4 disabled:opacity-45"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{t('portalTrackBtn')}</span>
                  </button>
                </div>
              </form>

              {lookupError && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}
            </BentoCard>

            {lookupOrder && (
              <BentoCard>
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
                    <div>
                      <div className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                        {lookupOrder.orderCode}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{lookupOrder.customerLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{channelLabel[lookupOrder.channel]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{lookupOrder.createdAt}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={cn(
                          'text-xs font-semibold',
                          paymentLabel[lookupOrder.paymentStatus].color
                        )}
                      >
                        {paymentLabel[lookupOrder.paymentStatus].text}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatVnd(lookupOrder.total, locale)}
                      </div>
                    </div>
                  </div>

                  {/* Status Timeline */}
                  {lookupOrder.status === 'cancelled' ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50/60 p-3.5 text-xs font-medium text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>{t('orderStatusCancelled')}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {orderStatusSteps.map((step, idx) => {
                        const StepIcon = step.icon;
                        const reached = idx <= currentStepIdx;
                        const current = idx === currentStepIdx;
                        return (
                          <div
                            key={step.key}
                            className={cn(
                              'flex items-center gap-2.5 rounded-xl border p-3 transition-colors',
                              current
                                ? 'border-indigo-500/60 bg-indigo-50/70 dark:border-indigo-400/40 dark:bg-indigo-500/12'
                                : reached
                                  ? 'border-emerald-200/90 bg-emerald-50/40 dark:border-emerald-500/20 dark:bg-emerald-500/[0.06]'
                                  : 'border-slate-200/80 bg-slate-50/40 opacity-60 dark:border-white/[0.06] dark:bg-white/[0.02]'
                            )}
                          >
                            <StepIcon
                              className={cn(
                                'h-4 w-4 shrink-0',
                                current
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : reached
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400'
                              )}
                            />
                            <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Line Items */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-400">
                          <th className="px-3.5 py-2.5">{t('colProduct')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('fieldQuantity')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('colPrice')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('colTotal')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                        {lookupOrder.items.map((item, idx) => (
                          <tr key={`${item.sku}-${idx}`}>
                            <td className="px-3.5 py-2.5">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {item.productName}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {item.sku}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {item.quantity}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {formatVnd(item.unitPrice, locale)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                              {formatVnd(item.lineTotal, locale)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Totals Summary */}
                  <div className="ml-auto max-w-xs space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>{t('orderSubtotal')}</span>
                      <span className="font-mono tabular-nums">
                        {formatVnd(lookupOrder.subtotal, locale)}
                      </span>
                    </div>
                    {lookupOrder.discount > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>{t('posDiscount')}</span>
                        <span className="font-mono tabular-nums">
                          -{formatVnd(lookupOrder.discount, locale)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200/80 pt-2 text-sm font-semibold text-slate-900 dark:border-white/[0.08] dark:text-white">
                      <span>{t('colTotal')}</span>
                      <span className="font-mono tabular-nums">
                        {formatVnd(lookupOrder.total, locale)}
                      </span>
                    </div>
                  </div>
                </div>
              </BentoCard>
            )}
          </div>
        ) : activeTab === 'quotations' ? (
          <div className="space-y-4">
            {quotationFeedback && (
              <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-2.5 text-xs text-indigo-700 dark:text-indigo-300">
                {quotationFeedback}
              </div>
            )}

            {loadingMyQuotations ? (
              <BentoCard>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {locale === 'vi' ? 'Đang tải danh sách báo giá...' : 'Loading quotations...'}
                </p>
              </BentoCard>
            ) : myQuotations.length === 0 ? (
              <BentoCard>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('portalQuotationEmpty')}
                </p>
              </BentoCard>
            ) : (
              myQuotations.map((quote) => {
                const stMeta = quotationStatusMeta[quote.status] ?? quotationStatusMeta.sent;
                return (
                  <BentoCard key={quote.id}>
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--tm-hairline)] pb-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-medium text-indigo-600 dark:text-indigo-400">
                              {quote.quotationCode}
                            </span>
                            <StatusBadge label={stMeta.label} tone={stMeta.tone} dot />
                          </div>
                          {quote.title && (
                            <h3 className="mt-1 text-xs font-medium text-slate-900 dark:text-white">
                              {quote.title}
                            </h3>
                          )}
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {quote.createdAt}
                            {quote.validUntil
                              ? ` · ${t('quotationColValidUntil')}: ${quote.validUntil.slice(0, 10)}`
                              : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-base font-medium tabular-nums text-slate-900 dark:text-white">
                            {formatVnd(quote.total, locale)}
                          </div>
                          {quote.convertedOrderCode && (
                            <div className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                              {t('quotationConvertedOrder')}: {quote.convertedOrderCode}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-[var(--tm-hairline)]">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              <th className="px-3 py-2">{t('colProduct')}</th>
                              <th className="px-3 py-2 text-right">{t('fieldQuantity')}</th>
                              <th className="px-3 py-2 text-right">{t('colPrice')}</th>
                              <th className="px-3 py-2 text-right">{t('colTotal')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--tm-hairline)]">
                            {quote.items.map((line, idx) => (
                              <tr key={`${line.sku}-${idx}`}>
                                <td className="px-3 py-2">
                                  <div className="font-medium text-slate-900 dark:text-slate-100">
                                    {line.productName}
                                  </div>
                                  {line.sku && (
                                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                      {line.sku}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {line.quantity}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {formatVnd(line.unitPrice, locale)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                  {formatVnd(line.lineTotal, locale)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {quote.note && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{quote.note}</p>
                      )}

                      {quote.status === 'sent' && (
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setQuotationActionTarget({ quotation: quote, action: 'reject' })
                            }
                            className="h-8 rounded-md font-normal text-red-600 hover:text-red-700 dark:text-red-400"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{t('portalQuotationReject')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              setQuotationActionTarget({ quotation: quote, action: 'accept' })
                            }
                            className="h-8 rounded-md bg-emerald-600 font-normal text-white hover:bg-emerald-500"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{t('portalQuotationAccept')}</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  </BentoCard>
                );
              })
            )}
          </div>
        ) : (
          <BentoCard>
            {submittedTicket ? (
              <div className="space-y-4 py-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {t('portalInquirySuccess')}
                  </p>
                  <p className="font-mono text-lg font-bold tracking-wide text-indigo-600 dark:text-indigo-400">
                    {submittedTicket}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <span>{locale === 'vi' ? 'Gửi yêu cầu khác' : 'Submit another inquiry'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitInquiry(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('inqColType')}
                    </span>
                    <AppSelect
                      value={inqType}
                      onChange={(e) => setInqType(e.target.value as InquiryItem['type'])}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    >
                      <option value="contact">{t('inqTypeContact')}</option>
                      <option value="wholesale">{t('inqTypeWholesale')}</option>
                      <option value="warranty">{t('inqTypeWarranty')}</option>
                      <option value="support">{t('inqTypeSupport')}</option>
                    </AppSelect>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('fieldCustomerName')} *
                    </span>
                    <AppInput
                      type="text"
                      required
                      value={inqName}
                      onChange={(e) => setInqName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('inqFieldCompany')}
                    </span>
                    <AppInput
                      type="text"
                      value={inqCompany}
                      onChange={(e) => setInqCompany(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('fieldPhone')}
                      </span>
                      <AppInput
                        type="text"
                        value={inqPhone}
                        onChange={(e) => setInqPhone(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('fieldEmail')}
                      </span>
                      <AppInput
                        type="email"
                        value={inqEmail}
                        onChange={(e) => setInqEmail(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                      />
                    </label>
                  </div>
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('inqFieldSubject')} *
                  </span>
                  <AppInput
                    type="text"
                    required
                    value={inqSubject}
                    onChange={(e) => setInqSubject(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('inqFieldMessage')} *
                  </span>
                  <AppTextarea
                    rows={4}
                    required
                    value={inqMessage}
                    onChange={(e) => setInqMessage(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                {inqError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{inqError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={
                      submittingInq ||
                      !inqName.trim() ||
                      !inqSubject.trim() ||
                      !inqMessage.trim()
                    }
                    className="btn-glass-primary !h-9 gap-2 px-4 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{t('portalSubmitInquiryBtn')}</span>
                  </button>
                </div>
              </form>
            )}
          </BentoCard>
        )}
      </main>

      <ConfirmModal
        open={Boolean(quotationActionTarget)}
        onClose={() => {
          if (!respondingQuotation) setQuotationActionTarget(null);
        }}
        onConfirm={() => void handleConfirmQuotationAction()}
        title={
          quotationActionTarget?.action === 'accept'
            ? t('portalQuotationAcceptTitle')
            : t('portalQuotationRejectTitle')
        }
        message={
          quotationActionTarget
            ? `${quotationActionTarget.quotation.quotationCode} (${formatVnd(quotationActionTarget.quotation.total, locale)}). ${
                quotationActionTarget.action === 'accept'
                  ? t('portalQuotationAcceptDesc')
                  : t('portalQuotationRejectDesc')
              }`
            : ''
        }
        confirmLabel={
          quotationActionTarget?.action === 'accept'
            ? t('portalQuotationAccept')
            : t('portalQuotationReject')
        }
        danger={quotationActionTarget?.action === 'reject'}
      />

      {securityOpen && (
        <ProfileSecuritySlideover
          open={securityOpen}
          onClose={() => setSecurityOpen(false)}
          showToast={(msg) => toast(msg)}
        />
      )}
    </div>
  );
}
