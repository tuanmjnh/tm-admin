'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  RefreshCw,
  Save,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Tablet,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { MfaStatus } from '@tuanmjnh/tm-auth';
import { apiFetch } from '@/lib/apiClient';
import { parseUserAgentDevice } from '@/lib/deviceLabel';
import {
  isSafeAvatarUrl,
  isValidProfilePhone,
  MAX_PROFILE_BIO_LENGTH,
  MAX_PROFILE_DISPLAY_NAME_LENGTH,
  MAX_PROFILE_PHONE_LENGTH,
} from '@/lib/profileValidation';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover, type SlideoverTab } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput, AppPasswordInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';
import { PasskeyManagerCard } from '@/components/auth/PasskeyManagerCard';
import { UserAvatar } from '@/components/auth/UserAvatar';

type ProfileTab = 'profile' | 'password' | 'mfa_passkey' | 'sessions';

interface MySessionItem {
  id: string;
  jti: string;
  userAgent: string;
  ip: string;
  status: 'active' | 'revoked' | 'expired';
  isCurrent: boolean;
  revokedAt: string | null;
  revokedBy: string;
  createdAt: string;
  expiresAt: string;
}

const SESSION_STATUS_TONE: Record<MySessionItem['status'], StatusTone> = {
  active: 'success',
  revoked: 'danger',
  expired: 'neutral',
};

