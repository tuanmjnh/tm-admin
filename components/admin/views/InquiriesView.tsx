'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileJson,
  Filter,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Send,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type { AuditLogItem, InquiryItem, StaffItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface InquiriesViewProps {
  inquiries: InquiryItem[];
  setInquiries: React.Dispatch<React.SetStateAction<InquiryItem[]>>;
  staff: StaffItem[];
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: AuditLogItem['severity']
  ) => void;
}

export function InquiriesView({
  inquiries,
  setInquiries,
  staff,
  dbConnected,
  showToast,
  onRecordAudit,
}: InquiriesViewProps) {
  const { locale, t } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | InquiryItem['status']>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | InquiryItem['type']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // Detail & resolution slideover
  const [activeInquiry, setActiveInquiry] = useState<InquiryItem | null>(null);
  const [editStatus, setEditStatus] = useState<InquiryItem['status']>('new');
  const [editPriority, setEditPriority] = useState<InquiryItem['priority']>('normal');
  const [editAssignee, setEditAssignee] = useState('');
  const [editNote, setEditNote] = useState('');
  const [replyChannel, setReplyChannel] = useState<'email' | 'note'>('email');
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [replyNextStatus, setReplyNextStatus] = useState<'' | 'in_progress' | 'resolved'>('in_progress');
  const [sendingReply, setSendingReply] = useState(false);

  // Create slideover
  const [createOpen, setCreateOpen] = useState(false);
  const [draftType, setDraftType] = useState<InquiryItem['type']>('wholesale');
  const [draftCustomerName, setDraftCustomerName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftCompany, setDraftCompany] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const [draftPriority, setDraftPriority] = useState<InquiryItem['priority']>('normal');
  const [draftSource, setDraftSource] = useState<InquiryItem['source']>('hotline');
  const [draftAssignee, setDraftAssignee] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<InquiryItem | null>(null);

  const typeLabels: Record<InquiryItem['type'], string> = {
    contact: t('inqTypeContact'),
    wholesale: t('inqTypeWholesale'),
    warranty: t('inqTypeWarranty'),
    support: t('inqTypeSupport'),
  };

  const statusMeta: Record<InquiryItem['status'], { text: string; color: string }> = {
    new: { text: t('inqStatusNew'), color: 'text-indigo-600 dark:text-indigo-400' },
    in_progress: { text: t('inqStatusProgress'), color: 'text-amber-600 dark:text-amber-400' },
    resolved: { text: t('inqStatusResolved'), color: 'text-emerald-600 dark:text-emerald-400' },
    archived: { text: t('inqStatusArchived'), color: 'text-slate-500 dark:text-slate-400' },
  };

  const priorityMeta: Record<InquiryItem['priority'], { text: string; color: string }> = {
    normal: { text: t('inqPrioNormal'), color: 'text-slate-600 dark:text-slate-300' },
    high: { text: t('inqPrioHigh'), color: 'text-amber-600 dark:text-amber-400' },
    urgent: { text: t('inqPrioUrgent'), color: 'text-red-600 dark:text-red-400' },
  };

  const sourceLabels: Record<InquiryItem['source'], string> = {
    website: t('inqSourceWebsite'),
    portal: t('inqSourcePortal'),
    hotline: t('inqSourceHotline'),
  };

  const kpis = useMemo(() => {
    let newCount = 0;
    let inProgress = 0;
    let resolved = 0;
    let wholesale = 0;
    for (const item of inquiries) {
      if (item.status === 'new') newCount++;
      if (item.status === 'in_progress') inProgress++;
      if (item.status === 'resolved') resolved++;
      if (item.type === 'wholesale') wholesale++;
    }
    return { newCount, inProgress, resolved, wholesale };
  }, [inquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.ticketCode.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q)
      );
    });
  }, [inquiries, search, statusFilter, typeFilter]);

  const openDetail = (item: InquiryItem) => {
    setActiveInquiry(item);
    setEditStatus(item.status);
    setEditPriority(item.priority);
    setEditAssignee(item.assignee);
    setEditNote(item.internalNote);
    setReplyChannel(item.email ? 'email' : 'note');
    setReplySubject(`Re: ${item.subject}`);
    setReplyBody('');
    setReplyNextStatus(item.status === 'new' ? 'in_progress' : '');
  };

  const applyReplyTemplate = (tpl: 'received' | 'quote' | 'warranty') => {
    if (!activeInquiry) return;
    const customer = activeInquiry.customerName || '';
    if (tpl === 'received') {
      setReplyBody(
        t('inqReplyTplReceivedBody')
          .replace('{name}', customer)
          .replace('{code}', activeInquiry.ticketCode)
      );
    } else if (tpl === 'quote') {
      setReplyBody(
        t('inqReplyTplQuoteBody')
          .replace('{name}', customer)
          .replace('{code}', activeInquiry.ticketCode)
      );
    } else {
      setReplyBody(
        t('inqReplyTplWarrantyBody')
          .replace('{name}', customer)
          .replace('{code}', activeInquiry.ticketCode)
      );
    }
  };

  const handleSendReply = async () => {
    if (!activeInquiry || !replyBody.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const payload = {
        subject: replySubject.trim() || `Re: ${activeInquiry.subject}`,
        body: replyBody.trim(),
        channel: replyChannel,
        nextStatus: replyNextStatus || undefined,
      };
      if (dbConnected) {
        const res = await apiFetch(
          `/api/inquiries/${encodeURIComponent(activeInquiry.id)}/reply`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setInquiries((prev) =>
              prev.map((i) => (i.id === activeInquiry.id ? data.item : i))
            );
            setActiveInquiry(data.item);
            setEditStatus(data.item.status);
          }
          setReplyBody('');
          showToast(
            data?.deliveryStatus === 'sent'
              ? t('inqReplySentEmailToast')
              : t('inqReplyLoggedToast')
          );
          onRecordAudit(
            t('inqReplySendBtn'),
            `${activeInquiry.ticketCode} · ${payload.subject}`,
            activeInquiry.ticketCode
          );
          return;
        }
      }
      // Fallback local state if DB offline
      const localReply = {
        id: `rep-${Date.now()}`,
        subject: payload.subject,
        body: payload.body,
        sentBy: 'Admin',
        sentAt: new Date().toISOString(),
        channel: payload.channel,
        deliveryStatus: 'logged' as const,
      };
      const updatedItem: InquiryItem = {
        ...activeInquiry,
        status: payload.nextStatus ?? activeInquiry.status,
        replies: [...(activeInquiry.replies ?? []), localReply],
      };
      setInquiries((prev) => prev.map((i) => (i.id === activeInquiry.id ? updatedItem : i)));
      setActiveInquiry(updatedItem);
      setEditStatus(updatedItem.status);
      setReplyBody('');
      showToast(t('inqReplyLoggedToast'));
    } finally {
      setSendingReply(false);
    }
  };

  const openCreate = () => {
    setDraftType('wholesale');
    setDraftCustomerName('');
    setDraftPhone('');
    setDraftEmail('');
    setDraftCompany('');
    setDraftSubject('');
    setDraftMessage('');
    setDraftPriority('normal');
    setDraftSource('hotline');
    setDraftAssignee(staff[0]?.fullName ?? '');
    setCreateOpen(true);
  };

  const handleSaveDetail = async (overrideStatus?: InquiryItem['status']) => {
    if (!activeInquiry) return;
    const nextStatus = overrideStatus ?? editStatus;
    const payload = {
      status: nextStatus,
      priority: editPriority,
      assignee: editAssignee.trim(),
      internalNote: editNote.trim(),
    };

    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/inquiries/${encodeURIComponent(activeInquiry.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setInquiries((prev) =>
              prev.map((i) => (i.id === activeInquiry.id ? data.item : i))
            );
            onRecordAudit(
              t('inqDetailTitle'),
              `${activeInquiry.ticketCode} · ${statusMeta[nextStatus].text}`,
              activeInquiry.ticketCode
            );
            showToast(t('toastSavedInquiry'));
            setActiveInquiry(null);
            return;
          }
        }
      } catch {
        // Fall through to local update
      }
    }

    setInquiries((prev) =>
      prev.map((i) => (i.id === activeInquiry.id ? { ...i, ...payload } : i))
    );
    onRecordAudit(
      t('inqDetailTitle'),
      `${activeInquiry.ticketCode} · ${statusMeta[nextStatus].text}`,
      activeInquiry.ticketCode
    );
    showToast(t('toastSavedInquiry'));
    setActiveInquiry(null);
  };

  const handleQuickResolve = async (item: InquiryItem) => {
    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/inquiries/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'resolved' }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setInquiries((prev) => prev.map((i) => (i.id === item.id ? data.item : i)));
            onRecordAudit(t('inqMarkResolved'), item.subject, item.ticketCode);
            showToast(t('toastSavedInquiry'));
            return;
          }
        }
      } catch {
        // Fall back locally
      }
    }
    setInquiries((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: 'resolved' } : i))
    );
    onRecordAudit(t('inqMarkResolved'), item.subject, item.ticketCode);
    showToast(t('toastSavedInquiry'));
  };

  const handleCreate = async () => {
    if (!draftCustomerName.trim() || !draftSubject.trim()) return;
    const payload = {
      type: draftType,
      customerName: draftCustomerName.trim(),
      phone: draftPhone.trim(),
      email: draftEmail.trim(),
      company: draftCompany.trim(),
      subject: draftSubject.trim(),
      message: draftMessage.trim() || draftSubject.trim(),
      priority: draftPriority,
      status: 'new' as const,
      assignee: draftAssignee.trim(),
      internalNote: '',
      source: draftSource,
    };

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setInquiries((prev) => [data.item, ...prev]);
            onRecordAudit(t('inqActionCreate'), data.item.subject, data.item.ticketCode);
            showToast(t('toastSavedInquiry'));
            setCreateOpen(false);
            return;
          }
        }
      } catch {
        // Fall through to local create
      }
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const code = `YC-${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const localItem: InquiryItem = {
      id: `inq-${Date.now()}`,
      ticketCode: code,
      ...payload,
      createdAt: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} · ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    };
    setInquiries((prev) => [localItem, ...prev]);
    onRecordAudit(t('inqActionCreate'), localItem.subject, localItem.ticketCode);
    showToast(t('toastSavedInquiry'));
    setCreateOpen(false);
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-inquiry',
        label: t('inqActionCreate'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-inquiries-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-inquiries.csv',
            [
              t('inqColCode'),
              t('inqColType'),
              t('colCustomer'),
              t('inqFieldCompany'),
              t('fieldPhone'),
              t('fieldEmail'),
              t('inqColSubject'),
              t('inqColPriority'),
              t('colStatus'),
              t('inqFieldAssignee'),
              t('colUpdated'),
            ],
            filtered.map((item) => [
              item.ticketCode,
              typeLabels[item.type],
              item.customerName,
              item.company,
              item.phone,
              item.email,
              item.subject,
              priorityMeta[item.priority].text,
              statusMeta[item.status].text,
              item.assignee,
              item.createdAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-inquiries-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-inquiries.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filtered, staff.length]
  );

  const statusFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'new', label: t('inqStatusNew'), onSelect: () => setStatusFilter('new') },
      {
        id: 'in_progress',
        label: t('inqStatusProgress'),
        onSelect: () => setStatusFilter('in_progress'),
      },
      {
        id: 'resolved',
        label: t('inqStatusResolved'),
        onSelect: () => setStatusFilter('resolved'),
      },
      {
        id: 'archived',
        label: t('inqStatusArchived'),
        onSelect: () => setStatusFilter('archived'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const typeFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setTypeFilter('all') },
      { id: 'wholesale', label: t('inqTypeWholesale'), onSelect: () => setTypeFilter('wholesale') },
      { id: 'warranty', label: t('inqTypeWarranty'), onSelect: () => setTypeFilter('warranty') },
      { id: 'contact', label: t('inqTypeContact'), onSelect: () => setTypeFilter('contact') },
      { id: 'support', label: t('inqTypeSupport'), onSelect: () => setTypeFilter('support') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<InquiryItem>[] = [
    {
      key: 'ticketCode',
      label: t('inqColCode'),
      widthClass: 'w-32',
      render: (item) => (
        <div>
          <CopyableText
            value={item.ticketCode}
            label={t('inqColCode')}
            revealOnHover
            textClassName="text-xs font-medium text-slate-900 dark:text-slate-100"
          />
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {sourceLabels[item.source]}
          </div>
        </div>
      ),
    },
    {
      key: 'subject',
      label: t('inqColSubject'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.subject}
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {item.message}
          </div>
        </div>
      ),
    },
    {
      key: 'customerName',
      label: t('colCustomer'),
      widthClass: 'w-48',
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.customerName}
          </div>
          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {item.company || item.phone || item.email}
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      label: t('inqColType'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {typeLabels[item.type]}
        </span>
      ),
    },
    {
      key: 'priority',
      label: t('inqColPriority'),
      widthClass: 'w-28',
      render: (item) => (
        <span className={cn('text-xs font-medium', priorityMeta[item.priority].color)}>
          {priorityMeta[item.priority].text}
        </span>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
  ];

  const activeStatusLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;
  const activeTypeLabel = typeFilter === 'all' ? t('filterAll') : typeLabels[typeFilter];

  return (
    <Page
      title={t('inqTitle')}
      subtitle={t('inqSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('inqSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <div className="flex flex-wrap items-center gap-2">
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
                  {t('colStatus')}: {activeStatusLabel}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          />
          <DropdownMenu
            actions={typeFilterActions}
            align="left"
            sheetTitle={t('inqColType')}
            widthClass="w-44"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
              >
                <span>
                  {t('inqColType')}: {activeTypeLabel}
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          />
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {inquiries.length} {t('recordsCount')}
        </span>
      }
      fill
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        {/* Bento KPI strip */}
        <BentoGrid className="shrink-0">
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('inqKpiNew')}
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              {kpis.newCount}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('inqKpiInProgress')}
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {kpis.inProgress}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('inqKpiResolved')}
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {kpis.resolved}
            </p>
          </BentoCard>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('inqKpiWholesale')}
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.wholesale}
            </p>
          </BentoCard>
        </BentoGrid>

        {/* Main GridList */}
        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          scrollable
          onRowClick={openDetail}
          rowActions={(item) => [
            {
              id: 'view',
              label: t('inqDetailTitle'),
              icon: Eye,
              onSelect: () => openDetail(item),
            },
            {
              id: 'resolve',
              label: t('inqMarkResolved'),
              icon: CheckCircle2,
              disabled: item.status === 'resolved',
              onSelect: () => void handleQuickResolve(item),
            },
            {
              id: 'delete',
              label: t('actionDelete'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteTarget(item),
            },
          ]}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openDetail(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{item.ticketCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{typeLabels[item.type]}</span>
                  </div>
                  <h3 className="mt-1 font-display line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.subject}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {item.customerName}
                    {item.company ? ` · ${item.company}` : ''}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <span className={cn('font-medium', statusMeta[item.status].color)}>
                    {statusMeta[item.status].text}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span className={cn('font-medium', priorityMeta[item.priority].color)}>
                    {priorityMeta[item.priority].text}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {item.createdAt}
                </span>
              </div>
            </article>
          )}
          emptyAction={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setTypeFilter('all');
              }}
              className="btn-glass-primary px-3.5 py-2"
            >
              {t('resetFilters')}
            </button>
          }
        />
      </div>

      {/* DETAIL & INTERNAL RESOLUTION SLIDEOVER */}
      <ResponsiveSlideover
        open={Boolean(activeInquiry)}
        onClose={() => setActiveInquiry(null)}
        title={activeInquiry?.ticketCode ?? ''}
        description={
          activeInquiry
            ? `${typeLabels[activeInquiry.type]} · ${sourceLabels[activeInquiry.source]} · ${activeInquiry.createdAt}`
            : undefined
        }
        size="md"
        footer={
          activeInquiry && (
            <>
              <button
                type="button"
                onClick={() => setActiveInquiry(null)}
                className="min-h-[40px] rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
              >
                {t('close')}
              </button>
              {activeInquiry.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => void handleSaveDetail('resolved')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t('inqMarkResolved')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSaveDetail()}
                className="btn-glass-primary min-h-[40px] px-4"
              >
                {t('save')}
              </button>
            </>
          )
        }
      >
        {activeInquiry && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeInquiry.subject}
              </h4>
              <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {activeInquiry.message}
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-600 dark:border-white/[0.06] dark:text-slate-300 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {activeInquiry.customerName}
                  </span>
                </div>
                {activeInquiry.company && (
                  <div className="flex items-center gap-2">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>{activeInquiry.company}</span>
                  </div>
                )}
                {activeInquiry.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <CopyableText value={activeInquiry.phone} label={t('fieldPhone')} />
                  </div>
                )}
                {activeInquiry.email && (
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <CopyableText
                      value={activeInquiry.email}
                      label={t('fieldEmail')}
                      mono={false}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('colStatus')}
                </span>
                <AppSelect
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as InquiryItem['status'])}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="new">{t('inqStatusNew')}</option>
                  <option value="in_progress">{t('inqStatusProgress')}</option>
                  <option value="resolved">{t('inqStatusResolved')}</option>
                  <option value="archived">{t('inqStatusArchived')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('inqColPriority')}
                </span>
                <AppSelect
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as InquiryItem['priority'])}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="normal">{t('inqPrioNormal')}</option>
                  <option value="high">{t('inqPrioHigh')}</option>
                  <option value="urgent">{t('inqPrioUrgent')}</option>
                </AppSelect>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('inqFieldAssignee')}
                </span>
                <AppInput
                  type="text"
                  list="tm-inquiry-staff-list"
                  value={editAssignee}
                  onChange={(e) => setEditAssignee(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
                <datalist id="tm-inquiry-staff-list">
                  {staff.map((s) => (
                    <option key={s.id} value={s.fullName} />
                  ))}
                </datalist>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('inqFieldInternalNote')}
                </span>
                <AppTextarea
                  rows={3}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            </div>

            {/* Quick Reply Composer */}
            <div className="space-y-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('inqReplyComposerTitle')}</span>
                </div>
                <div className="inline-flex rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={!activeInquiry.email}
                    onClick={() => setReplyChannel('email')}
                    className={cn(
                      'rounded px-2 py-0.5 transition-colors disabled:opacity-40',
                      replyChannel === 'email'
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    )}
                  >
                    {t('inqReplyChannelEmail')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyChannel('note')}
                    className={cn(
                      'rounded px-2 py-0.5 transition-colors',
                      replyChannel === 'note'
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    )}
                  >
                    {t('inqReplyChannelNote')}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('inqReplyTemplatesLabel')}:
                </span>
                {(
                  [
                    ['received', t('inqReplyTplReceived')],
                    ['quote', t('inqReplyTplQuote')],
                    ['warranty', t('inqReplyTplWarranty')],
                  ] as const
                ).map(([tplKey, tplLabel]) => (
                  <button
                    key={tplKey}
                    type="button"
                    onClick={() => applyReplyTemplate(tplKey)}
                    className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2 py-0.5 text-[11px] text-slate-600 transition-colors hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
                  >
                    {tplLabel}
                  </button>
                ))}
              </div>

              <AppInput
                showCount={false}
                maxLength={200}
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                placeholder={t('inqReplySubjectPlaceholder')}
                className="h-8 w-full text-xs"
              />

              <AppTextarea
                rows={4}
                maxLength={5000}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={t('inqReplyBodyPlaceholder')}
                className="w-full text-xs leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <AppSelect
                  value={replyNextStatus}
                  onChange={(e) =>
                    setReplyNextStatus(e.target.value as '' | 'in_progress' | 'resolved')
                  }
                  className="h-8 w-44 text-xs"
                >
                  <option value="">{t('inqReplyKeepStatus')}</option>
                  <option value="in_progress">{t('inqStatusProgress')}</option>
                  <option value="resolved">{t('inqStatusResolved')}</option>
                </AppSelect>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 font-normal"
                  disabled={sendingReply || !replyBody.trim()}
                  onClick={() => void handleSendReply()}
                >
                  {sendingReply ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{t('inqReplySendBtn')}</span>
                </Button>
              </div>
            </div>

            {/* Reply History Timeline */}
            {Array.isArray(activeInquiry.replies) && activeInquiry.replies.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('inqReplyHistoryTitle')} ({activeInquiry.replies.length})
                </h5>
                <div className="space-y-2">
                  {[...activeInquiry.replies].reverse().map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {rep.sentBy || 'Admin'}
                          </span>
                          <span className="rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 text-[10px] text-slate-500">
                            {rep.channel === 'email'
                              ? rep.deliveryStatus === 'sent'
                                ? t('inqReplyStatusSent')
                                : t('inqReplyStatusLogged')
                              : t('inqReplyChannelNote')}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {new Date(rep.sentAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                        </span>
                      </div>
                      {rep.subject && (
                        <p className="font-medium text-slate-700 dark:text-slate-200">
                          {rep.subject}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300 leading-relaxed">
                        {rep.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </ResponsiveSlideover>

      {/* CREATE INQUIRY SLIDEOVER */}
      <ResponsiveSlideover
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('inqCreateTitle')}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftCustomerName.trim() || !draftSubject.trim()}
              onClick={() => void handleCreate()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqColType')}
            </span>
            <AppSelect
              value={draftType}
              onChange={(e) => setDraftType(e.target.value as InquiryItem['type'])}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="wholesale">{t('inqTypeWholesale')}</option>
              <option value="warranty">{t('inqTypeWarranty')}</option>
              <option value="contact">{t('inqTypeContact')}</option>
              <option value="support">{t('inqTypeSupport')}</option>
            </AppSelect>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqColPriority')}
            </span>
            <AppSelect
              value={draftPriority}
              onChange={(e) => setDraftPriority(e.target.value as InquiryItem['priority'])}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="normal">{t('inqPrioNormal')}</option>
              <option value="high">{t('inqPrioHigh')}</option>
              <option value="urgent">{t('inqPrioUrgent')}</option>
            </AppSelect>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldCustomerName')} *
            </span>
            <AppInput
              type="text"
              value={draftCustomerName}
              onChange={(e) => setDraftCustomerName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqFieldCompany')}
            </span>
            <AppInput
              type="text"
              value={draftCompany}
              onChange={(e) => setDraftCompany(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldPhone')}
            </span>
            <AppInput
              type="text"
              value={draftPhone}
              onChange={(e) => setDraftPhone(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldEmail')}
            </span>
            <AppInput
              type="email"
              value={draftEmail}
              onChange={(e) => setDraftEmail(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('colChannel')}
            </span>
            <AppSelect
              value={draftSource}
              onChange={(e) => setDraftSource(e.target.value as InquiryItem['source'])}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="hotline">{t('inqSourceHotline')}</option>
              <option value="website">{t('inqSourceWebsite')}</option>
              <option value="portal">{t('inqSourcePortal')}</option>
            </AppSelect>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqFieldAssignee')}
            </span>
            <AppInput
              type="text"
              list="tm-inquiry-staff-create"
              value={draftAssignee}
              onChange={(e) => setDraftAssignee(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
            <datalist id="tm-inquiry-staff-create">
              {staff.map((s) => (
                <option key={s.id} value={s.fullName} />
              ))}
            </datalist>
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqFieldSubject')} *
            </span>
            <AppInput
              type="text"
              value={draftSubject}
              onChange={(e) => setDraftSubject(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('inqFieldMessage')}
            </span>
            <AppTextarea
              rows={4}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          const code = deleteTarget.ticketCode;
          setInquiries((prev) => prev.filter((i) => i.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/inquiries/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          onRecordAudit(t('actionDelete'), deleteTarget.subject, code, 'warning');
          showToast(t('toastDeletedInquiry'));
          setDeleteTarget(null);
        }}
        title={t('actionDelete')}
        message={deleteTarget ? `${deleteTarget.ticketCode} — ${deleteTarget.subject}` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
