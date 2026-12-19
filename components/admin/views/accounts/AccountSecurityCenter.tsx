'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import type { MfaEnforcementPolicy, SecurityPolicyConfig } from '@/lib/systemConfig';
import { useAuth, type ClientAccountRole } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput, AppPasswordInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import { PasskeyManagerCard } from '@/components/auth/PasskeyManagerCard';

export type SecurityActionType =
  | 'unlock_account'
  | 'reset_mfa'
  | 'reset_password'
  | 'change_role';

export type SecurityActionStatus = 'pending' | 'executed' | 'rejected' | 'cancelled';

export interface SecurityActionDiffItem {
  field: string;
  before: string;
  after: string;
}

export interface SecurityActionItem {
  id: string;
  actionType: SecurityActionType;
  targetAccountId: string;
  targetEmail: string;
  targetDisplayName: string;
  targetRole: ClientAccountRole;
  status: SecurityActionStatus;
  reason: string;
  previewDiff: SecurityActionDiffItem[];
  requestedBy: { id: string; email: string; displayName: string; role: ClientAccountRole };
  reviewedBy: { id: string; email: string; displayName: string; role: ClientAccountRole } | null;
  reviewedAt: string | null;
  reviewNote: string;
  executedAt: string | null;
  createdAt: string;
}

export interface SecurityTargetAccount {
  id: string;
  email: string;
  displayName: string;
  role: ClientAccountRole;
  roleCodes?: string[];
  mfaEnabled?: boolean;
  recoveryCodesRemaining?: number;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  lockLevel?: number;
}

