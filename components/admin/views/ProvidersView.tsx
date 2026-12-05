'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Database,
  Download,
  Edit3,
  HardDrive,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unplug,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { apiFetch } from '@/lib/apiClient';
import {
  PROVIDER_CATALOG,
  type ProviderAdminDTO,
  type ProviderDefinition,
  type ProviderGroup,
  type ProviderModelItem,
} from '@/lib/providerCatalog';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { ChromeLocalAiCard } from '@/components/tm-ui/ChromeLocalAiCard';
import { EmptyState } from '@/components/tm-ui/EmptyState';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ProviderBadge } from '@/components/tm-ui/ProviderBadge';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AppInput, AppPasswordInput } from '@/components/ui/input';

type ProviderGridRow = ProviderAdminDTO & { id: string };

interface ProvidersViewProps {
  group: ProviderGroup;
  showToast: (msg: string) => void;
}

interface DraftState {
  enabled: boolean;
  config: Record<string, string>;
  secrets: Record<string, string>;
  models: ProviderModelItem[];
  modelsSyncedAt: string | null;
}

interface ModelPickerState {
  key: string;
  mode: 'list' | 'draft';
  selectedModelId: string;
}

function isProviderConnected(item: ProviderAdminDTO): boolean {
  const hasSecret = Object.values(item.secrets).some((s) => s.configured);
  return Boolean(item.enabled || item.updatedAt || hasSecret);
}

