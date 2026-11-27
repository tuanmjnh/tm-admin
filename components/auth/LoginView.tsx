'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import { AppInput } from '@/components/ui/input';

export function LoginView() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { brand } = useBrand();
  const {
    user,
    authenticated,
    loading,
    setupRequired,
    hubConfigured,
    login,
    verifyTotp,
    setupAdmin,
    logout,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [pendingTotpToken, setPendingTotpToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isVi = locale === 'vi';

  const roleLabels = {
    admin: t('accountRoleAdmin'),
    staff: t('accountRoleStaff'),
    customer: t('accountRoleCustomer'),
    supplier: t('accountRoleSupplier'),
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim() || password.length < 8) return;
    setSubmitting(true);
    setError('');
    const result = await setupAdmin(email.trim(), displayName.trim(), password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Setup failed');
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setError('');
    const result = await login(email.trim(), password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Invalid credentials');
      return;
    }
    if (result.totpRequired && result.pendingTotpToken) {
      setPendingTotpToken(result.pendingTotpToken);
      setTotpCode('');
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTotpToken || !totpCode.trim()) return;
    setSubmitting(true);
    setError('');
    const result = await verifyTotp(totpCode.trim(), pendingTotpToken);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Invalid verification code');
      return;
    }
    router.push(result.homeRoute ?? '/');
  };

  const roleRoute =
    user?.role === 'customer' ? '/portal' : user?.role === 'supplier' ? '/supplier' : '/';

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden text-slate-900 dark:text-slate-100">
      <AppBackdrop grid />

      {/* Minimal Top-Right Floating Controls */}
      <header className="relative z-20 flex h-14 w-full items-center justify-end gap-2 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface)] text-slate-600 backdrop-blur-md transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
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
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface)] px-2.5 text-[11px] font-medium text-slate-600 backdrop-blur-md transition-colors hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{locale.toUpperCase()}</span>
        </button>
      </header>

      {/* Split Asymmetric Linear Hero + Glass Card */}
      <main className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 grid-cols-1 items-center gap-10 px-6 py-8 lg:grid-cols-12 lg:gap-12">
        {/* Left Editorial Brand Column */}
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
              ? 'Một hệ thống định danh, quản trị thương mại đa kênh, kho vận và nội dung đa ngôn ngữ tập trung.'
              : 'One unified identity, omnichannel commerce, inventory, and multi-language content surface.'}
          </p>
        </section>

        {/* Right Glass Auth Card */}
        <section className="flex justify-center lg:col-span-6 lg:justify-end">
          <div className="glass-panel w-full max-w-[390px] p-7 sm:p-8">
            {/* Centered Card Brand Logo */}
            <div className="mb-6 flex flex-col items-center text-center">
              <BrandIcon size="lg" glow className="mb-4" />

              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  {setupRequired
                    ? t('authSetupTitle')
                    : isVi
                      ? 'Chào mừng trở lại'
                      : 'Welcome back'}
                </h2>
                <span className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  v0.1.0
                </span>
              </div>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {setupRequired
                  ? t('authSetupDesc')
                  : isVi
                    ? 'Đăng nhập vào tài khoản của bạn'
                    : 'Sign in to your account'}
              </p>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {isVi ? 'Đang kiểm tra phiên đăng nhập...' : 'Checking session...'}
              </div>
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
                  <Link
                    href={roleRoute}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
                  >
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
                    className="h-10 rounded-lg border border-[var(--tm-hairline-strong)] px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                  >
                    {t('accountSignOutAction')}
                  </button>
                </div>
              </div>
            ) : setupRequired ? (
              <form onSubmit={(e) => void handleSetupAdmin(e)} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('fieldFullName')}
                  </span>
                  <AppInput
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Nguyễn Minh Tuấn"
                    className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('authFieldEmail')}
                  </span>
                  <AppInput
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@company.vn"
                    className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('authFieldPassword')} ({t('authFieldPasswordHint')})
                  </span>
                  <div className="relative">
                    <AppInput
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 pr-9 pl-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t('authBtnSetupAdmin')}</span>
                </button>
              </form>
            ) : pendingTotpToken ? (
              <form onSubmit={(e) => void handleVerifyTotp(e)} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isVi ? 'Mã xác thực 2FA (TOTP)' : '2FA Verification Code (TOTP)'}
                  </span>
                  <AppInput
                    type="text"
                    required
                    inputMode="numeric"
                    autoFocus
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-center font-mono text-base tracking-[0.25em] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Xác nhận mã' : 'Verify Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPendingTotpToken(null);
                    setTotpCode('');
                    setError('');
                  }}
                  className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  {isVi ? 'Quay lại đăng nhập' : 'Back to sign in'}
                </button>
              </form>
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
                    className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('authFieldPassword')}
                  </span>
                  <div className="relative">
                    <AppInput
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-10 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-white/75 pr-9 pl-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:bg-white/[0.04] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                {error && <p className="text-xs text-rose-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{t('authBtnSignIn')}</span>
                </button>

                {hubConfigured && (
                  <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    <Building2 className="h-3.5 w-3.5" />
                    <span>
                      {isVi ? 'Xác thực tập trung qua TM-Hub' : 'Authenticated via TM-Hub IAM'}
                    </span>
                  </div>
                )}

                <p className="pt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi
                    ? 'Tài khoản nhân sự, đối tác và khách hàng do Quản trị viên cấp.'
                    : 'Staff, partner, and customer accounts are provisioned by Admin.'}
                </p>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 py-5 text-center text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center justify-center gap-2.5">
          <Link href="/privacy" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link href="/terms" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            Terms of Service
          </Link>
        </div>
        <p className="mt-1 text-slate-400 dark:text-slate-500">
          {brand.name} · v0.1.0
        </p>
      </footer>
    </div>
  );
}
