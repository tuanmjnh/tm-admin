'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardList,
  FileText,
  Globe,
  LogIn,
  LogOut,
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
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import { formatVnd, type PurchaseOrderItem } from '@/components/admin/types';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface LookupPoResult {
  poCode: string;
  supplierName: string;
  supplierCode: string;
  warehouseName?: string;
  status: PurchaseOrderItem['status'];
  total: number;
  receivedAt: string | null;
  items: Array<{
    sku: string;
    productName: string;
    quantity: number;
    receivedQuantity?: number;
    unitCost: number;
    lineTotal: number;
  }>;
  createdAt: string;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

export function SupplierPortal() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, authenticated, loading: authLoading, getAuthHeader, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'track' | 'notice'>('track');
  const [securityOpen, setSecurityOpen] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated || !user) {
      router.replace('/login');
      return;
    }
    if (user.role === 'customer') {
      router.replace('/portal');
    }
  }, [authLoading, authenticated, user, router]);

  // Authenticated supplier's own POs (server-scoped)
  const [myPos, setMyPos] = useState<LookupPoResult[]>([]);
  const [loadingMyPos, setLoadingMyPos] = useState(false);

  // Track PO state
  const [poCode, setPoCode] = useState('');
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupPo, setLookupPo] = useState<LookupPoResult | null>(null);

  useEffect(() => {
    if (!authenticated || !user || (user.role !== 'supplier' && user.role !== 'admin')) {
      return;
    }
    let cancelled = false;
    async function fetchMyPos() {
      setLoadingMyPos(true);
      try {
        const res = await fetch('/api/v1/portal/my-purchase-orders', {
          headers: getAuthHeader(),
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.items)) {
          setMyPos(data.items as LookupPoResult[]);
        }
      } catch {
        // Ignore transient offline error
      } finally {
        if (!cancelled) setLoadingMyPos(false);
      }
    }
    void fetchMyPos();
    return () => {
      cancelled = true;
    };
  }, [authenticated, user, getAuthHeader]);

  // Dispatch / Quotation Notice state
  const [contactName, setContactName] = useState(user?.displayName ?? '');
  const [companyName, setCompanyName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [ticketCode, setTicketCode] = useState<string | null>(null);

  const poSteps: Array<{
    key: Exclude<PurchaseOrderItem['status'], 'cancelled'>;
    label: string;
    icon: typeof FileText;
  }> = [
    { key: 'draft', label: t('poStatusDraft'), icon: FileText },
    { key: 'ordered', label: t('poStatusOrdered'), icon: Truck },
    { key: 'partial', label: t('poStatusPartial'), icon: ClipboardList },
    { key: 'received', label: t('poStatusReceived'), icon: PackageCheck },
  ];

  const handleTrackPo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = poCode.trim().toUpperCase();
    const digits = normalizePhone(phone);
    if (!code || digits.length < 4) {
      setLookupPo(null);
      setLookupError(t('supplierTrackNotFound'));
      return;
    }

    setSearching(true);
    setLookupError('');
    setLookupPo(null);

    try {
      const res = await fetch(
        `/api/v1/public/supplier/orders?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(digits)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.found && data.purchaseOrder) {
          setLookupPo(data.purchaseOrder);
          setSearching(false);
          return;
        }
      }
      if (res.status === 404) {
        setLookupError(t('supplierTrackNotFound'));
      } else {
        setLookupError(t('portalApiError'));
      }
    } catch {
      setLookupError(t('portalApiError'));
    } finally {
      setSearching(false);
    }
  };

  const handleSubmitNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !subject.trim() || !message.trim()) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      const res = await fetch('/api/v1/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'wholesale',
          customerName: contactName.trim(),
          company: companyName.trim(),
          phone: contactPhone.trim(),
          email: contactEmail.trim(),
          subject: `[NCC] ${subject.trim()}`,
          message: message.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTicketCode(data?.ticketCode || '');
        setSubject('');
        setMessage('');
        setSubmitting(false);
        return;
      }
      if (res.status === 400) {
        setSubmitError(
          locale === 'vi'
            ? 'Vui lòng điền đầy đủ thông tin liên hệ và nội dung.'
            : 'Please fill in all required contact and message fields.'
        );
      } else {
        setSubmitError(t('portalApiError'));
      }
    } catch {
      setSubmitError(t('portalApiError'));
    } finally {
      setSubmitting(false);
    }
  };

  const currentStepIdx = lookupPo ? poSteps.findIndex((s) => s.key === lookupPo.status) : -1;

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

      <header className="tm-chrome-glass sticky top-0 z-30 border-b border-[var(--tm-hairline)]">
        <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandIcon size="md" />
            <span className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              {t('supplierPortalTitle')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="uppercase">{locale}</span>
            </button>

            {authenticated && user ? (
              <>
                <button
                  type="button"
                  onClick={() => setSecurityOpen(true)}
                  title={t('profileSecurityTitle')}
                  aria-label={t('profileSecurityTitle')}
                  className="inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200/90 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('accountSignOutAction')}</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/80 px-2.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('authTabLogin')}</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            {t('supplierPortalTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            {t('supplierPortalSubtitle')}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200/90 bg-white/75 p-1 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03]">
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-medium transition-colors',
              activeTab === 'track'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            <Search className="h-3.5 w-3.5" />
            <span>{t('supplierTabTrackPo')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notice')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-medium transition-colors',
              activeTab === 'notice'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>{t('supplierTabNotice')}</span>
          </button>
        </div>

        {activeTab === 'track' ? (
          <div className="space-y-4">
            {authenticated && user && (user.role === 'supplier' || user.role === 'admin') && (
              <BentoCard
                title={
                  locale === 'vi'
                    ? 'Phiếu đặt hàng gắn với nhà cung cấp'
                    : 'Your Supplier Purchase Orders'
                }
                subtitle={
                  locale === 'vi'
                    ? `Hiển thị tự động theo tài khoản ${user.email}`
                    : `Automatically scoped to ${user.email}`
                }
                flush
              >
                {loadingMyPos ? (
                  <div className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi' ? 'Đang tải danh sách phiếu nhập...' : 'Loading purchase orders...'}
                  </div>
                ) : myPos.length === 0 ? (
                  <div className="px-4 py-6 text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi'
                      ? 'Chưa có phiếu đặt hàng nào khớp với mã nhà cung cấp hoặc email của bạn. Bạn vẫn có thể tra cứu nhanh theo mã phiếu bên dưới.'
                      : 'No purchase orders matched your supplier code or email yet. You can still look up any PO below.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                    {myPos.map((po) => (
                      <button
                        key={po.poCode}
                        type="button"
                        onClick={() => {
                          setLookupPo(po);
                          setLookupError('');
                        }}
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {po.poCode}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {po.createdAt} · {po.items.length}{' '}
                            {locale === 'vi' ? 'dòng hàng' : 'line items'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatVnd(po.total, locale)}
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                            {po.status === 'received'
                              ? t('poStatusReceived')
                              : po.status === 'partial'
                                ? t('poStatusPartial')
                                : po.status === 'ordered'
                                  ? t('poStatusOrdered')
                                  : po.status === 'cancelled'
                                    ? t('poStatusCancelled')
                                    : t('poStatusDraft')}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </BentoCard>
            )}

            <BentoCard>
              <form onSubmit={(e) => void handleTrackPo(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('supplierPoCodeLabel')}
                    </span>
                    <AppInput
                      type="text"
                      value={poCode}
                      onChange={(e) => setPoCode(e.target.value)}
                      placeholder="PN-2611-3108"
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('supplierPhoneLabel')}
                    </span>
                    <AppInput
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="028 6255 4411"
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={searching || !poCode.trim() || !phone.trim()}
                    className="btn-glass-primary !h-9 gap-2 px-4 disabled:opacity-45"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{t('supplierTrackBtn')}</span>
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

            {lookupPo && (
              <BentoCard>
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-white/[0.08]">
                    <div>
                      <div className="font-mono text-base font-semibold text-slate-900 dark:text-white">
                        {lookupPo.poCode}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{lookupPo.supplierName}</span>
                        {lookupPo.supplierCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{lookupPo.supplierCode}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{lookupPo.createdAt}</span>
                        {lookupPo.warehouseName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{lookupPo.warehouseName}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('colPOCost')}
                      </div>
                      <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatVnd(lookupPo.total, locale)}
                      </div>
                    </div>
                  </div>

                  {lookupPo.status === 'cancelled' ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50/60 p-3.5 text-xs font-medium text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>{t('poStatusCancelled')}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {poSteps.map((step, idx) => {
                        const StepIcon = step.icon;
                        const reached = idx <= currentStepIdx;
                        const current = idx === currentStepIdx;
                        return (
                          <div
                            key={step.key}
                            className={cn(
                              'flex items-center gap-2.5 rounded-xl border p-3',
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

                  <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-400">
                          <th className="px-3.5 py-2.5">{t('colProduct')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('supplierColReceived')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('colUnitCost')}</th>
                          <th className="px-3.5 py-2.5 text-right">{t('colTotal')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                        {lookupPo.items.map((item, idx) => {
                          const rcv =
                            lookupPo.status === 'received'
                              ? item.quantity
                              : (item.receivedQuantity ?? 0);
                          return (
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
                                {rcv}/{item.quantity}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {formatVnd(item.unitCost, locale)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                                {formatVnd(item.lineTotal, locale)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </BentoCard>
            )}
          </div>
        ) : (
          <BentoCard>
            {ticketCode ? (
              <div className="space-y-4 py-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {t('portalInquirySuccess')}
                  </p>
                  <p className="font-mono text-lg font-bold tracking-wide text-indigo-600 dark:text-indigo-400">
                    {ticketCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTicketCode(null)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <span>{locale === 'vi' ? 'Gửi thông báo khác' : 'Send another notice'}</span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitNotice(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('fieldContactName')} *
                    </span>
                    <AppInput
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('colSupplier')}
                    </span>
                    <AppInput
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('fieldPhone')}
                    </span>
                    <AppInput
                      type="text"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('fieldEmail')}
                    </span>
                    <AppInput
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('inqFieldSubject')} *
                  </span>
                  <AppInput
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      locale === 'vi'
                        ? 'Xác nhận lịch giao phiếu PN-2611-3108 / Bảng giá mới'
                        : 'Confirm delivery schedule for PN-2611-3108 / Updated price list'
                    }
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
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                {submitError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{submitError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !contactName.trim() || !subject.trim() || !message.trim()}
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