function formatContextWindow(tokens?: number): string | null {
  if (!tokens || !Number.isFinite(tokens) || tokens <= 0) return null;
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M ctx`;
  }
  if (tokens >= 1_000) {
    const k = Math.round(tokens / 1_000);
    return `${k}K ctx`;
  }
  return `${tokens} ctx`;
}

function formatSyncedTime(iso: string | null, isVi: boolean): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString(isVi ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProvidersView({ group, showToast }: ProvidersViewProps) {
  const { locale, t } = useI18n();
  const isVi = locale === 'vi';

  const [items, setItems] = useState<ProviderAdminDTO[]>([]);
  const [connectedDb, setConnectedDb] = useState<boolean>(true);
  const [dbReason, setDbReason] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [loadingModelsKey, setLoadingModelsKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Slideover (Update) & Modal (Add) & Confirm (Disconnect) & Model Picker Modal
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [selectedAddKey, setSelectedAddKey] = useState<string>('');
  const [disconnectTarget, setDisconnectTarget] = useState<ProviderAdminDTO | null>(null);
  const [modelPicker, setModelPicker] = useState<ModelPickerState | null>(null);
  const [modelSearch, setModelSearch] = useState<string>('');
  const [draft, setDraft] = useState<DraftState>({
    enabled: true,
    config: {},
    secrets: {},
    models: [],
    modelsSyncedAt: null,
  });

  const definitionsByKey = useMemo(
    () => new Map(PROVIDER_CATALOG.map((def) => [def.key, def])),
    []
  );

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/providers?category=${group}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        showToast(isVi ? 'Không thể tải cấu hình provider' : 'Failed to load providers');
        return;
      }
      const data = await res.json();
      setConnectedDb(Boolean(data.connected));
      setDbReason(typeof data.dbReason === 'string' ? data.dbReason : null);
      setItems(Array.isArray(data.items) ? (data.items as ProviderAdminDTO[]) : []);
    } catch {
      showToast(isVi ? 'Lỗi kết nối khi tải provider' : 'Network error loading providers');
    } finally {
      setLoading(false);
    }
  }, [group, isVi, showToast]);

  useEffect(() => {
    let cancelled = false;
    async function fetchInitial() {
      try {
        const res = await apiFetch(`/api/providers?category=${group}`, {
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setConnectedDb(Boolean(data.connected));
          setDbReason(typeof data.dbReason === 'string' ? data.dbReason : null);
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
  }, [group]);

  const connectedItems = useMemo(() => items.filter(isProviderConnected), [items]);
  const availableToAdd = useMemo(() => items.filter((it) => !isProviderConnected(it)), [items]);

  const filteredConnectedRows = useMemo<ProviderGridRow[]>(() => {
    const q = search.trim().toLowerCase();
    return connectedItems
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.key.toLowerCase().includes(q) ||
          item.badge.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.descriptionVi.toLowerCase().includes(q) ||
          (item.config.defaultModel || '').toLowerCase().includes(q)
        );
      })
      .map((item) => ({ ...item, id: item.key }));
  }, [connectedItems, search]);

  const addProviderOptions = useMemo(() => {
    const source = availableToAdd.length > 0 ? availableToAdd : items;
    if (source.length > 0) {
      return source.map((it) => ({
        key: it.key,
        name: it.name,
        badge: it.badge,
      }));
    }
    return PROVIDER_CATALOG.filter((def) => def.group === group).map((def) => ({
      key: def.key,
      name: def.name,
      badge: def.badge,
    }));
  }, [availableToAdd, group, items]);

  const openEditSlideover = useCallback((item: ProviderAdminDTO) => {
    setDraft({
      enabled: item.enabled,
      config: { ...item.config },
      secrets: {},
      models: Array.isArray(item.models) ? item.models : [],
      modelsSyncedAt: item.modelsSyncedAt ?? null,
    });
    setEditingKey(item.key);
  }, []);

  const openAddModal = useCallback(() => {
    const firstOpt = addProviderOptions[0];
    if (firstOpt) {
      const existing = items.find((it) => it.key === firstOpt.key);
      const def = definitionsByKey.get(firstOpt.key);
      const defaultConfig: Record<string, string> = existing ? { ...existing.config } : {};
      if (!existing && def?.defaultBaseUrl) {
        defaultConfig.baseUrl = def.defaultBaseUrl;
      }
      setSelectedAddKey(firstOpt.key);
      setDraft({
        enabled: true,
        config: defaultConfig,
        secrets: {},
        models: existing && Array.isArray(existing.models) ? existing.models : [],
        modelsSyncedAt: existing?.modelsSyncedAt ?? null,
      });
    }
    setAddModalOpen(true);
  }, [addProviderOptions, definitionsByKey, items]);

  const handleSelectAddProvider = (key: string) => {
    setSelectedAddKey(key);
    const found = items.find((it) => it.key === key);
    const def = definitionsByKey.get(key);
    const nextConfig: Record<string, string> = found ? { ...found.config } : {};
    if (!found && def?.defaultBaseUrl) {
      nextConfig.baseUrl = def.defaultBaseUrl;
    }
    setDraft({
      enabled: true,
      config: nextConfig,
      secrets: {},
      models: found && Array.isArray(found.models) ? found.models : [],
      modelsSyncedAt: found?.modelsSyncedAt ?? null,
    });
  };

  const handleSave = useCallback(
    async (
      key: string,
      payloadDraft: DraftState,
      clearSecrets: string[] = []
    ): Promise<boolean> => {
      setSaving(true);
      try {
        const bodyPayload: Record<string, unknown> = {
          key,
          enabled: payloadDraft.enabled,
          config: payloadDraft.config,
          secrets: payloadDraft.secrets,
          clearSecrets,
        };
        if (group === 'ai' && payloadDraft.modelsSyncedAt) {
          bodyPayload.models = payloadDraft.models.slice(0, 500).map((m) => ({
            id: m.id.slice(0, 180),
            ...(m.name ? { name: m.name.slice(0, 180) } : {}),
            ...(m.ownedBy ? { ownedBy: m.ownedBy.slice(0, 120) } : {}),
            ...(m.description ? { description: m.description.slice(0, 320) } : {}),
            ...(typeof m.contextWindow === 'number' && m.contextWindow > 0
              ? { contextWindow: Math.round(m.contextWindow) }
              : {}),
          }));
          bodyPayload.modelsSyncedAt = payloadDraft.modelsSyncedAt;
        }
        const res = await apiFetch('/api/providers', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        let data: {
          connected?: boolean;
          persisted?: 'database' | 'session';
          error?: string;
          item?: ProviderAdminDTO;
        } = {};
        try {
          data = (await res.json()) as typeof data;
        } catch {
          data = {};
        }
        if (!res.ok) {
          if (res.status === 503 && data.connected === false) {
            showToast(
              isVi
                ? 'Chưa kết nối MongoDB nên chưa thể lưu cấu hình vào Database'
                : 'MongoDB is not connected; unable to persist configuration'
            );
          } else {
            showToast(
              data.error ||
                (isVi
                  ? `Lưu cấu hình thất bại (HTTP ${res.status})`
                  : `Failed to save (HTTP ${res.status})`)
            );
          }
          return false;
        }
        if (data.item) {
          const updated = data.item;
          setItems((prev) => prev.map((it) => (it.key === key ? updated : it)));
        }
        showToast(
          clearSecrets.length > 0
            ? isVi
              ? 'Đã ngắt kết nối và xóa key khỏi Database'
              : 'Disconnected and cleared DB secret'
            : data.persisted === 'session'
              ? isVi
                ? 'Đã lưu cấu hình tạm thời cho phiên hiện tại'
                : 'Saved configuration for current session'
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
    },
    [group, isVi, showToast]
  );

  const handleLoadProviderModels = useCallback(
    async (
      key: string,
      options?: {
        persist?: boolean;
        baseUrl?: string;
        apiKey?: string;
        applyToDraft?: boolean;
      }
    ) => {
      setLoadingModelsKey(key);
      try {
        const res = await apiFetch('/api/providers/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key,
            baseUrl: options?.baseUrl,
            apiKey: options?.apiKey,
            persist: options?.persist ?? true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          showToast(
            data.error ||
              (isVi ? 'Không thể tải danh sách model từ provider' : 'Failed to load models from provider')
          );
          return;
        }
        const loadedModels = Array.isArray(data.models)
          ? (data.models as ProviderModelItem[])
          : [];
        const syncedAt =
          typeof data.syncedAt === 'string' ? data.syncedAt : new Date().toISOString();

        if (data.item) {
          const updated = data.item as ProviderAdminDTO;
          setItems((prev) => prev.map((it) => (it.key === key ? updated : it)));
        } else {
          setItems((prev) =>
            prev.map((it) =>
              it.key === key
                ? {
                    ...it,
                    models: loadedModels,
                    modelsSyncedAt: syncedAt,
                    config: {
                      ...it.config,
                      defaultModel:
                        it.config.defaultModel?.trim() || loadedModels[0]?.id || '',
                    },
                  }
                : it
            )
          );
        }

        if (
          options?.applyToDraft ||
          editingKey === key ||
          (addModalOpen && selectedAddKey === key)
        ) {
          setDraft((prev) => ({
            ...prev,
            models: loadedModels,
            modelsSyncedAt: syncedAt,
            config: {
              ...prev.config,
              defaultModel:
                prev.config.defaultModel?.trim() || loadedModels[0]?.id || '',
            },
          }));
        }

        setModelPicker((prev) => {
          if (!prev || prev.key !== key) return prev;
          if (prev.selectedModelId.trim() || !loadedModels[0]?.id) return prev;
          return { ...prev, selectedModelId: loadedModels[0].id };
        });

        showToast(
          isVi
            ? `Đã tải ${loadedModels.length} model từ cấu hình provider`
            : `Loaded ${loadedModels.length} models from provider`
        );
      } catch {
        showToast(isVi ? 'Lỗi kết nối khi tải danh sách model' : 'Network error loading models');
      } finally {
        setLoadingModelsKey(null);
      }
    },
    [addModalOpen, editingKey, isVi, selectedAddKey, showToast]
  );

  const openModelPicker = useCallback(
    (key: string, mode: 'list' | 'draft') => {
      const targetItem = items.find((it) => it.key === key);
      const currentModel =
        mode === 'draft'
          ? draft.config.defaultModel || ''
          : targetItem?.config.defaultModel || '';
      setModelSearch('');
      setModelPicker({
        key,
        mode,
        selectedModelId: currentModel,
      });
    },
    [draft.config.defaultModel, items]
  );

  const handleConfirmModelPicker = useCallback(
    async (explicitModelId?: string) => {
      if (!modelPicker) return;
      const chosenId = (explicitModelId ?? modelPicker.selectedModelId).trim();
      if (!chosenId) return;

      if (modelPicker.mode === 'draft') {
        setDraft((prev) => ({
          ...prev,
          config: { ...prev.config, defaultModel: chosenId },
        }));
        setModelPicker(null);
        showToast(
          isVi
            ? `Đã chọn model mặc định: ${chosenId}`
            : `Selected default model: ${chosenId}`
        );
        return;
      }

      const targetItem = items.find((it) => it.key === modelPicker.key);
      if (!targetItem) {
        setModelPicker(null);
        return;
      }

      const ok = await handleSave(targetItem.key, {
        enabled: targetItem.enabled,
        config: { ...targetItem.config, defaultModel: chosenId },
        secrets: {},
        models: targetItem.models,
        modelsSyncedAt: targetItem.modelsSyncedAt,
      });
      if (ok) {
        setModelPicker(null);
      }
    },
    [handleSave, isVi, items, modelPicker, showToast]
  );

  const handleTestProvider = useCallback(
    async (key: string) => {
      setTestingKey(key);
      try {
        const res = await apiFetch('/api/providers/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
    },
    [isVi]
  );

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
        disabled: addProviderOptions.length === 0,
        onSelect: openAddModal,
      },
    ],
    [addProviderOptions.length, isVi, loadProviders, loading, openAddModal]
  );

  const editingItem = useMemo(
    () => items.find((it) => it.key === editingKey) ?? null,
    [editingKey, items]
  );
  const addItem = useMemo(
    () => items.find((it) => it.key === selectedAddKey) ?? null,
    [items, selectedAddKey]
  );

  const activePickerItem = useMemo(
    () => (modelPicker ? items.find((it) => it.key === modelPicker.key) ?? null : null),
    [items, modelPicker]
  );

  const activePickerModels = useMemo<ProviderModelItem[]>(() => {
    if (!modelPicker) return [];
    if (modelPicker.mode === 'draft') {
      return draft.models;
    }
    return activePickerItem?.models ?? [];
  }, [activePickerItem, draft.models, modelPicker]);

  const activePickerSyncedAt = useMemo<string | null>(() => {
    if (!modelPicker) return null;
    if (modelPicker.mode === 'draft') {
      return draft.modelsSyncedAt;
    }
    return activePickerItem?.modelsSyncedAt ?? null;
  }, [activePickerItem, draft.modelsSyncedAt, modelPicker]);

  const filteredPickerModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return activePickerModels;
    return activePickerModels.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        (m.name && m.name.toLowerCase().includes(q)) ||
        (m.ownedBy && m.ownedBy.toLowerCase().includes(q)) ||
        (m.description && m.description.toLowerCase().includes(q))
    );
  }, [activePickerModels, modelSearch]);

  const exactModelSearchMatch = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return true;
    return activePickerModels.some((m) => m.id.toLowerCase() === q);
  }, [activePickerModels, modelSearch]);

  const renderProviderFormFields = (def: ProviderDefinition, item: ProviderAdminDTO | null) => {
    const isAiProvider = def.group === 'ai';
    const defaultModelField = isAiProvider
      ? def.configFields.find((f) => f.key === 'defaultModel') ?? null
      : null;
    const regularConfigFields = isAiProvider
      ? def.configFields.filter((f) => f.key !== 'defaultModel')
      : def.configFields;
    const isSyncingModels = loadingModelsKey === def.key;
    const syncedLabel = formatSyncedTime(draft.modelsSyncedAt, isVi);
    const currentDraftModel = (draft.config.defaultModel ?? '').trim();
    const previewModels = (() => {
      const base = draft.models.slice(0, 6);
      if (!currentDraftModel) return base;
      const inBase = base.some((m) => m.id === currentDraftModel);
      if (inBase) return base;
      const matched = draft.models.find((m) => m.id === currentDraftModel);
      const selectedEntry: ProviderModelItem = matched ?? { id: currentDraftModel };
      return [selectedEntry, ...base.slice(0, 5)];
    })();

    return (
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

        {regularConfigFields.length > 0 && (
          <div className={cn('grid grid-cols-1 gap-3', regularConfigFields.length > 1 && 'sm:grid-cols-2')}>
            {regularConfigFields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    <SelectTrigger className="h-9">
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
              </div>
            ))}
          </div>
        )}

        {def.secretFields.map((field) => {
          const status = item?.secrets[field.key];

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
                  <StatusBadge
                    label={`${status.source === 'database' ? 'DB' : '.env'}: ${status.masked}`}
                    tone={status.source === 'database' ? 'success' : 'warning'}
                    className="font-mono text-[10px]"
                  />
                ) : (
                  <StatusBadge
                    label={isVi ? 'Chưa có key' : 'Not configured'}
                    tone="neutral"
                    className="text-[10px]"
                  />
                )}
              </div>

              <AppPasswordInput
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
                className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pl-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:text-slate-100"
              />
            </div>
          );
        })}

        {isAiProvider && (
          <div className="space-y-3 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                    <Layers className="h-3.5 w-3.5 text-indigo-500" />
                    {isVi ? 'Model mặc định & Danh sách model' : 'Default Model & Model List'}
                  </span>
                  <StatusBadge
                    label={
                      draft.modelsSyncedAt
                        ? isVi
                          ? `${draft.models.length} model • Đã đồng bộ`
                          : `${draft.models.length} models • Synced`
                        : isVi
                          ? `${draft.models.length} model gợi ý`
                          : `${draft.models.length} presets`
                    }
                    tone={draft.modelsSyncedAt ? 'info' : 'neutral'}
                    className="font-mono text-[10px]"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {syncedLabel
                    ? isVi
                      ? `Cập nhật danh sách lúc ${syncedLabel}`
                      : `Synced at ${syncedLabel}`
                    : isVi
                      ? 'Nhấn "Tải cấu hình" để lấy danh sách model mới nhất trực tiếp từ provider.'
                      : 'Click "Load Config" to fetch available models directly from the provider.'}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                disabled={isSyncingModels}
                onClick={() =>
                  void handleLoadProviderModels(def.key, {
                    persist: false,
                    baseUrl: draft.config.baseUrl,
                    apiKey: draft.secrets.apiKey,
                    applyToDraft: true,
                  })
                }
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isSyncingModels && 'animate-spin')} />
                <span>
                  {isSyncingModels
                    ? isVi
                      ? 'Đang tải...'
                      : 'Loading...'
                    : isVi
                      ? 'Tải cấu hình'
                      : 'Load Config'}
                </span>
              </Button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <AppInput
                  type="text"
                  value={draft.config.defaultModel ?? ''}
                  placeholder={
                    defaultModelField?.placeholder ||
                    (isVi ? 'Nhập hoặc chọn model mặc định...' : 'Enter or pick default model...')
                  }
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      config: { ...prev.config, defaultModel: e.target.value },
                    }))
                  }
                  className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:text-slate-100"
                />
              </div>

              <Button
                variant="outline"
                size="lg"
                onClick={() => openModelPicker(def.key, 'draft')}
                className="h-9 shrink-0"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {isVi
                    ? `Chọn model (${draft.models.length})`
                    : `Pick Model (${draft.models.length})`}
                </span>
              </Button>
            </div>

            {previewModels.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {previewModels.map((model) => {
                    const isSelected = draft.config.defaultModel === model.id;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            config: { ...prev.config, defaultModel: model.id },
                          }))
                        }
                        className={cn(
                          'inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-normal transition-colors cursor-pointer',
                          isSelected
                            ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                            : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] text-slate-600 hover:border-[var(--tm-hairline-strong)] hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 shrink-0" />}
                        <span className="truncate max-w-[200px]">{model.id}</span>
                      </button>
                    );
                  })}

                  {draft.models.length > previewModels.length && (
                    <button
                      type="button"
                      onClick={() => openModelPicker(def.key, 'draft')}
                      className="inline-flex items-center gap-1 rounded-md border border-dashed border-[var(--tm-hairline-strong)] px-2 py-1 text-[11px] font-normal text-indigo-600 transition-colors hover:bg-indigo-500/10 dark:text-indigo-300 cursor-pointer"
                    >
                      <span>
                        {isVi
                          ? `+${draft.models.length - previewModels.length} model khác`
                          : `+${draft.models.length - previewModels.length} more`}
                      </span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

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
        ? 'Danh sách các AI Provider đang kết nối. Tải cấu hình, chọn model mặc định và quản lý API Key ngay trên giao diện.'
        : 'Connected AI providers. Load models, select default models, and manage API keys dynamically.'
      : isVi
        ? 'Danh sách các tích hợp hạ tầng đang kết nối (Cloudinary, Cloudflare R2 / S3, Google, SMTP, VAPID).'
        : 'Connected storage (Cloudinary, Cloudflare R2 / S3), Google, messaging, and infrastructure integrations.';

  const providerColumns = useMemo<GridColumn<ProviderGridRow>[]>(() => {
    const baseCols: GridColumn<ProviderGridRow>[] = [
      {
        key: 'name',
        label: isVi ? 'Nhà cung cấp' : 'Provider',
        render: (item) => (
          <div className="flex items-center gap-2.5 min-w-0">
            <ProviderBadge providerKey={item.key} display="icon" size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                {item.name}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {isVi ? item.descriptionVi : item.description}
              </p>
            </div>
          </div>
        ),
      },
      {
        key: 'badge',
        label: isVi ? 'Loại' : 'Type',
        render: (item) => <StatusBadge label={item.badge} tone="neutral" />,
      },
    ];

    if (group === 'ai') {
      baseCols.push({
        key: 'model',
        label: isVi ? 'Model mặc định & Danh sách' : 'Default Model & List',
        render: (item) => {
          const isSyncing = loadingModelsKey === item.key;
          const modelCount = item.models?.length ?? 0;
          const currentModel = item.config.defaultModel?.trim();

          return (
            <div
              className="flex items-center gap-1.5 min-w-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openModelPicker(item.key, 'list')}
                className="group inline-flex min-w-0 max-w-[240px] items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/70 px-2 py-1 text-left transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/5 cursor-pointer"
                title={
                  isVi
                    ? 'Nhấn để mở danh sách và chọn model mặc định'
                    : 'Click to open model list and pick default model'
                }
              >
                <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {currentModel || (isVi ? 'Chưa chọn model' : 'No model')}
                </span>
                <span className="shrink-0 rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-1.5 py-0.2 font-mono text-[10px] text-slate-500 group-hover:text-indigo-600 dark:text-slate-400 dark:group-hover:text-indigo-300">
                  {modelCount}
                </span>
              </button>

              <Button
                variant="outline"
                size="icon-sm"
                disabled={isSyncing}
                title={isVi ? 'Tải cấu hình & danh sách model' : 'Load config & model list'}
                aria-label={isVi ? 'Tải cấu hình' : 'Load config'}
                onClick={() => void handleLoadProviderModels(item.key, { persist: true })}
              >
                <Download className={cn(isSyncing && 'animate-bounce')} />
              </Button>
            </div>
          );
        },
      });
    }

    baseCols.push(
      {
        key: 'secrets',
        label: isVi ? 'Nguồn Key' : 'Credential Source',
        render: (item) => {
          const entries = Object.entries(item.secrets).filter(([, st]) => st.configured);
          if (entries.length === 0) {
            return (
              <StatusBadge
                label={isVi ? 'Chưa có key' : 'Not configured'}
                tone="neutral"
              />
            );
          }
          const hasDb = entries.some(([, st]) => st.source === 'database');
          return (
            <StatusBadge
              label={hasDb ? `DB (${entries.length})` : `.env (${entries.length})`}
              tone={hasDb ? 'success' : 'warning'}
              className="font-mono"
            />
          );
        },
      },
      {
        key: 'status',
        label: isVi ? 'Trạng thái' : 'Status',
        render: (item) => (
          <StatusBadge
            label={
              item.enabled
                ? isVi
                  ? 'Hoạt động'
                  : 'Active'
                : isVi
                  ? 'Tạm tắt'
                  : 'Paused'
            }
            tone={item.enabled ? 'success' : 'neutral'}
            dot
          />
        ),
      }
    );

    return baseCols;
  }, [group, handleLoadProviderModels, isVi, loadingModelsKey, openModelPicker]);

  const buildProviderRowActions = useCallback(
    (item: ProviderGridRow): PageAction[] => {
      const actions: PageAction[] = [];
      if (group === 'ai') {
        actions.push(
          {
            id: 'select-model',
            label: isVi ? 'Chọn model mặc định' : 'Select Default Model',
            icon: Layers,
            onSelect: () => openModelPicker(item.key, 'list'),
          },
          {
            id: 'load-models',
            label: isVi ? 'Tải cấu hình / model' : 'Load Config / Models',
            icon: Download,
            disabled: loadingModelsKey === item.key,
            onSelect: () => void handleLoadProviderModels(item.key, { persist: true }),
          }
        );
      }

      actions.push(
        {
          id: 'configure',
          label: isVi ? 'Cập nhật cấu hình' : 'Configure',
          icon: Edit3,
          onSelect: () => openEditSlideover(item),
        },
        {
          id: 'test',
          label: isVi ? 'Kiểm tra kết nối' : 'Test Connection',
          icon: Sparkles,
          disabled: testingKey === item.key,
          onSelect: () => void handleTestProvider(item.key),
        },
        {
          id: 'disconnect',
          label: isVi ? 'Ngắt kết nối' : 'Disconnect',
          icon: Trash2,
          tone: 'danger',
          onSelect: () => setDisconnectTarget(item),
        }
      );

      return actions;
    },
    [
      group,
      handleLoadProviderModels,
      handleTestProvider,
      isVi,
      loadingModelsKey,
      openEditSlideover,
      openModelPicker,
      testingKey,
    ]
  );

  const pickerDef = modelPicker ? definitionsByKey.get(modelPicker.key) ?? null : null;
  const isPickerSyncing = Boolean(modelPicker && loadingModelsKey === modelPicker.key);
  const pickerSyncedLabel = formatSyncedTime(activePickerSyncedAt, isVi);

  return (
    <Page
      title={title}
      subtitle={subtitle}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={
        group === 'ai'
          ? isVi
            ? 'Tìm theo tên provider hoặc model mặc định...'
            : 'Search providers or default models...'
          : isVi
            ? 'Tìm theo tên hoặc mã provider...'
            : 'Search providers...'
      }
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      totalCount={filteredConnectedRows.length}
      loading={loading}
    >
      <div className="space-y-4">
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
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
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
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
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
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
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
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
              {stats.envFallback}
            </p>
          </BentoCard>

          {!connectedDb && (
            <BentoCard span={12} spanSm={6}>
              <div className="flex items-center gap-2.5 text-xs text-amber-600 dark:text-amber-400">
                <HardDrive className="h-4 w-4 shrink-0" />
                <span>
                  {dbReason === 'loopback_unreachable'
                    ? t('mongoStatusLoopback')
                    : dbReason === 'auth_failed'
                      ? t('mongoStatusAuthFailed')
                      : dbReason === 'timeout_or_network'
                        ? t('mongoStatusTimeout')
                        : dbReason === 'invalid_uri'
                          ? t('mongoStatusInvalidUri')
                          : dbReason === 'unconfigured'
                            ? t('mongoStatusUnconfigured')
                            : t('mongoStatusUnknown')}
                </span>
              </div>
            </BentoCard>
          )}

          {group === 'ai' && <ChromeLocalAiCard showToast={showToast} />}
        </BentoGrid>

        {/* Connected Providers List / Grid */}
        {!loading && connectedItems.length === 0 ? (
          <EmptyState
            icon={group === 'ai' ? Bot : Cloud}
            title={isVi ? 'Chưa có provider nào được kết nối' : 'No providers connected yet'}
            description={
              isVi
                ? 'Nhấn "Thêm Provider" để kết nối và lưu API Key trực tiếp trong Database.'
                : 'Click "Add Provider" to configure and store API keys dynamically.'
            }
            actionLabel={isVi ? 'Thêm Provider' : 'Add Provider'}
            actionIcon={Plus}
            onAction={openAddModal}
          />
        ) : (
          <GridList
            items={filteredConnectedRows}
            columns={providerColumns}
            viewMode={viewMode}
            loading={loading}
            onRowClick={openEditSlideover}
            rowActions={buildProviderRowActions}
            emptyTitle={isVi ? 'Không tìm thấy provider phù hợp' : 'No matching providers'}
            emptyDescription={
              isVi
                ? 'Thử đổi từ khóa tìm kiếm hoặc kết nối nhà cung cấp mới.'
                : 'Try adjusting your search or add a new provider.'
            }
            renderCard={(item, actionsMenu) => {
              const testResult = testResults[item.key];
              const secretEntries = Object.entries(item.secrets).filter(([, st]) => st.configured);
              const configEntries = Object.entries(item.config).filter(
                ([k, val]) => Boolean(val) && !(group === 'ai' && k === 'defaultModel')
              );
              const modelCount = item.models?.length ?? 0;
              const defaultModel = item.config.defaultModel?.trim();

              return (
                <div
                  onClick={() => openEditSlideover(item)}
                  className="glass-panel surface-solid flex h-full cursor-pointer flex-col gap-3 p-4 transition-colors hover:border-indigo-500/35"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <ProviderBadge providerKey={item.key} display="icon" size="md" />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-display text-xs font-medium text-slate-900 dark:text-white">
                            {item.name}
                          </h3>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {isVi ? item.descriptionVi : item.description}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        {actionsMenu}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        label={
                          item.enabled
                            ? isVi
                              ? 'Hoạt động'
                              : 'Active'
                            : isVi
                              ? 'Tạm tắt'
                              : 'Paused'
                        }
                        tone={item.enabled ? 'success' : 'neutral'}
                        dot
                      />
                      <StatusBadge label={item.badge} tone="neutral" />
                    </div>

                    {group === 'ai' && (
                      <div
                        className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 p-2.5 space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <Layers className="h-3.5 w-3.5 text-indigo-500" />
                            {isVi ? 'Model mặc định & Danh sách' : 'Default Model & List'}
                          </span>
                          <StatusBadge
                            label={isVi ? `${modelCount} model` : `${modelCount} models`}
                            tone={item.modelsSyncedAt ? 'info' : 'neutral'}
                            className="font-mono text-[10px]"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => openModelPicker(item.key, 'list')}
                          className="flex w-full items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2.5 py-1.5 text-left transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/5 cursor-pointer"
                        >
                          <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-100">
                            {defaultModel || (isVi ? 'Chưa chọn model mặc định' : 'Select default model')}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-indigo-600 dark:text-indigo-400">
                            <span>{isVi ? 'Chọn' : 'Pick'}</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      </div>
                    )}

                    {(configEntries.length > 0 || secretEntries.length > 0) && (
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
                            <StatusBadge
                              label={`${st.source === 'database' ? 'DB' : '.env'}: ${st.masked}`}
                              tone={st.source === 'database' ? 'success' : 'warning'}
                              className="font-mono text-[10px]"
                            />
                          </div>
                        ))}
                      </div>
                    )}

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
                  </div>
                </div>
              );
            }}
          />
        )}
      </div>

      {/* Add Provider Modal */}
      <ResponsiveModal
        open={addModalOpen}
        onClose={() => {
          if (!modelPicker) setAddModalOpen(false);
        }}
        title={isVi ? 'Thêm kết nối Provider' : 'Connect New Provider'}
        description={
          isVi
            ? 'Chọn nhà cung cấp, nhập API Key và tải cấu hình model để lưu vào hệ thống'
            : 'Select a provider and configure its credentials and default model'
        }
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setAddModalOpen(false)}>
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button
              size="lg"
              disabled={saving || !selectedAddKey}
              onClick={() => {
                if (!selectedAddKey) return;
                void handleSave(selectedAddKey, draft).then((ok) => {
                  if (ok) setAddModalOpen(false);
                });
              }}
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? isVi
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : isVi
                    ? 'Kết nối & Lưu'
                    : 'Connect & Save'}
              </span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {isVi ? 'Chọn Provider' : 'Select Provider'}
            </span>
            <Select
              value={
                addProviderOptions.some((opt) => opt.key === selectedAddKey)
                  ? selectedAddKey
                  : addProviderOptions[0]?.key ?? ''
              }
              onValueChange={handleSelectAddProvider}
            >
              <SelectTrigger className="h-9">
                <SelectValue
                  placeholder={isVi ? 'Chọn nhà cung cấp...' : 'Select a provider...'}
                />
              </SelectTrigger>
              <SelectContent>
                {addProviderOptions.map((opt) => (
                  <SelectItem key={opt.key} value={opt.key} className="h-9">
                    <ProviderBadge
                      providerKey={opt.key}
                      label={`${opt.name} (${opt.badge})`}
                      size="sm"
                    />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedAddKey &&
            definitionsByKey.get(selectedAddKey) &&
            renderProviderFormFields(definitionsByKey.get(selectedAddKey)!, addItem)}
        </div>
      </ResponsiveModal>

      {/* Update Provider Slideover */}
      <ResponsiveSlideover
        open={Boolean(editingItem)}
        onClose={() => {
          if (!modelPicker) setEditingKey(null);
        }}
        title={editingItem ? `${isVi ? 'Cập nhật' : 'Update'}: ${editingItem.name}` : ''}
        description={
          editingItem ? (isVi ? editingItem.descriptionVi : editingItem.description) : undefined
        }
        footer={
          <>
            <Button variant="outline" size="lg" onClick={() => setEditingKey(null)}>
              {isVi ? 'Đóng' : 'Close'}
            </Button>
            <Button
              size="lg"
              disabled={saving || !editingItem}
              onClick={() => {
                if (!editingItem) return;
                void handleSave(editingItem.key, draft).then((ok) => {
                  if (ok) setEditingKey(null);
                });
              }}
            >
              <Save className="h-3.5 w-3.5" />
              <span>
                {saving
                  ? isVi
                    ? 'Đang lưu...'
                    : 'Saving...'
                  : isVi
                    ? 'Lưu thay đổi'
                    : 'Save Changes'}
              </span>
            </Button>
          </>
        }
      >
        {editingItem &&
          definitionsByKey.get(editingItem.key) &&
          renderProviderFormFields(definitionsByKey.get(editingItem.key)!, editingItem)}
      </ResponsiveSlideover>

      {/* Scrollable Default Model Picker Modal */}
      <ResponsiveModal
        open={Boolean(modelPicker)}
        onClose={() => setModelPicker(null)}
        size="lg"
        zIndexClassName="z-[60]"
        panelClassName="sm:h-[85vh]"
        bodyClassName="flex flex-col overflow-hidden"
        title={
          pickerDef
            ? isVi
              ? `Chọn model mặc định — ${pickerDef.name}`
              : `Select Default Model — ${pickerDef.name}`
            : isVi
              ? 'Chọn model mặc định'
              : 'Select Default Model'
        }
        description={
          isVi
            ? 'Tìm kiếm trong danh sách model và chọn model mặc định cho provider.'
            : 'Search available models and select the default model for this provider.'
        }
        headerRight={
          modelPicker ? (
            <Button
              variant="outline"
              size="sm"
              disabled={isPickerSyncing}
              onClick={() =>
                void handleLoadProviderModels(modelPicker.key, {
                  persist: modelPicker.mode === 'list',
                  baseUrl: modelPicker.mode === 'draft' ? draft.config.baseUrl : undefined,
                  apiKey: modelPicker.mode === 'draft' ? draft.secrets.apiKey : undefined,
                  applyToDraft: modelPicker.mode === 'draft',
                })
              }
            >
              <RefreshCw className={cn(isPickerSyncing && 'animate-spin')} />
              <span>
                {isPickerSyncing
                  ? isVi
                    ? 'Đang tải...'
                    : 'Loading...'
                  : isVi
                    ? 'Tải cấu hình'
                    : 'Load Config'}
              </span>
            </Button>
          ) : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {modelPicker?.selectedModelId ? (
                <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">
                    {isVi ? 'Đang chọn:' : 'Selected:'}
                  </span>
                  <span
                    title={modelPicker.selectedModelId}
                    className="truncate font-mono text-[11px] text-indigo-600 dark:text-indigo-300"
                  >
                    {modelPicker.selectedModelId}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-slate-400">
                  {isVi ? 'Chưa chọn model' : 'No model selected'}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button variant="outline" size="md" onClick={() => setModelPicker(null)}>
                {t('close')}
              </Button>
              <Button
                size="md"
                disabled={!modelPicker?.selectedModelId.trim() || saving}
                onClick={() => void handleConfirmModelPicker()}
              >
                <Check />
                <span>
                  {saving ? (isVi ? 'Đang lưu...' : 'Saving...') : t('saveModel')}
                </span>
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {/* Search & Count Strip */}
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <AppInput
                type="text"
                showCount={false}
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder={
                  isVi
                    ? 'Tìm theo mã model, tên hoặc nhà phát triển...'
                    : 'Search by model ID, name, or owner...'
                }
                className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:text-slate-100"
              />
              {modelSearch && (
                <button
                  type="button"
                  onClick={() => setModelSearch('')}
                  aria-label={isVi ? 'Xóa tìm kiếm' : 'Clear search'}
                  className="absolute right-2 top-1/2 z-10 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span className="font-mono tabular-nums">
                {isVi
                  ? `Hiển thị ${filteredPickerModels.length} / ${activePickerModels.length} model`
                  : `Showing ${filteredPickerModels.length} / ${activePickerModels.length} models`}
              </span>
              {pickerSyncedLabel && (
                <StatusBadge
                  label={pickerSyncedLabel}
                  tone="info"
                  className="font-mono text-[10px]"
                />
              )}
            </div>
          </div>

          {/* Custom Model Option if search text isn't in list */}
          {modelSearch.trim() && !exactModelSearchMatch && (
            <button
              type="button"
              onClick={() =>
                setModelPicker((prev) =>
                  prev ? { ...prev, selectedModelId: modelSearch.trim() } : prev
                )
              }
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 text-left text-xs transition-colors cursor-pointer',
                modelPicker?.selectedModelId === modelSearch.trim()
                  ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                  : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/50 text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200'
              )}
            >
              <span className="min-w-0 truncate">
                {isVi ? 'Dùng mã model tùy chỉnh: ' : 'Use custom model ID: '}
                <span className="font-mono text-indigo-600 dark:text-indigo-300">
                  {modelSearch.trim()}
                </span>
              </span>
              <Plus className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}

          {/* Bounded Scrollable Model List */}
          {activePickerModels.length === 0 ? (
            <EmptyState
              icon={Layers}
              title={isVi ? 'Chưa có danh sách model' : 'No models loaded yet'}
              description={
                isVi
                  ? 'Nhấn "Tải cấu hình" để lấy danh sách model khả dụng từ provider.'
                  : 'Click "Load Config" to fetch available models from this provider.'
              }
              actionLabel={isVi ? 'Tải cấu hình' : 'Load Config'}
              actionIcon={RefreshCw}
              onAction={() => {
                if (!modelPicker) return;
                void handleLoadProviderModels(modelPicker.key, {
                  persist: modelPicker.mode === 'list',
                  baseUrl: modelPicker.mode === 'draft' ? draft.config.baseUrl : undefined,
                  apiKey: modelPicker.mode === 'draft' ? draft.secrets.apiKey : undefined,
                  applyToDraft: modelPicker.mode === 'draft',
                });
              }}
            />
          ) : filteredPickerModels.length === 0 ? (
            <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isVi
                ? 'Không tìm thấy model phù hợp với từ khóa. Bạn có thể chọn dùng mã model tùy chỉnh ở trên.'
                : 'No matching models found. You can select the custom model ID above.'}
            </div>
          ) : (
            <div
              role="listbox"
              aria-label={isVi ? 'Danh sách model' : 'Model list'}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 p-1.5 space-y-1"
            >
              {filteredPickerModels.map((model) => {
                const isSelected = modelPicker?.selectedModelId === model.id;
                const isSavedDefault =
                  (modelPicker?.mode === 'draft'
                    ? draft.config.defaultModel
                    : activePickerItem?.config.defaultModel) === model.id;
                const ctxLabel = formatContextWindow(model.contextWindow);
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() =>
                      setModelPicker((prev) =>
                        prev ? { ...prev, selectedModelId: model.id } : prev
                      )
                    }
                    onDoubleClick={() => void handleConfirmModelPicker(model.id)}
                    className={cn(
                      'flex w-full items-start justify-between gap-3 rounded-md border px-3 py-2 text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'border-indigo-500/55 bg-indigo-500/12 ring-1 ring-indigo-500/25 dark:bg-indigo-500/18'
                        : 'border-transparent bg-[var(--tm-surface-solid)]/80 hover:border-[var(--tm-hairline-strong)] hover:bg-[var(--tm-surface-solid)]'
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {model.id}
                        </span>
                        {model.name && model.name !== model.id && (
                          <span className="hidden truncate text-[11px] text-slate-500 dark:text-slate-400 sm:inline">
                            · {model.name}
                          </span>
                        )}
                      </div>

                      {(model.ownedBy || ctxLabel) && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {model.ownedBy && <span>{model.ownedBy}</span>}
                          {ctxLabel && (
                            <span className="rounded bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              {ctxLabel}
                            </span>
                          )}
                        </div>
                      )}

                      {model.description && (
                        <p className="line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {model.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      {isSelected ? (
                        <>
                          <StatusBadge
                            label={
                              isSavedDefault
                                ? isVi
                                  ? 'Mặc định'
                                  : 'Default'
                                : isVi
                                  ? 'Đang chọn'
                                  : 'Selected'
                            }
                            tone="accent"
                            className="text-[10px]"
                          />
                          <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        </>
                      ) : isSavedDefault ? (
                        <StatusBadge
                          label={isVi ? 'Hiện tại' : 'Current'}
                          tone="neutral"
                          className="text-[10px]"
                        />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </ResponsiveModal>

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
        variant="warning"
        icon={Unplug}
        onConfirm={() => {
          if (!disconnectTarget) return;
          const secretKeys = Object.keys(disconnectTarget.secrets);
          void handleSave(
            disconnectTarget.key,
            {
              enabled: false,
              config: disconnectTarget.config,
              secrets: {},
              models: disconnectTarget.models,
              modelsSyncedAt: disconnectTarget.modelsSyncedAt,
            },
            secretKeys
          ).then(() => setDisconnectTarget(null));
        }}
      />
    </Page>
  );
}
