'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Globe,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';

export function LoginView() {
  const router = useRouter();
  const { locale, setLocale, t } = useI18n();
  const {
    user,
    authenticated,
    loading,
    setupRequired,
    hubConfigured,
    hubLoginUrl,
    login,
    setupAdmin,
    registerPortal,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [portalRole, setPortalRole] = useState<'customer' | 'supplier'>('customer');
  const [entityCode, setEntityCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
    router.push(result.homeRoute ?? '/');
  };

  const handleRegisterPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim() || password.length < 8) return;
    setSubmitting(true);
    setError('');
    const result = await registerPortal({
      email: email.trim(),
      displayName: displayName.trim(),
      password,
      role: portalRole,
      linkedEntityCode: entityCode.trim(),
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Registration failed');
      return;
    }
    router.push(result.homeRoute ?? '/portal');
  };

  const roleRoute =
    user?.role === 'customer' ? '/portal' : user?.role === 'supplier' ? '/supplier' : '/';

  return (
    <div className="relative flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      <AppBackdrop />

      <header className="tm-chrome-glass sticky top-0 z-20 border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-display text-xs font-bold text-white">
              TM
            </div>
            <span className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              {t('brand')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === 'vi' ? 'en' : 'vi')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="uppercase">{locale}</span>
            </button>
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('authBackWorkspace')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="mb-6 space-y-1.5 text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {setupRequired ? t('authSetupTitle') : t('authTitle')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {setupRequired ? t('authSetupDesc') : t('authSubtitle')}
          </p>
        </div>

        <BentoCard>
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {locale === 'vi' ? 'Đang kiểm tra phiên đăng nhập...' : 'Checking session...'}
            </div>
          ) : authenticated && user ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600/12 font-display text-sm font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                  {user.displayName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {user.displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {user.email} · {roleLabels[user.role]}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Link
                  href={roleRoute}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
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
                  className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  {t('accountSignOutAction')}
                </button>
              </div>
            </div>
          ) : setupRequired ? (
            <form onSubmit={(e) => void handleSetupAdmin(e)} className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t('accountRoleAdmin')}</span>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldFullName')}
                </span>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nguyễn Minh Tuấn"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('authFieldEmail')}
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.vn"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('authFieldPassword')} ({t('authFieldPasswordHint')})
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>

              {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{t('authBtnSetupAdmin')}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={cn(
                    'min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap',
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  )}
                >
                  {t('authTabLogin')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={cn(
                    'min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap',
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  )}
                >
                  {t('authTabRegisterPortal')}
                </button>
              </div>

              {mode === 'login' ? (
                <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('authFieldEmail')}
                    </span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.vn"
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('authFieldPassword')}
                    </span>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>

                  {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{t('authBtnSignIn')}</span>
                  </button>

                  {hubConfigured && hubLoginUrl && (
                    <a
                      href={hubLoginUrl}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white/80 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      <span>{t('authBtnTmHub')}</span>
                    </a>
                  )}
                </form>
              ) : (
                <form onSubmit={(e) => void handleRegisterPortal(e)} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { value: 'customer', label: t('accountRoleCustomer') },
                        { value: 'supplier', label: t('accountRoleSupplier') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPortalRole(opt.value)}
                        className={cn(
                          'min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors',
                          portalRole === opt.value
                            ? 'border-indigo-500 bg-indigo-50/70 text-slate-900 dark:border-indigo-400/60 dark:bg-indigo-500/12 dark:text-white'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/6'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('fieldFullName')}
                    </span>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('authFieldEmail')}
                    </span>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('authFieldEntityCode')}
                    </span>
                    <input
                      type="text"
                      value={entityCode}
                      onChange={(e) => setEntityCode(e.target.value)}
                      placeholder={portalRole === 'supplier' ? 'NCC-201' : 'KH-1001'}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm uppercase text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('authFieldPassword')} ({t('authFieldPasswordHint')})
                    </span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>

                  {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{t('authBtnRegisterPortal')}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </BentoCard>
      </main>
    </div>
  );
}
