'use client';

import React, { useMemo, useState } from 'react';
import { Download, FileJson, Globe, Plus, Star } from 'lucide-react';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { PRESET_EXTRA_LANGUAGES } from '@/lib/i18n/messages';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { PageAction } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import type { ContentPost } from './PostsView';

interface LanguagesViewProps {
  posts: ContentPost[];
  showToast: (msg: string) => void;
}

export function LanguagesView({ posts, showToast }: LanguagesViewProps) {
  const {
    locale,
    t,
    contentLanguages,
    addContentLanguage,
    toggleContentLanguage,
    setDefaultContentLanguage,
  } = useI18n();

  const [addLangSlideoverOpen, setAddLangSlideoverOpen] = useState(false);
  const [newLangCode, setNewLangCode] = useState('');
  const [newLangName, setNewLangName] = useState('');

  const handleAddCustomLanguage = async (preset?: {
    code: string;
    name: string;
    nativeName: string;
  }) => {
    const payload = preset ?? {
      code: newLangCode,
      name: newLangName || newLangCode.toUpperCase(),
      nativeName: newLangName || newLangCode.toUpperCase(),
    };
    const ok = await addContentLanguage(payload);
    if (ok) {
      showToast(t('toastAddedLanguage'));
      setNewLangCode('');
      setNewLangName('');
      setAddLangSlideoverOpen(false);
    } else {
      showToast(t('langAlreadyExists'));
    }
  };

  const languageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'add-language',
        label: t('actionAddLanguage'),
        icon: Plus,
        primary: true,
        onSelect: () => setAddLangSlideoverOpen(true),
      },
      {
        id: 'export-languages-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-languages.csv',
            [t('langColCode'), t('langColName'), t('langColRole'), t('langColState')],
            contentLanguages.map((l) => [
              l.code,
              `${l.nativeName} (${l.name})`,
              l.isDefault ? t('langRoleDefault') : t('langRoleSecondary'),
              l.enabled ? t('langStateActive') : t('langStateDisabled'),
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-languages-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-languages.json', {
            exportedAt: new Date().toISOString(),
            total: contentLanguages.length,
            items: contentLanguages,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, contentLanguages]
  );

  return (
    <>
      <Page
        title={t('languagesTitle')}
        subtitle={t('languagesSubtitle')}
        actions={languageActions}
      >
        <BentoGrid>
          <BentoCard
            span={12}
            spanSm={6}
            solid
            title={t('langListTitle')}
            subtitle={t('langListSubtitle')}
            flush
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400">
                    <th className="px-4 py-2.5 font-medium">{t('langColName')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('langColCode')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('langColCoverage')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('langColRole')}</th>
                    <th className="px-4 py-2.5 font-medium">{t('langColState')}</th>
                    <th className="w-12 px-4 py-2.5 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {contentLanguages.map((lang) => {
                    const translatedCount = posts.filter((p) =>
                      p.title[lang.code]?.trim()
                    ).length;
                    const pct =
                      posts.length > 0 ? Math.round((translatedCount / posts.length) * 100) : 0;

                    const langRowActions: PageAction[] = [
                      {
                        id: 'set-default',
                        label: t('langSetDefault'),
                        icon: Star,
                        disabled: lang.isDefault,
                        onSelect: () => {
                          setDefaultContentLanguage(lang.code);
                          showToast(t('toastUpdatedDefaultLang'));
                        },
                      },
                      {
                        id: 'toggle-enabled',
                        label: lang.enabled ? t('langDisable') : t('langEnable'),
                        icon: Globe,
                        disabled: lang.isDefault,
                        onSelect: () => {
                          toggleContentLanguage(lang.code);
                          showToast(t('toastToggledLang'));
                        },
                      },
                    ];

                    return (
                      <tr
                        key={lang.code}
                        className="h-12 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.025]"
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <span>{lang.nativeName}</span>
                          <span className="ml-2 text-xs font-normal text-slate-400">
                            {lang.name}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                          {lang.code}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {translatedCount}/{posts.length} ({pct}%)
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <StatusBadge
                            label={lang.isDefault ? t('langRoleDefault') : t('langRoleSecondary')}
                            tone={lang.isDefault ? 'accent' : 'neutral'}
                          />
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <StatusBadge
                            label={lang.enabled ? t('langStateActive') : t('langStateDisabled')}
                            tone={lang.enabled ? 'success' : 'neutral'}
                            dot
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <RowActions
                            actions={langRowActions}
                            label={t('rowActionsLabel')}
                            sheetTitle={lang.nativeName}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </BentoCard>
        </BentoGrid>
      </Page>

      <ResponsiveSlideover
        open={addLangSlideoverOpen}
        onClose={() => setAddLangSlideoverOpen(false)}
        title={t('langQuickAddTitle')}
        description={t('langQuickAddSubtitle')}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="md" onClick={() => setAddLangSlideoverOpen(false)}>
              {t('cancel')}
            </Button>
            <Button
              size="md"
              disabled={!newLangCode.trim()}
              onClick={() => void handleAddCustomLanguage()}
            >
              {t('langAddBtn')}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-2">
            {PRESET_EXTRA_LANGUAGES.map((preset) => {
              const exists = contentLanguages.some((l) => l.code === preset.code);
              return (
                <button
                  key={preset.code}
                  type="button"
                  disabled={exists}
                  onClick={() => void handleAddCustomLanguage(preset)}
                  className="flex h-10 items-center justify-between rounded-md border border-slate-200/90 px-3 text-left text-xs transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-white/10 dark:hover:bg-white/[0.04]"
                >
                  <div>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {preset.nativeName}
                    </span>
                    <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                      {preset.name}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                    {exists ? '✓' : `+ ${preset.code}`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('langCustomCode')}
              </span>
              <AppInput
                type="text"
                value={newLangCode}
                onChange={(e) => setNewLangCode(e.target.value)}
                placeholder="th, id, es..."
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('langCustomName')}
              </span>
              <AppInput
                type="text"
                value={newLangName}
                onChange={(e) => setNewLangName(e.target.value)}
                placeholder="Tiếng Thái / Español..."
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
        </div>
      </ResponsiveSlideover>
    </>
  );
}
