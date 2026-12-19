'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Loader2, Plus, Trash2 } from 'lucide-react';
import type { PasskeyCredentialSummary } from '@tuanmjnh/tm-auth';
import { apiFetch } from '@/lib/apiClient';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';

export function PasskeyManagerCard({
  showToast,
}: {
  showToast: (msg: string) => void;
}) {
  const { locale, t } = useI18n();
  const [items, setItems] = useState<PasskeyCredentialSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [newName, setNewName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PasskeyCredentialSummary | null>(null);

  const loadPasskeys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/passkey', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: PasskeyCredentialSummary[];
      };
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPasskeys();
  }, [loadPasskeys]);

  const handleRegister = async () => {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) {
      showToast(t('passkeyUnsupportedToast'));
      return;
    }

    setRegistering(true);
    try {
      const { startRegistration } = await import('@simplewebauthn/browser');
      const startRes = await apiFetch('/api/auth/passkey/register/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const startData = (await startRes.json().catch(() => ({}))) as {
        ok?: boolean;
        challengeId?: string;
        options?: Record<string, unknown>;
        error?: string;
      };
      if (!startRes.ok || !startData.ok || !startData.challengeId || !startData.options) {
        showToast(startData.error || t('passkeyRegisterErrorToast'));
        return;
      }

      const attestation = await startRegistration({
        optionsJSON: startData.options as unknown as Parameters<
          typeof startRegistration
        >[0]['optionsJSON'],
      });

      const finishRes = await apiFetch('/api/auth/passkey/register/finish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: startData.challengeId,
          response: attestation,
          name: newName.trim() || undefined,
        }),
      });
      const finishData = (await finishRes.json().catch(() => ({}))) as {
        ok?: boolean;
        passkey?: PasskeyCredentialSummary;
        error?: string;
      };
      if (!finishRes.ok || !finishData.ok) {
        showToast(finishData.error || t('passkeyRegisterErrorToast'));
        return;
      }

      setNewName('');
      showToast(t('passkeyAddedToast'));
      await loadPasskeys();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        showToast(t('passkeyBlockedToast'));
      } else {
        showToast(t('passkeyRegisterErrorToast'));
      }
    } finally {
      setRegistering(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch(
        `/api/auth/passkey/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || t('passkeyDeleteErrorToast'));
        return;
      }
      showToast(t('passkeyDeletedToast'));
      await loadPasskeys();
    } catch {
      showToast(t('passkeyDeleteErrorToast'));
    }
  };

  const dateLocale = locale === 'vi' ? 'vi-VN' : 'en-US';

  return (
    <>
      <BentoCard solid bodyClassName="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
              <Fingerprint className="h-3.5 w-3.5 text-indigo-500" />
              <span>{t('passkeySectionTitle')}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('passkeySectionDesc')}
            </p>
          </div>
          <StatusBadge
            label={`${items.length}`}
            tone={items.length > 0 ? 'success' : 'neutral'}
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <AppInput
            type="text"
            maxLength={80}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t('passkeyNamePlaceholder')}
            className="h-9 flex-1 text-xs"
          />
          <Button
            size="sm"
            disabled={registering}
            onClick={() => void handleRegister()}
            className="shrink-0"
          >
            {registering ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{t('passkeyAddBtn')}</span>
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-6 text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <p className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('passkeyEmptyText')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
            {items.map((pk) => (
              <div
                key={pk.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {pk.name || 'Passkey'}
                    </span>
                    <StatusBadge
                      label={
                        pk.backedUp
                          ? t('passkeyBadgeSynced')
                          : t('passkeyBadgeDevice')
                      }
                      tone={pk.backedUp ? 'info' : 'neutral'}
                    />
                  </div>
                  <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {t('passkeyCreatedLabel')}: {new Date(pk.createdAt).toLocaleDateString(dateLocale)}
                    {pk.lastUsedAt
                      ? ` · ${t('passkeyLastUsedLabel')}: ${new Date(pk.lastUsedAt).toLocaleDateString(dateLocale)}`
                      : ''}
                  </p>
                </div>

                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 text-rose-600 hover:text-rose-700 dark:text-rose-400"
                  title={t('passkeyDeleteBtn')}
                  aria-label={t('passkeyDeleteBtn')}
                  onClick={() => setDeleteTarget(pk)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </BentoCard>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t('passkeyDeleteConfirmTitle')}
        message={t('passkeyDeleteConfirmMsg').replace(
          '{name}',
          deleteTarget?.name || 'Passkey'
        )}
        confirmLabel={t('passkeyDeleteBtn')}
        danger
      />
    </>
  );
}
