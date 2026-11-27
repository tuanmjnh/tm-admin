'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Cloud,
  Database,
  Edit3,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  PROVIDER_CATALOG,
  type ProviderAdminDTO,
  type ProviderDefinition,
  type ProviderGroup,
} from '@/lib/providerCatalog';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AppInput } from '@/components/ui/input';

interface ProvidersViewProps {
  group: ProviderGroup;
  showToast: (msg: string) => void;
}

interface DraftState {
  enabled: boolean;
  config: Record<string, string>;
  secrets: Record<string, string>;
}

const CORE_ENV_VARS = [
  { key: 'MONGODB_URI', scope: 'Database' },
  { key: 'MONGODB_DB_NAME', scope: 'Database' },
  { key: 'APP_URL', scope: 'Runtime URL' },
  { key: 'TM_TENANT_CODE', scope: 'Multi-Tenant Brand' },
  { key: 'ADMIN_PASSCODE', scope: 'Bootstrap Auth' },
  { key: 'TM_ADMIN_SERVICE_KEY', scope: 'Service S2S Key' },
];

function isProviderConnected(item: ProviderAdminDTO): boolean {
  const hasSecret = Object.values(item.secrets).some((s) => s.configured);
  return Boolean(item.enabled || item.updatedAt || hasSecret);
}