export function ProfileSecuritySlideover({
  open,
  onClose,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  showToast: (msg: string) => void;
}) {
  const { locale, t } = useI18n();
  const { user, can, updateUser, refreshSession, logout } = useAuth();
  const canUseMediaLibrary = can('content', 'view');
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');

  // Profile info & avatar state
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileBio, setProfileBio] = useState('');
  const [profileAvatar, setProfileAvatar] = useState('');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // MFA status
  const [mfaStatus, setMfaStatus] = useState<MfaStatus | null>(null);
  const [loadingMfa, setLoadingMfa] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwMfaCode, setPwMfaCode] = useState('');
  const [pwUseRecovery, setPwUseRecovery] = useState(false);
  const [revokeOthersOnPw, setRevokeOthersOnPw] = useState(true);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // TOTP enrollment / rotation state
  const [mfaActionMode, setMfaActionMode] = useState<'none' | 'enroll' | 'rotate' | 'regen' | 'disable'>('none');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [actionPassword, setActionPassword] = useState('');
  const [actionCode, setActionCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<MySessionItem[]>([]);
  const [activeSessionCount, setActiveSessionCount] = useState(0);
  const [otherActiveCount, setOtherActiveCount] = useState(0);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionBusyKey, setSessionBusyKey] = useState('');
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { kind: 'single'; session: MySessionItem }
    | { kind: 'others' }
    | { kind: 'all' }
  >(null);

  const roleLabels = {
    root: t('accountRoleRoot'),
    admin: t('accountRoleAdmin'),
    staff: t('accountRoleStaff'),
    customer: t('accountRoleCustomer'),
    supplier: t('accountRoleSupplier'),
  };

  const loadMfaStatus = useCallback(async () => {
    setLoadingMfa(true);
    try {
      const res = await apiFetch('/api/auth/mfa/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as MfaStatus & { ok?: boolean };
        setMfaStatus({
          enabled: Boolean(data.enabled),
          recoveryCodesRemaining: Number(data.recoveryCodesRemaining ?? 0),
          requiredByPolicy: Boolean(data.requiredByPolicy),
          enrolledAt: data.enrolledAt ?? null,
          lastVerifiedAt: data.lastVerifiedAt ?? null,
        });
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingMfa(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await apiFetch('/api/auth/sessions', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: MySessionItem[];
          activeCount?: number;
          otherActiveCount?: number;
        };
        setSessions(Array.isArray(data.items) ? data.items : []);
        setActiveSessionCount(Number(data.activeCount ?? 0));
        setOtherActiveCount(Number(data.otherActiveCount ?? 0));
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const resetMfaForm = () => {
    setMfaActionMode('none');
    setQrDataUrl('');
    setSecret('');
    setConfirmCode('');
    setActionPassword('');
    setActionCode('');
  };

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await apiFetch('/api/auth/profile', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          profile?: {
            displayName?: string;
            username?: string;
            phone?: string;
            bio?: string;
            avatar?: string;
          };
        };
        const p = data.profile;
        if (p) {
          setProfileDisplayName(p.displayName ?? '');
          setProfileUsername(p.username ?? '');
          setProfilePhone(p.phone ?? '');
          setProfileBio(p.bio ?? '');
          setProfileAvatar(p.avatar ?? '');
          return;
        }
      }
      if (user) {
        setProfileDisplayName(user.displayName ?? '');
        setProfileUsername(user.username ?? '');
        setProfilePhone(user.phone ?? '');
        setProfileBio(user.bio ?? '');
        setProfileAvatar(user.avatar ?? '');
      }
    } catch {
      if (user) {
        setProfileDisplayName(user.displayName ?? '');
        setProfileUsername(user.username ?? '');
        setProfilePhone(user.phone ?? '');
        setProfileBio(user.bio ?? '');
        setProfileAvatar(user.avatar ?? '');
      }
    } finally {
      setLoadingProfile(false);
    }
  }, [user]);

  useEffect(() => {
    if (open) {
      void loadProfile();
      void loadMfaStatus();
      void loadSessions();
    } else {
      resetMfaForm();
      setProfileError('');
      setMediaPickerOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwMfaCode('');
      setPwUseRecovery(false);
      setPasswordError('');
      setConfirmAction(null);
    }
  }, [open, loadProfile, loadMfaStatus, loadSessions]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');

    const cleanName = profileDisplayName.trim();
    const cleanUsername = profileUsername.trim().toLowerCase();
    const cleanPhone = profilePhone.trim();
    const cleanBio = profileBio.trim();
    const cleanAvatar = profileAvatar.trim();

    if (cleanName.length < 2) {
      setProfileError(t('profileNameMinErr'));
      return;
    }
    if (cleanUsername && !/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
      setProfileError(t('profileUsernameInvalidErr'));
      return;
    }
    if (!isValidProfilePhone(cleanPhone)) {
      setProfileError(t('profilePhoneInvalidErr'));
      return;
    }
    if (!isSafeAvatarUrl(cleanAvatar)) {
      setProfileError(t('profileAvatarInvalidErr'));
      return;
    }

    const identityChanged =
      user && (cleanName !== user.displayName || cleanUsername !== (user.username ?? ''));

    setSavingProfile(true);
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: cleanName,
          username: cleanUsername,
          phone: cleanPhone,
          bio: cleanBio,
          avatar: cleanAvatar,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: {
          displayName: string;
          username?: string;
          phone?: string;
          bio?: string;
          avatar?: string;
        };
        error?: string;
      };
      if (!res.ok || !data.ok || !data.profile) {
        setProfileError(data.error || t('profileSaveErrToast'));
        return;
      }
      updateUser({
        displayName: data.profile.displayName,
        username: data.profile.username ?? '',
        phone: data.profile.phone ?? '',
        bio: data.profile.bio ?? '',
        avatar: data.profile.avatar ?? '',
      });
      setProfileDisplayName(data.profile.displayName);
      setProfileUsername(data.profile.username ?? '');
      setProfilePhone(data.profile.phone ?? '');
      setProfileBio(data.profile.bio ?? '');
      setProfileAvatar(data.profile.avatar ?? '');
      showToast(t('profileSavedToast'));
      if (identityChanged) {
        void refreshSession();
      }
    } catch {
      setProfileError(t('profileSaveErrToast'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDirectAvatarUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setProfileError('');
    setUploadingAvatar(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch('/api/auth/avatar', {
        method: 'POST',
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setProfileError(data.error || t('profileAvatarUploadErr'));
        return;
      }
      setProfileAvatar(data.url);
      showToast(t('profileAvatarUploadedHint'));
    } catch {
      setProfileError(t('profileAvatarUploadErr'));
    } finally {
      setUploadingAvatar(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  const mfaEnabled = Boolean(mfaStatus?.enabled);
  const requiredByPolicy = Boolean(mfaStatus?.requiredByPolicy);
  const dateLocale = locale === 'vi' ? 'vi-VN' : 'en-US';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8) {
      setPasswordError(t('profilePwMinLengthErr'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(t('profilePwMismatchErr'));
      return;
    }
    if (mfaEnabled && !pwMfaCode.trim()) {
      setPasswordError(t('profilePwMfaRequiredErr'));
      return;
    }

    setChangingPassword(true);
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          revokeOtherSessions: revokeOthersOnPw,
          ...(mfaEnabled
            ? pwUseRecovery
              ? { recoveryCode: pwMfaCode.trim() }
              : { code: pwMfaCode.trim() }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        revokedOtherSessions?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPasswordError(data.error || t('profilePwChangeErr'));
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwMfaCode('');
      showToast(
        data.revokedOtherSessions && data.revokedOtherSessions > 0
          ? t('profilePwChangedRevokedToast').replace(
              '{count}',
              String(data.revokedOtherSessions)
            )
          : t('profilePwChangedToast')
      );
      void loadSessions();
    } catch {
      setPasswordError(t('profilePwChangeErr'));
    } finally {
      setChangingPassword(false);
    }
  };

  const startQrFlow = async (mode: 'enroll' | 'rotate') => {
    setMfaActionMode(mode);
    setRecoveryCodes([]);
    setConfirmCode('');
    setActionPassword('');
    setQrDataUrl('');
    setSecret('');
    setMfaBusy(true);
    try {
      const res = await apiFetch('/api/auth/mfa/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = (await res.json().catch(() => ({}))) as {
        qrDataUrl?: string;
        secret?: string;
        error?: string;
      };
      if (!res.ok || !data.qrDataUrl || !data.secret) {
        showToast(data.error || t('mfaSetupInitFailed'));
        setMfaActionMode('none');
        return;
      }
      setQrDataUrl(data.qrDataUrl);
      setSecret(data.secret);
    } catch {
      showToast(t('mfaSetupInitFailed'));
      setMfaActionMode('none');
    } finally {
      setMfaBusy(false);
    }
  };

  const confirmQrFlow = async () => {
    const isRotate = mfaActionMode === 'rotate';
    if (!confirmCode.trim()) return;
    if (isRotate && !actionPassword) {
      showToast(t('profileMfaPasswordRequiredToast'));
      return;
    }
    setMfaBusy(true);
    try {
      const res = await apiFetch('/api/auth/mfa/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: confirmCode.trim(),
          ...(isRotate ? { currentPassword: actionPassword } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        recoveryCodes?: string[];
        recoveryCodesRemaining?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || t('mfaSetupInitFailed'));
        return;
      }
      resetMfaForm();
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setMfaStatus((prev) => ({
        enabled: true,
        recoveryCodesRemaining: Number(data.recoveryCodesRemaining ?? 0),
        requiredByPolicy: prev?.requiredByPolicy,
      }));
      showToast(isRotate ? t('profileMfaRotatedToast') : t('mfaEnabledToast'));
    } catch {
      showToast(t('mfaSetupInitFailed'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRegenRecoveryCodes = async () => {
    if (!actionPassword || !actionCode.trim()) {
      showToast(t('profileMfaPasswordRequiredToast'));
      return;
    }
    setMfaBusy(true);
    try {
      const res = await apiFetch('/api/auth/mfa/recovery-codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: actionPassword,
          code: actionCode.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        recoveryCodes?: string[];
        recoveryCodesRemaining?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || t('profileMfaRegenErrToast'));
        return;
      }
      resetMfaForm();
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setMfaStatus((prev) => ({
        enabled: true,
        recoveryCodesRemaining: Number(data.recoveryCodesRemaining ?? 0),
        requiredByPolicy: prev?.requiredByPolicy,
      }));
      showToast(t('profileMfaRegenSuccessToast'));
    } catch {
      showToast(t('profileMfaRegenErrToast'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisable = async () => {
    setMfaBusy(true);
    try {
      const res = await apiFetch('/api/auth/mfa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: actionPassword,
          code: actionCode.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || t('mfaDisableBlockedByPolicy'));
        return;
      }
      resetMfaForm();
      setRecoveryCodes([]);
      setMfaStatus((prev) => ({
        enabled: false,
        recoveryCodesRemaining: 0,
        requiredByPolicy: prev?.requiredByPolicy,
      }));
      showToast(t('mfaDisabledToast'));
    } catch {
      showToast(t('secDecisionError'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmSessionAction = async () => {
    if (!confirmAction) return;
    const busyKey =
      confirmAction.kind === 'single' ? confirmAction.session.jti : confirmAction.kind;
    setSessionBusyKey(busyKey);
    try {
      const payload =
        confirmAction.kind === 'single'
          ? { action: 'revoke_session', jti: confirmAction.session.jti }
          : confirmAction.kind === 'others'
            ? { action: 'revoke_other_sessions' }
            : { action: 'revoke_all_sessions' };

      const res = await apiFetch('/api/auth/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        revokedCount?: number;
        signedOutCurrent?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || t('profileSessionRevokeErrToast'));
        return;
      }
      if (data.signedOutCurrent) {
        onClose();
        await logout();
        showToast(t('toastSignedOut'));
        return;
      }
      showToast(
        confirmAction.kind === 'others'
          ? t('profileSessionsOthersRevokedToast').replace(
              '{count}',
              String(data.revokedCount ?? 0)
            )
          : t('profileSessionRevokedToast')
      );
      await loadSessions();
    } catch {
      showToast(t('profileSessionRevokeErrToast'));
    } finally {
      setSessionBusyKey('');
    }
  };

  const downloadCodes = () => {
    const content = [
      `Account: ${user?.email ?? ''}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      ...recoveryCodes,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tm-admin-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: SlideoverTab[] = [
    { id: 'profile', label: t('profileTabInfo'), icon: User },
    { id: 'password', label: t('profileTabPassword'), icon: Lock },
    { id: 'mfa_passkey', label: t('profileTabMfaPasskey'), icon: ShieldCheck },
    {
      id: 'sessions',
      label: t('profileTabSessions'),
      icon: Monitor,
      badge: activeSessionCount > 0 ? activeSessionCount : undefined,
    },
  ];

  const sessionStatusLabel: Record<MySessionItem['status'], string> = {
    active: t('profileSessionActive'),
    revoked: t('profileSessionRevoked'),
    expired: t('profileSessionExpired'),
  };

  return (
    <>
      <ResponsiveSlideover
        open={open}
        onClose={onClose}
        title={t('profileSecurityTitle')}
        subtitle={t('profileSecuritySubtitle')}
        icon={ShieldCheck}
        size="lg"
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as ProfileTab)}
      >
        <div className="space-y-4">
          {user && (
            <BentoCard solid bodyClassName="gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                {activeTab === 'profile' ? (
                  <div className="group relative shrink-0">
                    {!canUseMediaLibrary && (
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                        onChange={(e) => void handleDirectAvatarUpload(e.target.files)}
                        className="hidden"
                      />
                    )}
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => {
                        if (canUseMediaLibrary) {
                          setMediaPickerOpen(true);
                        } else {
                          avatarFileInputRef.current?.click();
                        }
                      }}
                      title={
                        canUseMediaLibrary
                          ? t('profileAvatarPickMediaBtn')
                          : t('profileAvatarUploadBtn')
                      }
                      aria-label={
                        canUseMediaLibrary
                          ? t('profileAvatarPickMediaBtn')
                          : t('profileAvatarUploadBtn')
                      }
                      className="relative block cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-wait"
                    >
                      <UserAvatar
                        src={profileAvatar}
                        displayName={profileDisplayName || user.displayName}
                        email={user.email}
                        size="xl"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/55 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        {uploadingAvatar || loadingProfile ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <Camera className="h-5 w-5" />
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-indigo-600 shadow-xs transition-colors group-hover:border-indigo-500 group-hover:bg-indigo-600 group-hover:text-white dark:text-indigo-400"
                      >
                        {uploadingAvatar || loadingProfile ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Camera className="h-3 w-3" />
                        )}
                      </span>
                    </button>
                    {profileAvatar && (
                      <button
                        type="button"
                        onClick={() => setProfileAvatar('')}
                        title={t('profileAvatarRemoveBtn')}
                        aria-label={t('profileAvatarRemoveBtn')}
                        className="absolute -top-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-[var(--tm-surface-solid)] bg-rose-600 text-white opacity-100 shadow-xs transition-opacity hover:bg-rose-700 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <UserAvatar
                    src={user.avatar}
                    displayName={user.displayName}
                    email={user.email}
                    size="lg"
                  />
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {activeTab === 'profile'
                        ? profileDisplayName || user.displayName
                        : user.displayName}
                    </p>
                    <StatusBadge label={roleLabels[user.role]} tone="info" />
                    {user.linkedEntityCode && (
                      <StatusBadge label={user.linkedEntityCode} tone="neutral" />
                    )}
                  </div>
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </p>
                  {activeTab === 'profile' && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {canUseMediaLibrary ? t('profileAvatarHint') : t('profileAvatarSelfHint')}
                    </p>
                  )}
                </div>
              </div>
            </BentoCard>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-4">
              <BentoCard solid bodyClassName="space-y-4">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                    <User className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('profileInfoTitle')}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('profileInfoDesc')}
                  </p>
                </div>

                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('profileDisplayNameLabel')}
                      </span>
                      <AppInput
                        type="text"
                        required
                        minLength={2}
                        maxLength={MAX_PROFILE_DISPLAY_NAME_LENGTH}
                        showCount
                        value={profileDisplayName}
                        onChange={(e) => setProfileDisplayName(e.target.value)}
                        placeholder={t('profileDisplayNamePlaceholder')}
                        className="h-9 w-full text-xs"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('profileUsernameLabel')}
                      </span>
                      <AppInput
                        type="text"
                        maxLength={40}
                        showCount={false}
                        value={profileUsername}
                        onChange={(e) => setProfileUsername(e.target.value)}
                        placeholder={t('profileUsernamePlaceholder')}
                        className="h-9 w-full font-mono text-xs"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('profileEmailLabel')}
                      </span>
                      <AppInput
                        type="email"
                        disabled
                        readOnly
                        value={user?.email ?? ''}
                        className="h-9 w-full font-mono text-xs"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('profilePhoneLabel')}
                      </span>
                      <AppInput
                        type="tel"
                        maxLength={MAX_PROFILE_PHONE_LENGTH}
                        showCount={false}
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        placeholder={t('profilePhonePlaceholder')}
                        className="h-9 w-full font-mono text-xs"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('profileBioLabel')}
                    </span>
                    <AppTextarea
                      rows={3}
                      maxLength={MAX_PROFILE_BIO_LENGTH}
                      showCount
                      value={profileBio}
                      onChange={(e) => setProfileBio(e.target.value)}
                      placeholder={t('profileBioPlaceholder')}
                      className="text-xs"
                    />
                  </label>

                  {profileError && <p className="text-xs text-rose-500">{profileError}</p>}

                  <Button type="submit" size="sm" disabled={savingProfile || loadingProfile}>
                    {savingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>{t('profileSaveBtn')}</span>
                  </Button>
                </form>
              </BentoCard>
            </div>
          )}

          {activeTab === 'password' && (
            <BentoCard solid bodyClassName="space-y-4">
              <div className="space-y-1">
                <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                  <Lock className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('profilePwTitle')}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('profilePwDesc')}</p>
              </div>

              <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('profilePwCurrentLabel')}
                  </span>
                  <AppPasswordInput
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-9 w-full text-xs"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('profilePwNewLabel')}
                    </span>
                    <AppPasswordInput
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-9 w-full text-xs"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('profilePwConfirmLabel')}
                    </span>
                    <AppPasswordInput
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-9 w-full text-xs"
                    />
                  </label>
                </div>

                {mfaEnabled && (
                  <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {pwUseRecovery ? t('mfaRecoveryCodeLabel') : t('mfaCodeLabel')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPwUseRecovery((v) => !v);
                          setPwMfaCode('');
                        }}
                        className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {pwUseRecovery ? t('mfaUseTotpLink') : t('mfaUseRecoveryLink')}
                      </button>
                    </div>
                    <AppInput
                      type="text"
                      required
                      maxLength={pwUseRecovery ? 16 : 6}
                      inputMode={pwUseRecovery ? 'text' : 'numeric'}
                      value={pwMfaCode}
                      onChange={(e) => setPwMfaCode(e.target.value)}
                      placeholder={
                        pwUseRecovery ? t('mfaRecoveryCodePlaceholder') : t('mfaCodePlaceholder')
                      }
                      className="h-9 w-full font-mono text-xs tracking-[0.15em]"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={revokeOthersOnPw}
                    onChange={(e) => setRevokeOthersOnPw(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{t('profilePwRevokeOthersLabel')}</span>
                </label>

                {passwordError && <p className="text-xs text-rose-500">{passwordError}</p>}

                <Button type="submit" size="sm" disabled={changingPassword}>
                  {changingPassword ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  <span>{t('profilePwSubmitBtn')}</span>
                </Button>
              </form>
            </BentoCard>
          )}

          {activeTab === 'mfa_passkey' && (
            <div className="space-y-4">
              <BentoCard solid bodyClassName="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                      <span>{t('secMyMfaTitle')}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('secMyMfaDesc')}</p>
                  </div>
                  {loadingMfa ? (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  ) : (
                    <StatusBadge
                      label={mfaEnabled ? t('mfaStatusEnabled') : t('mfaStatusDisabled')}
                      tone={mfaEnabled ? 'success' : 'neutral'}
                      dot
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {requiredByPolicy && (
                    <StatusBadge label={t('mfaPolicyRequiredBadge')} tone="warning" />
                  )}
                  {mfaEnabled && (
                    <span className="font-mono tabular-nums">
                      {t('mfaRecoveryRemainingLabel')}: {mfaStatus?.recoveryCodesRemaining ?? 0}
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
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(recoveryCodes.join('\n'));
                          setCopiedCodes(true);
                          setTimeout(() => setCopiedCodes(false), 1500);
                        }}
                      >
                        {copiedCodes ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{t('mfaCopyAllCodesBtn')}</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={downloadCodes}>
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('mfaDownloadCodesBtn')}</span>
                      </Button>
                    </div>
                  </div>
                )}

                {!mfaEnabled && mfaActionMode === 'none' && (
                  <Button size="sm" onClick={() => void startQrFlow('enroll')}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{t('mfaEnableBtn')}</span>
                  </Button>
                )}

                {mfaEnabled && mfaActionMode === 'none' && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => void startQrFlow('rotate')}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{t('profileMfaRotateBtn')}</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setActionPassword('');
                        setActionCode('');
                        setMfaActionMode('regen');
                      }}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>{t('profileMfaRegenBtn')}</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={requiredByPolicy}
                      onClick={() => {
                        setActionPassword('');
                        setActionCode('');
                        setMfaActionMode('disable');
                      }}
                      className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      <span>{t('mfaDisableBtn')}</span>
                    </Button>
                  </div>
                )}

                {(mfaActionMode === 'enroll' || mfaActionMode === 'rotate') && (
                  <div className="space-y-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                    {mfaActionMode === 'rotate' && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {t('profileMfaRotateDesc')}
                      </p>
                    )}
                    {qrDataUrl ? (
                      <div className="flex justify-center rounded-md bg-white p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qrDataUrl}
                          alt={t('mfaQrAlt')}
                          width={160}
                          height={160}
                          className="h-40 w-40"
                        />
                      </div>
                    ) : (
                      <div className="flex justify-center py-6">
                        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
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
                    {mfaActionMode === 'rotate' && (
                      <AppPasswordInput
                        value={actionPassword}
                        onChange={(e) => setActionPassword(e.target.value)}
                        placeholder={t('profilePwCurrentLabel')}
                        className="h-9 w-full text-xs"
                      />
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
                      <Button size="sm" disabled={mfaBusy || !secret} onClick={() => void confirmQrFlow()}>
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>
                          {mfaActionMode === 'rotate'
                            ? t('profileMfaRotateConfirmBtn')
                            : t('mfaConfirmEnableBtn')}
                        </span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={mfaBusy}
                        onClick={() => void startQrFlow(mfaActionMode)}
                      >
                        {t('mfaRegenerateQrBtn')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={resetMfaForm}>
                        {t('cancel')}
                      </Button>
                    </div>
                  </div>
                )}

                {mfaActionMode === 'regen' && (
                  <div className="space-y-2.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {t('profileMfaRegenDesc')}
                    </p>
                    <AppPasswordInput
                      value={actionPassword}
                      onChange={(e) => setActionPassword(e.target.value)}
                      placeholder={t('profilePwCurrentLabel')}
                      className="h-9 w-full text-xs"
                    />
                    <AppInput
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={actionCode}
                      onChange={(e) => setActionCode(e.target.value)}
                      placeholder={t('mfaCodePlaceholder')}
                      className="h-9 w-full font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" disabled={mfaBusy} onClick={() => void handleRegenRecoveryCodes()}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t('profileMfaRegenBtn')}</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={resetMfaForm}>
                        {t('cancel')}
                      </Button>
                    </div>
                  </div>
                )}

                {mfaActionMode === 'disable' && (
                  <div className="space-y-2.5 rounded-md border border-rose-500/25 bg-rose-500/5 p-3">
                    <AppPasswordInput
                      value={actionPassword}
                      onChange={(e) => setActionPassword(e.target.value)}
                      placeholder={t('mfaDisablePasswordLabel')}
                      className="h-9 w-full text-xs"
                    />
                    <AppInput
                      type="text"
                      maxLength={16}
                      value={actionCode}
                      onChange={(e) => setActionCode(e.target.value)}
                      placeholder={t('mfaCodePlaceholder')}
                      className="h-9 w-full font-mono text-xs"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={mfaBusy}
                        onClick={() => void handleDisable()}
                        className="bg-rose-600 text-white hover:bg-rose-700"
                      >
                        {t('mfaDisableBtn')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={resetMfaForm}>
                        {t('cancel')}
                      </Button>
                    </div>
                  </div>
                )}
              </BentoCard>

              <PasskeyManagerCard showToast={showToast} />
            </div>
          )}

          {activeTab === 'sessions' && (
            <BentoCard solid bodyClassName="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                    <Monitor className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('profileSessionsTitle')}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('profileSessionsDesc')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  title={t('actionRefresh')}
                  onClick={() => void loadSessions()}
                >
                  <RefreshCw className={loadingSessions ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={otherActiveCount === 0 || Boolean(sessionBusyKey)}
                  onClick={() => setConfirmAction({ kind: 'others' })}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>
                    {t('profileRevokeOthersBtn')} ({otherActiveCount})
                  </span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={activeSessionCount === 0 || Boolean(sessionBusyKey)}
                  onClick={() => setConfirmAction({ kind: 'all' })}
                  className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('profileRevokeAllBtn')}</span>
                </Button>
              </div>

              {loadingSessions && sessions.length === 0 ? (
                <div className="flex items-center justify-center py-8 text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : sessions.length === 0 ? (
                <p className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('profileSessionsEmpty')}
                </p>
              ) : (
                <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                  {sessions.map((sess) => {
                    const device = parseUserAgentDevice(sess.userAgent);
                    const DeviceIcon =
                      device.kind === 'mobile'
                        ? Smartphone
                        : device.kind === 'tablet'
                          ? Tablet
                          : Monitor;

                    return (
                      <div
                        key={sess.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-600 dark:text-slate-300">
                            <DeviceIcon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                                {device.label}
                              </span>
                              {sess.isCurrent && (
                                <StatusBadge label={t('profileSessionCurrentBadge')} tone="info" />
                              )}
                              <StatusBadge
                                label={sessionStatusLabel[sess.status]}
                                tone={SESSION_STATUS_TONE[sess.status]}
                                dot
                              />
                            </div>
                            <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                              {sess.ip || 'IP —'} ·{' '}
                              {new Date(sess.createdAt).toLocaleString(dateLocale)}
                            </p>
                          </div>
                        </div>

                        {sess.status === 'active' && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={sessionBusyKey === sess.jti}
                            onClick={() => setConfirmAction({ kind: 'single', session: sess })}
                            className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            <span>{t('profileRevokeOneBtn')}</span>
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </BentoCard>
          )}
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmSessionAction}
        title={
          confirmAction?.kind === 'all'
            ? t('profileRevokeAllTitle')
            : confirmAction?.kind === 'others'
              ? t('profileRevokeOthersTitle')
              : t('profileRevokeOneTitle')
        }
        message={
          confirmAction?.kind === 'all'
            ? t('profileRevokeAllMsg')
            : confirmAction?.kind === 'others'
              ? t('profileRevokeOthersMsg').replace('{count}', String(otherActiveCount))
              : confirmAction?.session.isCurrent
                ? t('profileRevokeCurrentMsg')
                : t('profileRevokeOneMsg')
        }
        confirmLabel={t('profileRevokeOneBtn')}
        danger
      />

      {canUseMediaLibrary && (
        <MediaPickerModal
          open={mediaPickerOpen}
          onClose={() => setMediaPickerOpen(false)}
          multiple={false}
          defaultFolder="general"
          resourceTypeFilter="image"
          selectedUrls={profileAvatar ? [profileAvatar] : []}
          title={t('profileAvatarPickerTitle')}
          onSelect={(assets) => {
            if (assets[0]?.url) {
              setProfileAvatar(assets[0].url);
              showToast(t('profileAvatarSelectedHint'));
            }
            setMediaPickerOpen(false);
          }}
        />
      )}
    </>
  );
}
