'use client';

import React, { useState } from 'react';
import { Check, Globe, Loader2, Plus, Search, Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CHROME_AI_ERROR_KEY_MAP, translateCmsContentHybrid } from '@/lib/hybridAi';
import type { LocalizedText } from '@/lib/i18n/messages';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { Model3DFieldSection } from '@/components/tm-ui/Model3DFieldSection';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import { slugifyText, type ProductModel3DItem, type StaticPageItem } from '../../types';

export interface PageFormSubmitPayload {
  title: LocalizedText;
  slug: LocalizedText;
  body: LocalizedText;
  seoTitle: LocalizedText;
  seoDescription: LocalizedText;
  seoKeywords: string[];
  template: StaticPageItem['template'];
  status: StaticPageItem['status'];
  editorPreference: EditorEngine;
  model3d?: ProductModel3DItem | null;
  showInSitemap: boolean;
}

interface PageFormWorkspaceProps {
  initialPage: StaticPageItem | null;
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (payload: PageFormSubmitPayload) => Promise<void>;
  showToast: (msg: string) => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100';

const SELECT_CLASS =
  'h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100';

export function PageFormWorkspace({
  initialPage,
  defaultEditor,
  allowEditorSwitch,
  saving = false,
  onCancel,
  onSubmit,
  showToast,
}: PageFormWorkspaceProps) {
  const { t, enabledLanguages, defaultContentLocale } = useI18n();

  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [title, setTitle] = useState<LocalizedText>(() =>
    initialPage ? { ...initialPage.title } : { [defaultContentLocale]: '' }
  );
  const [slug, setSlug] = useState<LocalizedText>(() =>
    initialPage ? { ...initialPage.slug } : { [defaultContentLocale]: '' }
  );
  const [body, setBody] = useState<LocalizedText>(() =>
    initialPage ? { ...initialPage.body } : { [defaultContentLocale]: '' }
  );
  const [seoTitle, setSeoTitle] = useState<LocalizedText>(() =>
    initialPage ? { ...initialPage.seoTitle } : {}
  );
  const [seoDescription, setSeoDescription] = useState<LocalizedText>(() =>
    initialPage ? { ...initialPage.seoDescription } : {}
  );
  const [seoKeywords, setSeoKeywords] = useState<string[]>(() =>
    Array.isArray(initialPage?.seoKeywords) ? [...initialPage.seoKeywords] : []
  );
  const [keywordDraft, setKeywordDraft] = useState('');
  const [template, setTemplate] = useState<StaticPageItem['template']>(
    initialPage?.template ?? 'standard'
  );
  const [status, setStatus] = useState<StaticPageItem['status']>(initialPage?.status ?? 'draft');
  const [editorEngine, setEditorEngine] = useState<EditorEngine>(
    initialPage?.editorPreference ?? defaultEditor
  );
  const [showInSitemap, setShowInSitemap] = useState<boolean>(
    initialPage ? initialPage.showInSitemap : true
  );
  const [model3d, setModel3d] = useState<ProductModel3DItem | null>(
    () => initialPage?.model3d ?? null
  );

  const [isTranslating, setIsTranslating] = useState(false);
  const [dirty, setDirty] = useState(false);

  const markDirty = () => {
    if (!dirty) setDirty(true);
  };

  const addKeywordChip = (raw: string) => {
    const pieces = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setSeoKeywords((prev) => Array.from(new Set([...prev, ...pieces])).slice(0, 30));
    setKeywordDraft('');
    markDirty();
  };

  const handleTranslate = async () => {
    if (isTranslating) return;
    const sourceLocale: 'vi' | 'en' = editLocale === 'en' ? 'en' : 'vi';
    const targetLocale: 'vi' | 'en' = sourceLocale === 'vi' ? 'en' : 'vi';
    const sourceTitle = (title[sourceLocale] ?? '').trim();
    const sourceBody = (body[sourceLocale] ?? '').trim();
    const sourceSeoTitle = (seoTitle[sourceLocale] ?? '').trim();
    const sourceSeoDesc = (seoDescription[sourceLocale] ?? '').trim();

    if (!sourceTitle && !sourceBody && !sourceSeoTitle && !sourceSeoDesc) {
      showToast(t('aiTranslateEmptySource'));
      return;
    }

    setIsTranslating(true);
    try {
      const res = await translateCmsContentHybrid({
        sourceLocale,
        targetLocale,
        title: sourceTitle,
        seoTitle: sourceSeoTitle,
        seoDescription: sourceSeoDesc,
        bodyHtml: sourceBody,
      });
      if (!res.ok || !res.data) {
        const errMsg =
          res.error ||
          (res.chromeErrorCode ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode]) : '') ||
          t('aiTranslateFailed');
        showToast(errMsg);
        return;
      }
      if (res.data.title) {
        setTitle((prev) => ({ ...prev, [targetLocale]: res.data!.title! }));
        setSlug((prev) =>
          prev[targetLocale]?.trim()
            ? prev
            : { ...prev, [targetLocale]: slugifyText(res.data!.title!) }
        );
      }
      if (res.data.seoTitle) {
        setSeoTitle((prev) => ({ ...prev, [targetLocale]: res.data!.seoTitle! }));
      }
      if (res.data.seoDescription) {
        setSeoDescription((prev) => ({ ...prev, [targetLocale]: res.data!.seoDescription! }));
      }
      if (res.data.bodyHtml) {
        setBody((prev) => ({ ...prev, [targetLocale]: res.data!.bodyHtml! }));
      }
      setEditLocale(targetLocale);
      markDirty();
      showToast(
        res.source === 'chrome-local'
          ? t('aiTranslateDoneChrome').replace('{lang}', targetLocale.toUpperCase())
          : t('aiTranslateDoneServer').replace('{lang}', targetLocale.toUpperCase())
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const hasAnyTitle = Object.values(title).some((v) => v?.trim());

  const handleSave = async () => {
    if (!hasAnyTitle) {
      showToast(t('pageFormTitleRequired'));
      return;
    }
    const normalizedSlug: LocalizedText = { ...slug };
    for (const lang of enabledLanguages) {
      const ttl = title[lang.code]?.trim();
      if (ttl && !normalizedSlug[lang.code]?.trim()) {
        normalizedSlug[lang.code] = slugifyText(ttl);
      }
    }
    await onSubmit({
      title,
      slug: normalizedSlug,
      body,
      seoTitle,
      seoDescription,
      seoKeywords,
      template,
      status,
      editorPreference: editorEngine,
      model3d: model3d?.url?.trim() ? model3d : null,
      showInSitemap,
    });
  };

  const serpTitle =
    (seoTitle[editLocale] ?? '').trim() ||
    (title[editLocale] ?? '').trim() ||
    t('pageSerpDefaultTitle');
  const serpSlug =
    (slug[editLocale] ?? '').trim() || slugifyText(title[editLocale] ?? '') || 'trang-tinh';
  const serpDesc =
    (seoDescription[editLocale] ?? '').trim() || t('pageSerpDefaultDesc');

  return (
    <FormWorkspace
      title={initialPage ? t('pageEditTitle') : t('pageCreateTitle')}
      subtitle={
        initialPage
          ? `${t('colUpdated')}: ${initialPage.updatedAt} · ${initialPage.author}`
          : t('pageFormWorkspaceSubtitle')
      }
      onBack={onCancel}
      onSave={handleSave}
      saving={saving}
      saveDisabled={!hasAnyTitle}
      dirty={dirty}
      headerExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
            {enabledLanguages.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setEditLocale(lang.code)}
                className={cn(
                  'h-7 rounded-[5px] px-2 font-mono text-[11px] uppercase transition-colors',
                  editLocale === lang.code
                    ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                {lang.code}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isTranslating}
            onClick={() => void handleTranslate()}
            className="h-8 gap-1.5 rounded-md font-normal"
          >
            {isTranslating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            )}
            <span>
              {editLocale === 'en' ? t('aiTranslateToViBtn') : t('aiTranslateToEnBtn')}
            </span>
          </Button>
        </div>
      }
      sidebar={
        <>
          <FormSection title={t('pageSectionPublish')} description={t('pageSectionPublishDesc')}>
            <FormField label={t('colStatus')}>
              <AppSelect
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as StaticPageItem['status']);
                  markDirty();
                }}
                className={SELECT_CLASS}
              >
                <option value="draft">{t('statusDraft')}</option>
                <option value="published">{t('statusPublished')}</option>
              </AppSelect>
            </FormField>