export function ProvidersView({ group, showToast }: ProvidersViewProps) {
  const { locale } = useI18n();
  const { getAuthHeader } = useAuth();
  const isVi = locale === 'vi';

  const [items, setItems] = useState<ProviderAdminDTO[]>([]);
  const [connectedDb, setConnectedDb] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [revealedInputs, setRevealedInputs] = useState<Record<string, boolean>>({});

  // Slideover (Update) & Modal (Add) & Confirm (Disconnect)
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [selectedAddKey, setSelectedAddKey] = useState<string>('');
  const [disconnectTarget, setDisconnectTarget] = useState<ProviderAdminDTO | null>(null);
  const [draft, setDraft] = useState<DraftState>({ enabled: true, config: {}, secrets: {} });

  const definitionsByKey = useMemo(
    () => new Map(PROVIDER_CATALOG.map((def) => [def.key, def])),
    []
  );

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/providers?category=${group}`, {
        headers: { ...getAuthHeader() },
        cache: 'no-store',
      });
      if (!res.ok) {
        showToast(isVi ? 'Không thể tải cấu hình provider' : 'Failed to load providers');
        return;
      }
      const data = await res.json();
      setConnectedDb(Boolean(data.connected));
      setItems(Array.isArray(data.items) ? (data.items as ProviderAdminDTO[]) : []);
    } catch {
      showToast(isVi ? 'Lỗi kết nối khi tải provider' : 'Network error loading providers');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, group, isVi, showToast]);

  useEffect(() => {
    let cancelled = false;
    async function fetchInitial() {
      try {
        const res = await fetch(`/api/providers?category=${group}`, {
          headers: { ...getAuthHeader() },
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setConnectedDb(Boolean(data.connected));
          setItems(Array.isArray(data.items) ? (data.items as ProviderAdminDTO[]) : []);
        }
      } catch {
        // Ignore transient initial fetch errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [getAuthHeader, group]);

  const connectedItems = useMemo(() => items.filter(isProviderConnected), [items]);
  const availableToAdd = useMemo(() => items.filter((it) => !isProviderConnected(it)), [items]);

  const openEditSlideover = useCallback((item: ProviderAdminDTO) => {
    setDraft({
      enabled: item.enabled,
      config: { ...item.config },
      secrets: {},
    });
    setEditingKey(item.key);
  }, []);

  const openAddModal = useCallback(() => {
    const first = availableToAdd[0] ?? items[0];
    if (first) {
      setSelectedAddKey(first.key);
      setDraft({
        enabled: true,
        config: { ...first.config },
        secrets: {},
      });
    }
    setAddModalOpen(true);
  }, [availableToAdd, items]);

  const handleSelectAddProvider = (key: string) => {
    setSelectedAddKey(key);
    const found = items.find((it) => it.key === key);
    setDraft({
      enabled: true,
      config: found ? { ...found.config } : {},
      secrets: {},
    });
  };

  const handleSave = async (
    key: string,
    payloadDraft: DraftState,
    clearSecrets: string[] = []
  ): Promise<boolean> => {
    setSaving(true);
    try {
      const res = await fetch('/api/providers', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader(),
        },
        body: JSON.stringify({
          key,
          enabled: payloadDraft.enabled,
          config: payloadDraft.config,
          secrets: payloadDraft.secrets,
          clearSecrets,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || (isVi ? 'Lưu cấu hình thất bại' : 'Failed to save'));
        return false;
      }
      if (data.item) {
        const updated = data.item as ProviderAdminDTO;
        setItems((prev) => prev.map((it) => (it.key === key ? updated : it)));
      }
      showToast(
        clearSecrets.length > 0
          ? isVi
            ? 'Đã ngắt kết nối và xóa key khỏi Database'
            : 'Disconnected and cleared DB secret'
          : isVi
            ? 'Đã lưu cấu hình provider'
            : 'Provider configuration saved'
      );
      return true;
    } catch {
      showToast(isVi ? 'Lỗi kết nối máy chủ' : 'Server connection error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async (key: string) => {
    setTestingKey(key);
    try {
      const res = await fetch('/api/providers/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader(),
        },
        body: JSON.stringify({ key }),
      });
      const data = await res.json();
      setTestResults((prev) => ({
        ...prev,
        [key]: {
          ok: Boolean(data.ok),
          message: data.message || (data.ok ? 'OK' : 'Failed'),
        },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [key]: { ok: false, message: isVi ? 'Lỗi kết nối' : 'Connection error' },
      }));
    } finally {
      setTestingKey(null);
    }
  };

  const stats = useMemo(() => {
    const connectedCount = connectedItems.length;
    const activeCount = connectedItems.filter((it) => it.enabled).length;
    const dbConfigured = connectedItems.filter((it) =>
      Object.values(it.secrets).some((s) => s.source === 'database')
    ).length;
    const envFallback = connectedItems.filter((it) =>
      Object.values(it.secrets).some((s) => s.source === 'env')
    ).length;
    return { connectedCount, activeCount, dbConfigured, envFallback };
  }, [connectedItems]);

  const pageActions = useMemo(
    () => [
      {
        id: 'refresh-providers',
        label: isVi ? 'Làm mới' : 'Refresh',
        icon: RefreshCw,
        tone: 'neutral' as const,
        disabled: loading,
        onSelect: () => void loadProviders(),
      },
      {
        id: 'add-provider',
        label: isVi ? 'Thêm Provider' : 'Add Provider',
        icon: Plus,
        tone: 'primary' as const,
        primary: true,
        disabled: items.length === 0,
        onSelect: openAddModal,
      },
    ],
    [isVi, items.length, loadProviders, loading, openAddModal]
  );

  const editingItem = useMemo(
    () => items.find((it) => it.key === editingKey) ?? null,
    [editingKey, items]
  );
  const addItem = useMemo(
    () => items.find((it) => it.key === selectedAddKey) ?? null,
    [items, selectedAddKey]
  );

  const renderProviderFormFields = (def: ProviderDefinition, item: ProviderAdminDTO | null) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 px-3.5 py-2.5">
        <div>
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            {isVi ? 'Kích hoạt Provider' : 'Enable Provider'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isVi ? 'Cho phép hệ thống sử dụng cấu hình này tại runtime' : 'Allow runtime usage'}
          </p>
        </div>
        <Switch
          checked={draft.enabled}
          onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, enabled: checked }))}
        />
      </div>

      {def.configFields.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {def.configFields.map((field) => (
            <label key={field.key} className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {isVi ? field.labelVi : field.label}
              </span>
              {field.type === 'select' && field.options ? (
                <Select
                  value={draft.config[field.key] || field.options[0]?.value || ''}
                  onValueChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      config: { ...prev.config, [field.key]: val },
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <AppInput
                  type="text"
                  value={draft.config[field.key] ?? ''}
                  placeholder={field.placeholder}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      config: { ...prev.config, [field.key]: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:text-slate-100"
                />
              )}
            </label>
          ))}
        </div>
      )}

      {def.secretFields.map((field) => {
        const status = item?.secrets[field.key];
        const inputId = `${def.key}:${field.key}`;
        const revealed = Boolean(revealedInputs[inputId]);

        return (
          <div
            key={field.key}
            className="space-y-1.5 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
                {isVi ? field.labelVi : field.label}
              </span>
              {status?.configured ? (
                <span
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px]',
                    status.source === 'database'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  )}
                >
                  {status.source === 'database' ? 'DB' : '.env'}: {status.masked}
                </span>
              ) : (
                <span className="text-[10px] text-slate-400">
                  {isVi ? 'Chưa có key' : 'Not configured'}
                </span>
              )}
            </div>

            <div className="relative flex items-center">
              <AppInput
                type={revealed ? 'text' : 'password'}
                value={draft.secrets[field.key] ?? ''}
                placeholder={
                  status?.configured
                    ? isVi
                      ? 'Nhập key mới để ghi đè (để trống nếu giữ nguyên)'
                      : 'Enter new key to override (leave blank to keep)'
                    : field.placeholder || '••••••••'
                }
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    secrets: { ...prev.secrets, [field.key]: e.target.value },
                  }))
                }
                autoComplete="new-password"
                className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pr-9 pl-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() =>
                  setRevealedInputs((prev) => ({ ...prev, [inputId]: !prev[inputId] }))
                }
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const title =
    group === 'ai'
      ? isVi
        ? 'Quản trị Nhà cung cấp AI'
        : 'AI Providers & API Keys'
      : isVi
        ? 'Lưu trữ, Google & Tích hợp Hạ tầng'
        : 'Storage, Google & Infrastructure Providers';

  const subtitle =
    group === 'ai'
      ? isVi
        ? 'Danh sách các AI Provider đang kết nối. Tùy biến API Key & model qua Modal/Slideover không cần sửa .env.'
        : 'Connected AI providers. Add or update API keys and models via Modal & Slideover.'
      : isVi
        ? 'Danh sách các tích hợp hạ tầng đang kết nối (Cloudinary, S3/R2, Google, SMTP, VAPID, TM-Hub).'
        : 'Connected storage, Google, messaging, and IAM integrations.';

  return (
    <Page title={title} subtitle={subtitle} actions={pageActions}>
      <BentoGrid>
        {/* KPI Strip */}
        <BentoCard span={3} spanSm={3}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Đã kết nối' : 'Connected'}
            </span>
            {group === 'ai' ? (
              <Bot className="h-4 w-4 text-indigo-500" />
            ) : (
              <Cloud className="h-4 w-4 text-indigo-500" />
            )}
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {stats.connectedCount}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={3}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Đang hoạt động' : 'Active'}
            </span>
            <Zap className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {stats.activeCount}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={3}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Ghi đè Database' : 'DB Override'}
            </span>
            <Database className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {stats.dbConfigured}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={3}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Dự phòng .env' : '.env Fallback'}
            </span>
            <ShieldCheck className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {stats.envFallback}
          </p>
        </BentoCard>

        {!connectedDb && (
          <BentoCard span={12} spanSm={6}>
            <div className="flex items-center gap-2.5 text-xs text-amber-600 dark:text-amber-400">
              <HardDrive className="h-4 w-4 shrink-0" />
              <span>
                {isVi
                  ? 'Chưa kết nối MongoDB (MONGODB_URI). Đang hiển thị cấu hình dự phòng từ .env.'
                  : 'MongoDB is not connected. Showing .env fallback configuration.'}
              </span>
            </div>
          </BentoCard>
        )}

        {/* Connected Providers List */}
        {connectedItems.length === 0 ? (
          <BentoCard span={12} spanSm={6}>
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-indigo-500">
                {group === 'ai' ? <Bot className="h-5 w-5" /> : <Cloud className="h-5 w-5" />}
              </div>
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {isVi ? 'Chưa có provider nào được kết nối' : 'No providers connected yet'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {isVi
                  ? 'Nhấn "Thêm Provider" để kết nối và lưu API Key trực tiếp trong Database.'
                  : 'Click "Add Provider" to configure and store API keys dynamically.'}
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isVi ? 'Thêm Provider' : 'Add Provider'}</span>
              </button>
            </div>
          </BentoCard>
        ) : (
          connectedItems.map((item) => {
            const testResult = testResults[item.key];
            const secretEntries = Object.entries(item.secrets).filter(([, st]) => st.configured);
            const configEntries = Object.entries(item.config).filter(([, val]) => Boolean(val));

            return (
              <BentoCard
                key={item.key}
                span={6}
                spanSm={6}
                title={item.name}
                subtitle={isVi ? item.descriptionVi : item.description}
                action={
                  <div className="flex items-center gap-1.5">
                    <Badge variant={item.enabled ? 'success' : 'default'}>
                      {item.enabled ? (isVi ? 'Hoạt động' : 'Active') : isVi ? 'Tạm tắt' : 'Paused'}
                    </Badge>
                    <Badge>{item.badge}</Badge>
                  </div>
                }
              >
                <div className="space-y-3">
                  {/* Config & Secret summary */}
                  <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 p-2.5 text-xs">
                    {configEntries.map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">{k}</span>
                        <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                          {v}
                        </span>
                      </div>
                    ))}
                    {secretEntries.map(([k, st]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">{k}</span>
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 font-mono text-[10px]',
                            st.source === 'database'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          )}
                        >
                          {st.source === 'database' ? 'DB' : '.env'}: {st.masked}
                        </span>
                      </div>
                    ))}
                  </div>

                  {testResult && (
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
                        testResult.ok
                          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{testResult.message}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTestProvider(item.key)}
                        disabled={testingKey === item.key}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--tm-hairline-strong)] px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                      >
                        <Sparkles className={cn('h-3.5 w-3.5', testingKey === item.key && 'animate-pulse')} />
                        <span>{isVi ? 'Kiểm tra' : 'Test'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisconnectTarget(item)}
                        title={isVi ? 'Ngắt kết nối' : 'Disconnect'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--tm-hairline)] text-slate-400 transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => openEditSlideover(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{isVi ? 'Cập nhật' : 'Configure'}</span>
                    </Button>
                  </div>
                </div>
              </BentoCard>
            );
          })
        )}

        {/* Core .env Reference Card */}
        <BentoCard
          span={12}
          spanSm={6}
          title={isVi ? 'Tham chiếu biến môi trường (.env Core)' : 'Core Environment Reference (.env)'}
          subtitle={
            isVi
              ? 'Các biến hạ tầng cốt lõi giữ ở server/deploy; toàn bộ API Key tích hợp được quản lý qua Modal & Slideover.'
              : 'Core bootstrap variables stay in server .env; integration API keys are managed dynamically.'
          }
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {CORE_ENV_VARS.map((envItem) => (
              <div
                key={envItem.key}
                className="flex items-center justify-between rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-3 py-2"
              >
                <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                  {envItem.key}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {envItem.scope}
                </span>
              </div>
            ))}
          </div>
        </BentoCard>
      </BentoGrid>

      {/* Add Provider Modal */}
      <ResponsiveModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={isVi ? 'Thêm kết nối Provider' : 'Connect New Provider'}
        description={
          isVi
            ? 'Chọn nhà cung cấp và nhập API Key để lưu vào hệ thống'
            : 'Select a provider and configure its credentials'
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="h-9 rounded-lg border border-[var(--tm-hairline-strong)] px-3.5 text-xs font-medium text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={saving || !selectedAddKey}
              onClick={() => {
                if (!selectedAddKey) return;
                void handleSave(selectedAddKey, draft).then((ok) => {
                  if (ok) setAddModalOpen(false);
                });
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Kết nối & Lưu' : 'Connect & Save'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isVi ? 'Chọn Provider' : 'Select Provider'}
            </span>
            <Select value={selectedAddKey} onValueChange={handleSelectAddProvider}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(availableToAdd.length > 0 ? availableToAdd : items).map((opt) => (
                  <SelectItem key={opt.key} value={opt.key}>
                    {opt.name} ({opt.badge})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          {addItem && definitionsByKey.get(addItem.key) &&
            renderProviderFormFields(definitionsByKey.get(addItem.key)!, addItem)}
        </div>
      </ResponsiveModal>

      {/* Update Provider Slideover */}
      <ResponsiveSlideover
        open={Boolean(editingItem)}
        onClose={() => setEditingKey(null)}
        title={editingItem ? `${isVi ? 'Cập nhật' : 'Update'}: ${editingItem.name}` : ''}
        description={editingItem ? (isVi ? editingItem.descriptionVi : editingItem.description) : undefined}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingKey(null)}
              className="h-9 rounded-lg border border-[var(--tm-hairline-strong)] px-3.5 text-xs font-medium text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {isVi ? 'Đóng' : 'Close'}
            </button>
            <button
              type="button"
              disabled={saving || !editingItem}
              onClick={() => {
                if (!editingItem) return;
                void handleSave(editingItem.key, draft).then((ok) => {
                  if (ok) setEditingKey(null);
                });
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? (isVi ? 'Đang lưu...' : 'Saving...') : isVi ? 'Lưu thay đổi' : 'Save Changes'}</span>
            </button>
          </>
        }
      >
        {editingItem && definitionsByKey.get(editingItem.key) &&
          renderProviderFormFields(definitionsByKey.get(editingItem.key)!, editingItem)}
      </ResponsiveSlideover>

      {/* Disconnect Confirmation Modal */}
      <ConfirmModal
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        title={isVi ? 'Ngắt kết nối Provider?' : 'Disconnect Provider?'}
        message={
          disconnectTarget
            ? isVi
              ? `Tắt "${disconnectTarget.name}" và xóa các API Key lưu trong Database (giá trị .env nếu có vẫn giữ làm dự phòng).`
              : `Disable "${disconnectTarget.name}" and clear stored Database API keys.`
            : ''
        }
        confirmLabel={isVi ? 'Ngắt kết nối' : 'Disconnect'}
        danger
        onConfirm={() => {
          if (!disconnectTarget) return;
          const secretKeys = Object.keys(disconnectTarget.secrets);
          void handleSave(
            disconnectTarget.key,
            { enabled: false, config: disconnectTarget.config, secrets: {} },
            secretKeys
          ).then(() => setDisconnectTarget(null));
        }}
      />
    </Page>
  );
}