const STATUS_TONE: Record<SecurityActionStatus, StatusTone> = {
  pending: 'warning',
  executed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function SecurityApprovalQueue({
  showToast,
  onChanged,
}: {
  showToast: (msg: string) => void;
  onChanged?: (pendingCount: number) => void;
}) {
  const { locale, t } = useI18n();
  const { user, isRoot } = useAuth();
  const [items, setItems] = useState<SecurityActionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | SecurityActionStatus>('pending');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>('');

  const actionLabel: Record<SecurityActionType, string> = {
    unlock_account: t('secActionUnlock'),
    reset_mfa: t('secActionResetMfa'),
    reset_password: t('secActionResetPassword'),
    change_role: t('secActionChangeRole'),
  };

  const statusLabel: Record<SecurityActionStatus, string> = {
    pending: t('secStatusPending'),
    executed: t('secStatusExecuted'),
    rejected: t('secStatusRejected'),
    cancelled: t('secStatusCancelled'),
  };

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`;
      const res = await apiFetch(`/api/accounts/security-actions${qs}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setItems(Array.isArray(data.items) ? (data.items as SecurityActionItem[]) : []);
        if (typeof data.pendingCount === 'number') {
          onChanged?.(data.pendingCount);
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [filter, onChanged]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleDecision = async (
    item: SecurityActionItem,
    decision: 'approve' | 'reject' | 'cancel'
  ) => {
    setBusyId(item.id);
    try {
      const res = await apiFetch(
        `/api/accounts/security-actions/${encodeURIComponent(item.id)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            reviewNote: (reviewNotes[item.id] ?? '').trim(),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data?.error || t('secDecisionError'));
        return;
      }
      showToast(
        decision === 'approve'
          ? t('secDecisionExecutedToast')
          : decision === 'reject'
            ? t('secDecisionRejectedToast')
            : t('secDecisionCancelledToast')
      );
      await loadQueue();
    } catch {
      showToast(t('secDecisionError'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-3">
      <div className="glass-panel surface-solid flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="inline-flex rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
          {(['pending', 'executed', 'rejected', 'cancelled', 'all'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={cn(
                'whitespace-nowrap rounded-[5px] px-2.5 py-1 text-[11px] font-normal transition-colors',
                filter === s
                  ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {s === 'all' ? t('secApprovalsFilterAll') : statusLabel[s]}
            </button>
          ))}
        </div>

        <Button variant="outline" size="icon" onClick={() => void loadQueue()}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
        </Button>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <BentoCard solid>
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {t('secApprovalsEmpty')}
          </p>
        </BentoCard>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isRequester = user?.id === item.requestedBy.id;
            const touchesRoot = item.targetRole === 'root';
            const canReview = item.status === 'pending' && (!touchesRoot || isRoot);
            const canCancel = item.status === 'pending' && (isRequester || isRoot);

            return (
              <BentoCard key={item.id} solid bodyClassName="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {actionLabel[item.actionType]}
                      </h3>
                      <StatusBadge
                        label={statusLabel[item.status]}
                        tone={STATUS_TONE[item.status]}
                        dot
                      />
                    </div>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.targetDisplayName} · {item.targetEmail} ({item.targetRole})
                    </p>
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-slate-400">
                    {new Date(item.createdAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
                  </span>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300">{item.reason}</p>

                {item.previewDiff.length > 0 && (
                  <div className="overflow-x-auto rounded-md border border-[var(--tm-hairline)]">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[var(--tm-surface-subtle)] text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-2.5 py-1.5 font-medium">{t('secDiffFieldLabel')}</th>
                          <th className="px-2.5 py-1.5 font-medium">{t('secDiffBeforeLabel')}</th>
                          <th className="px-2.5 py-1.5 font-medium">{t('secDiffAfterLabel')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--tm-hairline)] font-mono">
                        {item.previewDiff.map((diff) => (
                          <tr key={diff.field}>
                            <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">
                              {diff.field}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-500 dark:text-slate-400">
                              {diff.before}
                            </td>
                            <td className="px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                              {diff.after}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {t('secRequestedByLabel')}: {item.requestedBy.email}
                  </span>
                  {item.reviewedBy && (
                    <span>
                      {t('secReviewedByLabel')}: {item.reviewedBy.email}
                    </span>
                  )}
                  {item.reviewNote && <span>· {item.reviewNote}</span>}
                </div>

                {item.status === 'pending' && (
                  <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3">
                    <AppInput
                      type="text"
                      maxLength={300}
                      value={reviewNotes[item.id] ?? ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder={t('secReviewNotePlaceholder')}
                      className="h-8 w-full text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isRequester ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>{t('secSelfApprovalHint')}</span>
                        </span>
                      ) : (
                        <span />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {canCancel && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === item.id}
                            onClick={() => void handleDecision(item, 'cancel')}
                          >
                            {t('secCancelDraftBtn')}
                          </Button>
                        )}
                        {canReview && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busyId === item.id}
                              onClick={() => void handleDecision(item, 'reject')}
                              className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>{t('secRejectBtn')}</span>
                            </Button>
                            <Button
                              size="sm"
                              disabled={busyId === item.id || isRequester}
                              onClick={() => void handleDecision(item, 'approve')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{t('secApproveBtn')}</span>
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </BentoCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MyMfaAndPolicyPanel({ showToast }: { showToast: (msg: string) => void }) {
  const { t } = useI18n();
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [requiredByPolicy, setRequiredByPolicy] = useState(false);
  const [recoveryRemaining, setRecoveryRemaining] = useState(0);
  const [policy, setPolicy] = useState<SecurityPolicyConfig>({
    mfaEnforcement: 'off',
    maxFailedAttempts: 5,
    baseLockMinutes: 15,
  });
  const [loading, setLoading] = useState(true);

  // Enrollment flow
  const [enrolling, setEnrolling] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Disable flow
  const [disabling, setDisabling] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const [mfaRes, policyRes] = await Promise.all([
        apiFetch('/api/auth/mfa/status', { cache: 'no-store' }),
        apiFetch('/api/settings/security-policy', { cache: 'no-store' }),
      ]);
      if (mfaRes.ok) {
        const m = await mfaRes.json();
        setMfaEnabled(Boolean(m.enabled));
        setRequiredByPolicy(Boolean(m.requiredByPolicy));
        setRecoveryRemaining(Number(m.recoveryCodesRemaining ?? 0));
      }
      if (policyRes.ok) {
        const p = await policyRes.json();
        if (p.policy) setPolicy(p.policy as SecurityPolicyConfig);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const startEnroll = async () => {
    setEnrolling(true);
    setRecoveryCodes([]);
    setConfirmCode('');
    try {
      const res = await apiFetch('/api/auth/mfa/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data.qrDataUrl) {
        showToast(data?.error || t('mfaSetupInitFailed'));
        setEnrolling(false);
        return;
      }
      setQrDataUrl(data.qrDataUrl);
      setSecret(data.secret);
    } catch {
      showToast(t('mfaSetupInitFailed'));
      setEnrolling(false);
    }
  };

  const confirmEnroll = async () => {
    try {
      const res = await apiFetch('/api/auth/mfa/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: confirmCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data?.error || t('mfaSetupInitFailed'));
        return;
      }
      setMfaEnabled(true);
      setEnrolling(false);
      setQrDataUrl('');
      setSecret('');
      setConfirmCode('');
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setRecoveryRemaining(Number(data.recoveryCodesRemaining ?? 0));
      showToast(t('mfaEnabledToast'));
    } catch {
      showToast(t('mfaSetupInitFailed'));
    }
  };

  const handleDisable = async () => {
    try {
      const res = await apiFetch('/api/auth/mfa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: disablePassword,
          code: disableCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || t('mfaDisableBlockedByPolicy'));
        return;
      }
      setMfaEnabled(false);
      setDisabling(false);
      setDisablePassword('');
      setDisableCode('');
      setRecoveryRemaining(0);
      showToast(t('mfaDisabledToast'));
    } catch {
      showToast(t('secDecisionError'));
    }
  };

  const handleSavePolicy = async () => {
    setSavingPolicy(true);
    try {
      const res = await apiFetch('/api/settings/security-policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policy),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || t('secPolicySaveError'));
        return;
      }
      if (data.policy) setPolicy(data.policy as SecurityPolicyConfig);
      showToast(t('secPolicySavedToast'));
      await loadState();
    } catch {
      showToast(t('secPolicySaveError'));
    } finally {
      setSavingPolicy(false);
    }
  };

  const downloadCodes = () => {
    const blob = new Blob([recoveryCodes.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tm-admin-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <BentoCard solid bodyClassName="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {t('secMyMfaTitle')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('secMyMfaDesc')}</p>
          </div>
          <StatusBadge
            label={mfaEnabled ? t('mfaStatusEnabled') : t('mfaStatusDisabled')}
            tone={mfaEnabled ? 'success' : 'neutral'}
            dot
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          {requiredByPolicy && (
            <StatusBadge label={t('mfaPolicyRequiredBadge')} tone="warning" />
          )}
          {mfaEnabled && (
            <span className="font-mono tabular-nums">
              {t('mfaRecoveryRemainingLabel')}: {recoveryRemaining}
            </span>
          )}
        </div>

        {recoveryCodes.length > 0 && (
          <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
              {t('mfaRecoverySavedTitle')}
            </p>
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums">
              {recoveryCodes.map((c) => (
                <div
                  key={c}
                  className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2 py-1 text-center"
                >
                  {c}
                </div>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={downloadCodes}>
              <Download className="h-3.5 w-3.5" />
              <span>{t('mfaDownloadCodesBtn')}</span>
            </Button>
          </div>
        )}

        {!mfaEnabled && !enrolling && (
          <Button size="sm" onClick={() => void startEnroll()}>
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t('mfaEnableBtn')}</span>
          </Button>
        )}

        {enrolling && (
          <div className="space-y-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
            {qrDataUrl && (
              <div className="flex justify-center rounded-md bg-white p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt={t('mfaQrAlt')} width={160} height={160} className="h-40 w-40" />
              </div>
            )}
            {secret && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2.5 py-1.5">
                <span className="truncate font-mono text-[11px]">{secret}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => {
                    void navigator.clipboard.writeText(secret);
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 1500);
                  }}
                >
                  {copiedSecret ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )}
            <AppInput
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
              placeholder={t('mfaCodePlaceholder')}
              className="h-9 w-full text-center font-mono tracking-[0.2em]"
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void confirmEnroll()}>
                <KeyRound className="h-3.5 w-3.5" />
                <span>{t('mfaConfirmEnableBtn')}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => void startEnroll()}>
                {t('mfaRegenerateQrBtn')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setEnrolling(false)}>
                {t('cancel')}
              </Button>
            </div>
          </div>
        )}

        {mfaEnabled && !disabling && (
          <Button
            variant="outline"
            size="sm"
            disabled={requiredByPolicy}
            onClick={() => setDisabling(true)}
            className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
          >
            <ShieldOff className="h-3.5 w-3.5" />
            <span>{t('mfaDisableBtn')}</span>
          </Button>
        )}

        {disabling && (
          <div className="space-y-2.5 rounded-md border border-rose-500/25 bg-rose-500/5 p-3">
            <AppPasswordInput
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              placeholder={t('mfaDisablePasswordLabel')}
              className="h-9 w-full text-xs"
            />
            <AppInput
              type="text"
              maxLength={16}
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value)}
              placeholder={t('mfaCodePlaceholder')}
              className="h-9 w-full font-mono text-xs"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => void handleDisable()}
                className="bg-rose-600 text-white hover:bg-rose-700"
              >
                {t('mfaDisableBtn')}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDisabling(false)}>
                {t('cancel')}
              </Button>
            </div>
          </div>
        )}
      </BentoCard>

      <BentoCard solid bodyClassName="space-y-4">
        <div className="space-y-1">
          <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
            {t('secPolicyTitle')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('secPolicyDesc')}</p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('secPolicyMfaLabel')}
          </span>
          <AppSelect
            value={policy.mfaEnforcement}
            onChange={(e) =>
              setPolicy((prev) => ({
                ...prev,
                mfaEnforcement: e.target.value as MfaEnforcementPolicy,
              }))
            }
            className="h-9 w-full text-xs"
          >
            <option value="off">{t('secPolicyMfaOff')}</option>
            <option value="privileged">{t('secPolicyMfaPrivileged')}</option>
            <option value="all_staff">{t('secPolicyMfaAllStaff')}</option>
          </AppSelect>
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('secPolicyMaxFailsLabel')}
            </span>
            <AppInput
              type="number"
              min={3}
              max={15}
              value={String(policy.maxFailedAttempts)}
              onChange={(e) =>
                setPolicy((prev) => ({
                  ...prev,
                  maxFailedAttempts: Math.max(3, Math.min(15, Number(e.target.value) || 5)),
                }))
              }
              className="h-9 w-full font-mono text-xs tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('secPolicyBaseLockLabel')}
            </span>
            <AppInput
              type="number"
              min={5}
              max={120}
              value={String(policy.baseLockMinutes)}
              onChange={(e) =>
                setPolicy((prev) => ({
                  ...prev,
                  baseLockMinutes: Math.max(5, Math.min(120, Number(e.target.value) || 15)),
                }))
              }
              className="h-9 w-full font-mono text-xs tabular-nums"
            />
          </label>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {t('secPolicyBackoffHint')}
        </p>

        <Button size="sm" disabled={savingPolicy} onClick={() => void handleSavePolicy()}>
          {savingPolicy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
          <span>{t('secPolicySaveBtn')}</span>
        </Button>
      </BentoCard>

      <div className="lg:col-span-2">
        <PasskeyManagerCard showToast={showToast} />
      </div>
    </div>
  );
}

export function StageSecurityActionSlideover({
  open,
  target,
  actionType,
  onClose,
  onStaged,
  showToast,
}: {
  open: boolean;
  target: SecurityTargetAccount | null;
  actionType: SecurityActionType;
  onClose: () => void;
  onStaged: () => void;
  showToast: (msg: string) => void;
}) {
  const { t } = useI18n();
  const { isRoot } = useAuth();
  const [reason, setReason] = useState('');
  const [nextRole, setNextRole] = useState<ClientAccountRole>('staff');
  const [newPassword, setNewPassword] = useState('');
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && target) {
      setReason('');
      setNextRole(target.role);
      setNewPassword('');
      setRevokeSessions(actionType !== 'unlock_account');
      setError('');
    }
  }, [open, target, actionType]);

  const previewRows: SecurityActionDiffItem[] = !target
    ? []
    : actionType === 'unlock_account'
      ? [
          {
            field: 'lockedUntil',
            before: target.lockedUntil ? new Date(target.lockedUntil).toISOString() : 'unlocked',
            after: 'unlocked',
          },
          { field: 'failedLoginAttempts', before: String(target.failedLoginAttempts ?? 0), after: '0' },
          { field: 'lockLevel', before: String(target.lockLevel ?? 0), after: '0' },
        ]
      : actionType === 'reset_mfa'
        ? [
            {
              field: 'mfa.enabled',
              before: target.mfaEnabled ? 'enabled' : 'disabled',
              after: 'disabled',
            },
            {
              field: 'mfa.recoveryCodes',
              before: String(target.recoveryCodesRemaining ?? 0),
              after: '0',
            },
            {
              field: 'activeSessions',
              before: 'kept',
              after: revokeSessions ? 'revoke all' : 'kept',
            },
          ]
        : actionType === 'reset_password'
          ? [
              { field: 'passwordHash', before: 'current hash', after: 'new scrypt hash' },
              {
                field: 'activeSessions',
                before: 'kept',
                after: revokeSessions ? 'revoke all' : 'kept',
              },
            ]
          : [
              { field: 'role', before: target.role, after: nextRole },
              {
                field: 'activeSessions',
                before: 'kept',
                after: revokeSessions ? 'revoke all' : 'kept',
              },
            ];

  const handleSubmit = async () => {
    if (!target) return;
    if (reason.trim().length < 5) {
      setError(t('secReasonPlaceholder'));
      return;
    }
    if (actionType === 'reset_password' && newPassword.length < 8) {
      setError(t('acctNewPasswordMinLength'));
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/accounts/security-actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionType,
          targetAccountId: target.id,
          reason: reason.trim(),
          role: actionType === 'change_role' ? nextRole : undefined,
          newPassword: actionType === 'reset_password' ? newPassword : undefined,
          revokeSessions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || t('secDraftError'));
        return;
      }
      showToast(t('secDraftCreatedToast'));
      onStaged();
      onClose();
    } catch {
      setError(t('secDraftError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResponsiveSlideover
      open={open}
      onClose={onClose}
      title={t('secStageActionTitle')}
      subtitle={target ? `${target.displayName} · ${target.email}` : t('secStageActionSubtitle')}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button size="md" disabled={submitting} onClick={() => void handleSubmit()}>
            {t('secSubmitDraftBtn')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="rounded-md border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {actionType === 'change_role' && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('secTargetRoleLabel')}
            </span>
            <AppSelect
              value={nextRole}
              onChange={(e) => setNextRole(e.target.value as ClientAccountRole)}
              className="h-9 w-full text-xs"
            >
              {isRoot && <option value="root">{t('accountRoleRoot')}</option>}
              <option value="admin">{t('accountRoleAdmin')}</option>
              <option value="staff">{t('accountRoleStaff')}</option>
              <option value="customer">{t('accountRoleCustomer')}</option>
              <option value="supplier">{t('accountRoleSupplier')}</option>
            </AppSelect>
          </label>
        )}

        {actionType === 'reset_password' && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('secNewPasswordLabel')}
            </span>
            <AppPasswordInput
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t('acctPasswordPlaceholder')}
              className="h-9 w-full text-xs"
            />
          </label>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('secReasonLabel')}
          </span>
          <AppTextarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('secReasonPlaceholder')}
            className="w-full text-xs"
          />
        </label>

        {actionType !== 'unlock_account' && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={revokeSessions}
              onChange={(e) => setRevokeSessions(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{t('secRevokeSessionsLabel')}</span>
          </label>
        )}

        <div className="overflow-x-auto rounded-md border border-[var(--tm-hairline)]">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[var(--tm-surface-subtle)] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-2.5 py-1.5 font-medium">{t('secDiffFieldLabel')}</th>
                <th className="px-2.5 py-1.5 font-medium">{t('secDiffBeforeLabel')}</th>
                <th className="px-2.5 py-1.5 font-medium">{t('secDiffAfterLabel')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tm-hairline)] font-mono">
              {previewRows.map((row) => (
                <tr key={row.field}>
                  <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">{row.field}</td>
                  <td className="px-2.5 py-1.5 text-slate-500 dark:text-slate-400">{row.before}</td>
                  <td className="px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                    {row.after}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ResponsiveSlideover>
  );
}