            <FormField label={t('pageFieldTemplate')}>
              <AppSelect
                value={template}
                onChange={(e) => {
                  setTemplate(e.target.value as StaticPageItem['template']);
                  markDirty();
                }}
                className={SELECT_CLASS}
              >
                <option value="standard">{t('pageTemplateStandard')}</option>
                <option value="landing">{t('pageTemplateLanding')}</option>
                <option value="policy">{t('pageTemplatePolicy')}</option>
                <option value="contact">{t('pageTemplateContact')}</option>
              </AppSelect>
            </FormField>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2.5 text-xs">
              <span className="text-slate-700 dark:text-slate-200">{t('pageFieldSitemap')}</span>
              <input
                type="checkbox"
                checked={showInSitemap}
                onChange={(e) => {
                  setShowInSitemap(e.target.checked);
                  markDirty();
                }}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
            </label>

            {allowEditorSwitch && (
              <FormField label={t('configDefaultEditor')}>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['tiptap', 'tinymce'] as const).map((eng) => (
                    <Button
                      key={eng}
                      type="button"
                      size="sm"
                      variant={editorEngine === eng ? 'default' : 'outline'}
                      onClick={() => {
                        setEditorEngine(eng);
                        markDirty();
                      }}
                      className="h-8 rounded-md font-normal"
                    >
                      {eng === 'tiptap' ? 'TipTap' : 'TinyMCE'}
                    </Button>
                  ))}
                </div>
              </FormField>
            )}
          </FormSection>

          <FormSection title={t('contentTranslationsTitle')}>
            <div className="divide-y divide-[var(--tm-hairline)] text-xs">
              {enabledLanguages.map((lang) => {
                const hasTitle = Boolean(title[lang.code]?.trim());
                const hasBody = Boolean(body[lang.code]?.trim());
                const complete = hasTitle && hasBody;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setEditLocale(lang.code)}
                    className="flex w-full items-center justify-between py-2 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {lang.nativeName}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-slate-400">
                        {lang.code}
                      </span>
                    </span>
                    <StatusBadge
                      label={complete ? t('contentTransComplete') : hasTitle ? t('contentTransPartial') : t('contentTransEmpty')}
                      tone={complete ? 'success' : hasTitle ? 'warning' : 'neutral'}
                      dot
                    />
                  </button>
                );
              })}
            </div>
          </FormSection>
        </>
      }
    >
      {/* Core Content */}
      <FormSection
        title={t('pageSectionCore')}
        description={`${t('contentEditingLocaleLabel')}: ${editLocale.toUpperCase()}`}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label={`${t('fieldTitle')} (${editLocale.toUpperCase()})`}
            required
            className="sm:col-span-2"
          >
            <AppInput
              type="text"
              value={title[editLocale] ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                setTitle((prev) => ({ ...prev, [editLocale]: val }));
                if (!initialPage && !slug[editLocale]) {
                  setSlug((prev) => ({ ...prev, [editLocale]: slugifyText(val) }));
                }
                markDirty();
              }}
              placeholder={t('pageTitlePlaceholder')}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            label={`Slug (${editLocale.toUpperCase()})`}
            className="sm:col-span-2"
            labelRight={
              <button
                type="button"
                onClick={() => {
                  const gen = slugifyText(title[editLocale] ?? '');
                  if (gen) {
                    setSlug((prev) => ({ ...prev, [editLocale]: gen }));
                    markDirty();
                  }
                }}
                className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {t('autoGenerateSlug')}
              </button>
            }
          >
            <div className="flex items-center rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] focus-within:border-indigo-500">
              <span className="select-none border-r border-[var(--tm-hairline)] px-2.5 font-mono text-xs text-slate-400">
                /
              </span>
              <AppInput
                type="text"
                showCount={false}
                value={slug[editLocale] ?? ''}
                onChange={(e) => {
                  setSlug((prev) => ({ ...prev, [editLocale]: slugifyText(e.target.value) }));
                  markDirty();
                }}
                className="h-9 flex-1 border-0 bg-transparent px-2.5 font-mono text-xs text-slate-900 focus:outline-none dark:text-slate-100"
              />
            </div>
          </FormField>
        </div>

        <FormField label={`${t('fieldBody')} (${editLocale.toUpperCase()})`}>
          <RichTextEditor
            value={body[editLocale] ?? ''}
            onChange={(html) => {
              setBody((prev) => ({ ...prev, [editLocale]: html }));
              markDirty();
            }}
            engine={editorEngine}
            onEngineChange={allowEditorSwitch ? (eng) => { setEditorEngine(eng); markDirty(); } : undefined}
            allowEngineSwitch={allowEditorSwitch}
            minHeightClass="min-h-[360px]"
          />
        </FormField>
      </FormSection>

      {/* Interactive 3D Model Section */}
      <FormSection
        title={t('contentModel3dHeading')}
        description={t('contentModel3dHint')}
      >
        <Model3DFieldSection
          value={model3d}
          onChange={(next) => {
            setModel3d(next);
            markDirty();
          }}
          defaultFolder="posts"
        />
      </FormSection>

      {/* SEO & Keywords */}
      <FormSection title={t('seoSectionTitle')} description={t('seoSectionDesc')}>
        <div className="grid grid-cols-1 gap-4">
          <FormField
            label={`${t('seoFieldTitle')} (${editLocale.toUpperCase()})`}
            labelRight={
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {(seoTitle[editLocale] ?? '').length}/65
              </span>
            }
          >
            <AppInput
              type="text"
              maxLength={160}
              showCount={false}
              value={seoTitle[editLocale] ?? ''}
              onChange={(e) => {
                setSeoTitle((prev) => ({ ...prev, [editLocale]: e.target.value }));
                markDirty();
              }}
              placeholder={title[editLocale] || t('seoTitlePlaceholder')}
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField
            label={`${t('seoFieldDescription')} (${editLocale.toUpperCase()})`}
            labelRight={
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {(seoDescription[editLocale] ?? '').length}/160
              </span>
            }
          >
            <AppTextarea
              rows={2}
              maxLength={320}
              value={seoDescription[editLocale] ?? ''}
              onChange={(e) => {
                setSeoDescription((prev) => ({ ...prev, [editLocale]: e.target.value }));
                markDirty();
              }}
              placeholder={t('seoDescPlaceholder')}
              className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
            />
          </FormField>

          <FormField
            label={t('seoKeywordsLabel')}
            hint={t('seoKeywordsHint')}
            labelRight={
              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                {seoKeywords.length}/30
              </span>
            }
          >
            <div className="flex items-center gap-1.5">
              <AppInput
                type="text"
                showCount={false}
                value={keywordDraft}
                onChange={(e) => setKeywordDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addKeywordChip(keywordDraft);
                  }
                }}
                placeholder={t('seoKeywordsPlaceholder')}
                className="h-9 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addKeywordChip(keywordDraft)}
                className="h-9 shrink-0 gap-1 rounded-md px-3 font-normal"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('seoKeywordAddBtn')}</span>
              </Button>
            </div>
            {seoKeywords.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {seoKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-700 dark:text-indigo-200"
                  >
                    <Check className="h-3 w-3 opacity-70" />
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSeoKeywords((prev) => prev.filter((x) => x !== kw));
                        markDirty();
                      }}
                      className="text-indigo-400 hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </FormField>
        </div>

        {/* Live Google SERP Preview */}
        <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Search className="h-3 w-3" />
            <span>{t('seoSerpPreviewTitle')}</span>
          </div>
          <p className="truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
            https://storefront.vn/{serpSlug}
          </p>
          <p className="mt-0.5 line-clamp-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
            {serpTitle}
          </p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {serpDesc}
          </p>
        </div>
      </FormSection>
    </FormWorkspace>
  );
}
