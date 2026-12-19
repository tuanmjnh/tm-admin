'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Fingerprint,
  Globe,
  KeyRound,
  LogIn,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useAuth, type AuthUser, type ClientPermissionMatrix } from '@/components/tm-ui/AuthProvider';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import { AppInput, AppPasswordInput } from '@/components/ui/input';

type AuthStep = 'password' | 'mfa_verify' | 'mfa_setup' | 'recovery_codes';

export function LoginView() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { brand } = useBrand();
  const {
    user,
    authenticated,
    loading,
    login,
    signInWithPasskey,
    verifyMfa,
    completeSession,
    logout,
  } = useAuth();

  const [step, setStep] = useState<AuthStep>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [challengeEmail, setChallengeEmail] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [manualSecret, setManualSecret] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [pendingHomeRoute, setPendingHomeRoute] = useState<'/' | '/portal' | '/supplier'>('/');
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isVi = locale === 'vi';

  const roleLabels = {
    root: t('accountRoleRoot'),
    admin: t('accountRoleAdmin'),
    staff: t('accountRoleStaff'),
    customer: t('accountRoleCustomer'),
    supplier: t('accountRoleSupplier'),
  };

  const initMfaSetup = useCallback(
    async (tok: string) => {
      setError('');
      setQrDataUrl('');
      setManualSecret('');
      try {
        const res = await fetch('/api/auth/mfa/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ challengeToken: tok }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          qrDataUrl?: string;
          secret?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.qrDataUrl || !data.secret) {
          setError(data.error || t('mfaSetupInitFailed'));
          return;
        }
        setQrDataUrl(data.qrDataUrl);
        setManualSecret(data.secret);
      } catch {
        setError(t('mfaSetupInitFailed'));
      }
    },
    [t]
  );

  useEffect(() => {
    if (step === 'mfa_setup' && challengeToken && !qrDataUrl) {
      void initMfaSetup(challengeToken);
    }
  }, [step, challengeToken, qrDataUrl, initMfaSetup]);

  const resetToPasswordStep = () => {
    setStep('password');
    setChallengeToken('');
    setChallengeEmail('');
    setMfaCode('');
    setUseRecovery(false);
    setQrDataUrl('');
    setManualSecret('');
    setRecoveryCodes([]);
    setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setError('');
    const result = await login(email.trim(), password);
    setSubmitting(false);

    if (result.mfaRequired && result.challengeToken) {
      setChallengeToken(result.challengeToken);
      setChallengeEmail(result.email || email.trim());
      setMfaCode('');
      setUseRecovery(false);
      setStep(result.mfaMode === 'setup' ? 'mfa_setup' : 'mfa_verify');
      return;
    }

    if (!result.ok) {
      setError(result.error ?? (isVi ? 'Thông tin đăng nhập không đúng' : 'Invalid credentials'));
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const handlePasskeyLogin = async () => {
    setSubmitting(true);
    setError('');
    const result = await signInWithPasskey(email.trim() || undefined);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? t('passkeyRegisterErrorToast'));
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || !mfaCode.trim()) return;
    setSubmitting(true);
    setError('');
    const result = await verifyMfa(
      challengeToken,
      useRecovery ? { recoveryCode: mfaCode.trim() } : { code: mfaCode.trim() }
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error || (isVi ? 'Mã xác thực không hợp lệ' : 'Invalid verification code'));
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || !mfaCode.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/mfa/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ challengeToken, code: mfaCode.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        token?: string;
        user?: AuthUser;
        permissions?: ClientPermissionMatrix;
        homeRoute?: '/' | '/portal' | '/supplier';
        recoveryCodes?: string[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.user) {
        setError(data.error || (isVi ? 'Mã xác thực không hợp lệ' : 'Invalid code'));
        return;
      }
      completeSession({
        token: data.token,
        user: data.user,
        permissions: data.permissions,
        homeRoute: data.homeRoute,
      });
      setPendingHomeRoute(data.homeRoute ?? '/');
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setStep('recovery_codes');
    } catch {
      setError(t('mfaSetupInitFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (val: string, kind: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'secret') {
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 1500);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 1500);
      }
    } catch {
      // Ignore clipboard restriction
    }
  };

  const downloadRecoveryCodes = () => {
    const content = [
      `${brand.name} — Recovery Codes`,
      `Account: ${challengeEmail || user?.email || ''}`,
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

  const roleRoute =
    user?.role === 'customer' ? '/portal' : user?.role === 'supplier' ? '/supplier' : '/';

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden text-slate-900 dark:text-slate-100">
      <AppBackdrop grid />

      <header className="relative z-20 flex h-14 w-full items-center justify-end gap-2 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface)] text-slate-600 backdrop-blur-md transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setLocale(isVi ? 'en' : 'vi')}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface)] px-2.5 text-[11px] font-normal text-slate-600 backdrop-blur-md transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{locale.toUpperCase()}</span>
        </button>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-center gap-10 px-6 py-8 lg:grid-cols-12 lg:gap-12">
        <section className="hidden flex-col items-start lg:col-span-6 lg:flex">
          <div className="flex items-center gap-3">
            <BrandIcon size="lg" />
            <div>
              <p className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                {brand.name}
              </p>
              <p className="text-[10px] font-medium tracking-[0.16em] text-slate-500 uppercase dark:text-slate-400">
                CONTROL PLANE
              </p>
            </div>
          </div>

          <h1 className="mt-7 font-display text-4xl leading-[1.12] font-bold tracking-tight text-slate-900 dark:text-white">
            {isVi ? (
              <>
                Trung tâm điều hành
                <br />
                cho toàn bộ doanh nghiệp
              </>
            ) : (
              <>
                The control plane for
                <br />
                your entire business
              </>
            )}
          </h1>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {isVi
              ? 'Hệ thống quản trị độc lập cho thương mại đa kênh, kho vận, kế toán, nội dung đa ngôn ngữ và cấu hình AI/Lưu trữ trên MongoDB.'
              : 'Self-contained business control plane for commerce, inventory, finance, multi-language CMS, and AI/Storage integrations on MongoDB.'}
          </p>
        </section>

        <section className="flex justify-center lg:col-span-6 lg:justify-end">
          <div className="glass-panel w-full max-w-[420px] p-7 sm:p-8">
            <div className="mb-6 flex flex-col items-center text-center">
              <BrandIcon size="lg" glow className="mb-4" />

              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {step === 'mfa_verify'
                    ? t('mfaVerifyTitle')
                    : step === 'mfa_setup'
                      ? t('mfaSetupTitle')
                      : step === 'recovery_codes'
                        ? t('mfaRecoverySavedTitle')
                        : isVi
                          ? 'Đăng nhập quản trị'
                          : 'Admin Sign In'}
                </h2>
                {step === 'password' && (
                  <span className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    v0.1.0
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {step === 'mfa_verify'
                  ? t('mfaVerifyDesc').replace('{email}', challengeEmail)
                  : step === 'mfa_setup'
                    ? t('mfaSetupDesc').replace('{email}', challengeEmail)
                    : step === 'recovery_codes'
                      ? t('mfaRecoverySavedDesc')
                      : isVi
                        ? 'Đăng nhập bằng tài khoản được cấp phép để truy cập hệ thống'
                        : 'Sign in with your authorized system account'}
              </p>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {isVi ? 'Đang kiểm tra phiên đăng nhập...' : 'Checking session...'}
              </div>
            ) : step === 'recovery_codes' ? (
              <div className="space-y-4">
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{t('mfaRecoverySavedDesc')}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3 font-mono text-xs tabular-nums">
                  {recoveryCodes.map((code) => (
                    <div
                      key={code}
                      className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2.5 py-1.5 text-center text-slate-800 dark:text-slate-100"
                    >
                      {code}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                  >
                    {copiedCodes ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{t('mfaCopyAllCodesBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadRecoveryCodes}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('mfaDownloadCodesBtn')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(pendingHomeRoute)}
                  className="btn-glass-primary h-10 w-full gap-1.5 px-4"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t('mfaContinueWorkspaceBtn')}</span>
                </button>
              </div>
            ) : step === 'mfa_verify' ? (
              <form onSubmit={(e) => void handleVerifyMfa(e)} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {useRecovery ? t('mfaRecoveryCodeLabel') : t('mfaCodeLabel')}
                  </span>
                  <AppInput
                    type="text"
                    required
                    autoFocus
                    autoComplete="one-time-code"
                    inputMode={useRecovery ? 'text' : 'numeric'}
                    maxLength={useRecovery ? 16 : 6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder={
                      useRecovery ? t('mfaRecoveryCodePlaceholder') : t('mfaCodePlaceholder')
                    }
                    className="h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-center font-mono text-base tracking-[0.22em] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-glass-primary mt-1 h-10 w-full gap-2 px-4 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t('mfaVerifyBtn')}</span>
                </button>

                <div className="flex items-center justify-between pt-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setUseRecovery((prev) => !prev);
                      setMfaCode('');
                      setError('');
                    }}
                    className="text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {useRecovery ? t('mfaUseTotpLink') : t('mfaUseRecoveryLink')}
                  </button>
                  <button
                    type="button"
                    onClick={resetToPasswordStep}
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  >
                    {t('mfaBackToLoginBtn')}
                  </button>
                </div>
              </form>
            ) : step === 'mfa_setup' ? (
              <form onSubmit={(e) => void handleConfirmSetup(e)} className="space-y-3.5">
                {qrDataUrl && (
                  <div className="flex flex-col items-center gap-2 rounded-md border border-[var(--tm-hairline)] bg-white p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt={t('mfaQrAlt')}
                      width={176}
                      height={176}
                      className="h-44 w-44"
                    />
                  </div>
                )}

                {manualSecret && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t('mfaManualSecretLabel')}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-100">
                        {manualSecret}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(manualSecret, 'secret')}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] text-slate-600 hover:bg-[var(--tm-surface-solid)] dark:text-slate-300"
                    >
                      {copiedSecret ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('mfaCodeLabel')}
                  </span>
                  <AppInput
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder={t('mfaCodePlaceholder')}
                    className="h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-center font-mono text-base tracking-[0.22em] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting || !manualSecret}
                  className="btn-glass-primary h-10 w-full gap-2 px-4 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t('mfaConfirmEnableBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={resetToPasswordStep}
                  className="w-full text-center text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  {t('mfaBackToLoginBtn')}
                </button>
              </form>
            ) : authenticated && user ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    {isVi ? 'Đã đăng nhập' : 'Signed in'}
                  </p>
                  <p className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                    {user.displayName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{user.email}</p>
                  <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--tm-hairline)] bg-white/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
                    <ShieldCheck className="h-3 w-3 text-emerald-500" />
                    <span>{roleLabels[user.role]}</span>
                    {user.linkedEntityCode && (
                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        · {user.linkedEntityCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link href={roleRoute} className="btn-glass-primary h-10 flex-1 gap-1.5 px-4">
                    <span>
                      {user.role === 'customer'
                        ? t('navCustomerPortal')
                        : user.role === 'supplier'
                          ? t('supplierPortalTitle')
                          : t('authBackWorkspace')}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="h-10 rounded-md border border-[var(--tm-hairline-strong)] px-4 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                  >
                    {t('accountSignOutAction')}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isVi ? 'Email hoặc Tên đăng nhập' : 'Email or Username'}
                  </span>
                  <AppInput
                    type="text"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isVi ? 'admin hoặc name@company.vn' : 'admin or name@company.vn'}
                    className="h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('authFieldPassword')}
                  </span>
                  <AppPasswordInput
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-glass-primary mt-1 h-10 w-full gap-2 px-4 disabled:opacity-50"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{t('authBtnSignIn')}</span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="h-px flex-1 bg-[var(--tm-hairline)]" />
                  <span className="px-2.5 text-[10px] uppercase tracking-wider text-slate-400">
                    {t('passkeyDividerOr')}
                  </span>
                  <div className="h-px flex-1 bg-[var(--tm-hairline)]" />
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handlePasskeyLogin()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[var(--tm-hairline-strong)] bg-white/60 px-4 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] disabled:opacity-50 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.07]"
                >
                  <Fingerprint className="h-4 w-4 text-indigo-500" />
                  <span>{t('passkeySignInBtn')}</span>
                </button>

                <p className="pt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi
                    ? 'Tài khoản chỉ được cấp phát bởi Quản trị viên hệ thống.'
                    : 'Accounts are provisioned exclusively by system administrators.'}
                </p>
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="relative z-10 py-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center justify-center gap-2.5">
          <Link href="/privacy" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalPrivacyTitle')}
          </Link>
          <span>·</span>
          <Link href="/terms" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalTermsTitle')}
          </Link>
        </div>
        <p className="mt-1 text-slate-400 dark:text-slate-500">
          {brand.name} · v0.1.0
        </p>
      </footer>
    </div>
  );
}
