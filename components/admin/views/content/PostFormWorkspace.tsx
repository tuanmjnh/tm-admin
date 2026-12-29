'use client';

import React, { useMemo, useState } from 'react';
import {
  Box,
  Check,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  Link2,
  Loader2,
  Music,
  Plus,
  Quote,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { extractUrlHostname, sanitizeSafeHttpUrl } from '@/lib/mediaEmbed';
import { CHROME_AI_ERROR_KEY_MAP, translateCmsContentHybrid } from '@/lib/hybridAi';
import type { LocalizedText } from '@/lib/i18n/messages';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { EditLocaleDropdown } from '@/components/tm-ui/EditLocaleDropdown';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { MediaGalleryField } from '@/components/tm-ui/MediaGalleryField';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { Model3DFieldSection } from '@/components/tm-ui/Model3DFieldSection';
import { PostMediaEmbedPlayer } from '@/components/tm-ui/PostMediaEmbedPlayer';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import { slugifyText, type CategoryItem, type ProductModel3DItem } from '../../types';
import type { ContentPost, PostFormatType } from '../PostsView';
import { getPostFormatIcon } from './PostDetailPreview';

export interface PostFormSubmitPayload {
  title: LocalizedText;
  slug: LocalizedText;
  excerpt: LocalizedText;
  body: LocalizedText;
  category: string;
  format: PostFormatType;
  status: ContentPost['status'];
  editorPreference: EditorEngine;
  thumbnail: string;
  gallery: string[];
  media: Array<{ type: 'video' | 'audio' | 'iframe'; url: string; title?: string }>;
  model3d?: ProductModel3DItem | null;
  quote: { text: LocalizedText; author: string } | null;
  linkUrl: string;
  tags: string[];
  seoTitle: LocalizedText;
  seoDescription: LocalizedText;
  seoKeywords: string[];
  author: string;
}

interface PostFormWorkspaceProps {
  initialPost: ContentPost | null;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  defaultAuthor: string;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (payload: PostFormSubmitPayload) => Promise<void>;
  showToast: (msg: string) => void;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100';

const SELECT_CLASS =
  'h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100';

export function PostFormWorkspace({
  initialPost,
  categories,
  defaultEditor,
  allowEditorSwitch,
  defaultAuthor,
  saving = false,
  onCancel,
  onSubmit,
  showToast,
}: PostFormWorkspaceProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();

  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [title, setTitle] = useState<LocalizedText>(() =>
    initialPost ? { ...initialPost.title } : { [defaultContentLocale]: '' }
  );
  const [slug, setSlug] = useState<LocalizedText>(() =>
    initialPost ? { ...initialPost.slug } : { [defaultContentLocale]: '' }
  );
  const [excerpt, setExcerpt] = useState<LocalizedText>(() =>
    initialPost?.excerpt ? { ...initialPost.excerpt } : {}
  );
  const [body, setBody] = useState<LocalizedText>(() =>
    initialPost ? { ...initialPost.body } : { [defaultContentLocale]: '' }
  );
  const [category, setCategory] = useState<string>(initialPost?.category ?? 'Tin tức');
  const [format, setFormat] = useState<PostFormatType>(initialPost?.format ?? 'standard');
  const [status, setStatus] = useState<ContentPost['status']>(initialPost?.status ?? 'draft');
  const [editorEngine, setEditorEngine] = useState<EditorEngine>(
    initialPost?.editorPreference ?? defaultEditor
  );
  const [author, setAuthor] = useState<string>(initialPost?.author ?? defaultAuthor);

  // Media & format fields
  const [thumbnail, setThumbnail] = useState<string>(initialPost?.thumbnail ?? '');
  const [gallery, setGallery] = useState<string[]>(() =>
    Array.isArray(initialPost?.gallery) ? [...initialPost.gallery] : []
  );
  const [media, setMedia] = useState<
    Array<{ type: 'video' | 'audio' | 'iframe'; url: string; title?: string }>
  >(() => (Array.isArray(initialPost?.media) ? initialPost.media.map((m) => ({ ...m })) : []));
  const [quoteText, setQuoteText] = useState<LocalizedText>(() =>
    initialPost?.quote?.text ? { ...initialPost.quote.text } : {}
  );
  const [quoteAuthor, setQuoteAuthor] = useState<string>(initialPost?.quote?.author ?? '');
  const [linkUrl, setLinkUrl] = useState<string>(initialPost?.linkUrl ?? '');
  const [model3d, setModel3d] = useState<ProductModel3DItem | null>(
    () => initialPost?.model3d ?? null
  );

  // Tags & SEO
  const [tags, setTags] = useState<string[]>(() =>
    Array.isArray(initialPost?.tags) ? [...initialPost.tags] : []
  );
  const [tagDraft, setTagDraft] = useState('');
  const [seoTitle, setSeoTitle] = useState<LocalizedText>(() =>
    initialPost?.seoTitle ? { ...initialPost.seoTitle } : {}
  );
  const [seoDescription, setSeoDescription] = useState<LocalizedText>(() =>
    initialPost?.seoDescription ? { ...initialPost.seoDescription } : {}
  );
  const [seoKeywords, setSeoKeywords] = useState<string[]>(() =>
    Array.isArray(initialPost?.seoKeywords) ? [...initialPost.seoKeywords] : []
  );
  const [keywordDraft, setKeywordDraft] = useState('');

  const [isTranslating, setIsTranslating] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [dirty, setDirty] = useState(false);

  const postCategories = useMemo(() => {
    const names = new Set<string>(['Tin tức', 'Khuyến mãi', 'Hướng dẫn', 'Xu hướng']);
    for (const c of categories) {
      if (c.type === 'post') {
        const lbl = c.name[locale] || c.name.vi || c.name.en || '';
        if (lbl.trim()) names.add(lbl.trim());
      }
    }
    if (category.trim()) names.add(category.trim());
    return Array.from(names);
  }, [categories, locale, category]);

  const markDirty = () => {
    if (!dirty) setDirty(true);
  };

  const addTagChip = (raw: string) => {
    const pieces = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setTags((prev) => Array.from(new Set([...prev, ...pieces])).slice(0, 30));
    setTagDraft('');
    markDirty();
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
    const sourceExcerpt = (excerpt[sourceLocale] ?? '').trim();
    const sourceBody = (body[sourceLocale] ?? '').trim();
    const sourceSeoTitle = (seoTitle[sourceLocale] ?? '').trim();
    const sourceSeoDesc = (seoDescription[sourceLocale] ?? '').trim();

    if (!sourceTitle && !sourceExcerpt && !sourceBody) {
      showToast(t('aiTranslateEmptySource'));
      return;
    }

    setIsTranslating(true);
    try {
      const res = await translateCmsContentHybrid({
        sourceLocale,
        targetLocale,
        title: sourceTitle,
        excerpt: sourceExcerpt,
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
      if (res.data.excerpt) {
        setExcerpt((prev) => ({ ...prev, [targetLocale]: res.data!.excerpt! }));
      }
      if (res.data.bodyHtml) {
        setBody((prev) => ({ ...prev, [targetLocale]: res.data!.bodyHtml! }));
      }
      if (res.data.seoTitle) {
        setSeoTitle((prev) => ({ ...prev, [targetLocale]: res.data!.seoTitle! }));
      }
      if (res.data.seoDescription) {
        setSeoDescription((prev) => ({ ...prev, [targetLocale]: res.data!.seoDescription! }));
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
      showToast(t('postFormTitleRequired'));
      return;
    }
    const normalizedSlug: LocalizedText = { ...slug };
    for (const lang of enabledLanguages) {
      const ttl = title[lang.code]?.trim();
      if (ttl && !normalizedSlug[lang.code]?.trim()) {
        normalizedSlug[lang.code] = slugifyText(ttl);
      }
    }
    const hasQuoteContent =
      Object.values(quoteText).some((v) => v?.trim()) || Boolean(quoteAuthor.trim());

    await onSubmit({
      title,
      slug: normalizedSlug,
      excerpt,
      body,
      category: category.trim() || 'Tin tức',
      format,
      status,
      editorPreference: editorEngine,
      thumbnail: thumbnail.trim(),
      gallery: gallery.filter(Boolean),
      media: media.filter((m) => m.url.trim()),
      model3d: model3d?.url?.trim() ? model3d : null,
      quote: format === 'quote' || hasQuoteContent ? { text: quoteText, author: quoteAuthor.trim() } : null,
      linkUrl: linkUrl.trim(),
      tags,
      seoTitle,
      seoDescription,
      seoKeywords,
      author: author.trim() || defaultAuthor,
    });
  };

  const serpTitle =
    (seoTitle[editLocale] ?? '').trim() ||
    (title[editLocale] ?? '').trim() ||
    t('postSerpDefaultTitle');
  const serpSlug = (slug[editLocale] ?? '').trim() || slugifyText(title[editLocale] ?? '') || 'bai-viet';
  const serpDesc =
    (seoDescription[editLocale] ?? '').trim() ||
    (excerpt[editLocale] ?? '').trim() ||
    t('postSerpDefaultDesc');

  const formatOptions: Array<{ value: PostFormatType; label: string }> = [
    { value: 'standard', label: t('postFormatStandard') },
    { value: 'gallery', label: t('postFormatGallery') },
    { value: 'video', label: t('postFormatVideo') },
    { value: 'audio', label: t('postFormatAudio') },
    { value: 'quote', label: t('postFormatQuote') },
    { value: 'link', label: t('postFormatLink') },
    { value: 'dynamic', label: t('postFormatDynamic') },
    { value: '3d', label: t('postFormat3d') },
  ];

  return (
    <FormWorkspace
      title={initialPost ? t('postEditTitle') : t('postCreateTitle')}
      subtitle={
        initialPost
          ? `${t('colUpdated')}: ${initialPost.updatedAt} · ${initialPost.author}`
          : t('postFormWorkspaceSubtitle')
      }
      onBack={onCancel}
      onSave={handleSave}
      saving={saving}
      saveDisabled={!hasAnyTitle}
      dirty={dirty}
      headerExtra={
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isTranslating}
            onClick={() => void handleTranslate()}
            aria-label={editLocale === 'en' ? t('aiTranslateToViBtn') : t('aiTranslateToEnBtn')}
            title={editLocale === 'en' ? t('aiTranslateToViBtn') : t('aiTranslateToEnBtn')}
            className="h-7 w-7 shrink-0 rounded-md p-0 font-normal sm:w-auto sm:gap-1.5 sm:px-2.5"
          >
            {isTranslating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            )}
            <span className="hidden sm:inline">
              {editLocale === 'en' ? t('aiTranslateToViBtn') : t('aiTranslateToEnBtn')}
            </span>
          </Button>
          <EditLocaleDropdown
            value={editLocale}
            languages={enabledLanguages}
            onChange={setEditLocale}
            filledMap={Object.fromEntries(
              enabledLanguages.map((l) => [l.code, Boolean(title[l.code]?.trim())])
            )}
          />
        </div>
      }
      sidebar={
        <>
          <FormSection title={t('postSectionPublish')} description={t('postSectionPublishDesc')}>
            <FormField label={t('colStatus')}>
              <AppSelect
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value as ContentPost['status']);
                  markDirty();
                }}
                className={SELECT_CLASS}
              >
                <option value="draft">{t('statusDraft')}</option>
                <option value="published">{t('statusPublished')}</option>
                <option value="scheduled">{t('statusScheduled')}</option>
              </AppSelect>
            </FormField>

            <FormField label={t('colCategory')}>
              <AppSelect
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  markDirty();
                }}
                className={SELECT_CLASS}
              >
                {postCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </AppSelect>
            </FormField>

            <FormField label={t('postFieldFormat')}>
              <AppSelect
                value={format}
                onChange={(e) => {
                  setFormat(e.target.value as PostFormatType);
                  markDirty();
                }}
                className={SELECT_CLASS}
              >
                {formatOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </AppSelect>
            </FormField>

            <FormField label={t('postFieldAuthor')}>
              <AppInput
                type="text"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                  markDirty();
                }}
                className={INPUT_CLASS}
              />
            </FormField>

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

          <FormSection title={t('postSectionMedia')} description={t('postSectionMediaDesc')}>
            <MediaGalleryField
              thumbnail={thumbnail}
              onThumbnailChange={(url) => {
                setThumbnail(url);
                markDirty();
              }}
              gallery={gallery}
              onGalleryChange={(urls) => {
                setGallery(urls);
                markDirty();
              }}
              showGallery={format !== 'gallery' && format !== 'dynamic'}
              defaultFolder="posts"
              maxGalleryItems={30}
            />
          </FormSection>

          <FormSection title={t('postSectionTags')} description={t('postSectionTagsDesc')}>
            <div className="flex items-center gap-1.5">
              <AppInput
                type="text"
                showCount={false}
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTagChip(tagDraft);
                  }
                }}
                placeholder={t('postTagsInputPlaceholder')}
                className="h-8 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addTagChip(tagDraft)}
                className="h-8 shrink-0 rounded-md px-2.5 font-normal"
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-0.5 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <Tag className="h-3 w-3 text-slate-400" />
                    <span>{tg}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTags((prev) => prev.filter((x) => x !== tg));
                        markDirty();
                      }}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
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
      {/* Visual Format Structure Picker */}
      <FormSection
        title={t('postFieldFormat')}
        description={t('postFormatPickerDesc')}
      >
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {formatOptions.map((opt) => {
            const Icon = getPostFormatIcon(opt.value);
            const active = format === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setFormat(opt.value);
                  markDirty();
                }}
                className={cn(
                  'flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors',
                  active
                    ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/50 dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-600 hover:border-[var(--tm-hairline-strong)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                )}
              >
                <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-indigo-500' : 'text-slate-400')} />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </FormSection>

      {/* Core Content */}
      <FormSection
        title={t('postSectionCore')}
        description={`${t('contentEditingLocaleLabel')}: ${editLocale.toUpperCase()}`}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={`${t('fieldTitle')} (${editLocale.toUpperCase()})`} required className="sm:col-span-2">
            <AppInput
              type="text"
              value={title[editLocale] ?? ''}
              onChange={(e) => {
                const val = e.target.value;
                setTitle((prev) => ({ ...prev, [editLocale]: val }));
                if (!initialPost && !slug[editLocale]) {
                  setSlug((prev) => ({ ...prev, [editLocale]: slugifyText(val) }));
                }
                markDirty();
              }}
              placeholder={t('postTitlePlaceholder')}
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
                /posts/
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

          <FormField label={`${t('postFieldExcerpt')} (${editLocale.toUpperCase()})`} className="sm:col-span-2">
            <AppTextarea
              rows={2}
              value={excerpt[editLocale] ?? ''}
              onChange={(e) => {
                setExcerpt((prev) => ({ ...prev, [editLocale]: e.target.value }));
                markDirty();
              }}
              placeholder={t('postExcerptPlaceholder')}
              className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
            />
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

      {/* Dedicated Gallery Section for gallery & dynamic formats */}
      {(format === 'gallery' || format === 'dynamic') && (
        <FormSection
          title={t('postDetailGallerySection')}
          description={t('postFormGalleryDesc')}
        >
          <MediaGalleryField
            thumbnail={thumbnail}
            onThumbnailChange={(url) => {
              setThumbnail(url);
              markDirty();
            }}
            gallery={gallery}
            onGalleryChange={(urls) => {
              setGallery(urls);
              markDirty();
            }}
            showGallery
            defaultFolder="posts"
            maxGalleryItems={30}
          />
        </FormSection>
      )}

      {/* Format-specific Extras (Video / Audio / Quote / Link / Dynamic) */}
      {(format === 'video' ||
        format === 'audio' ||
        format === 'quote' ||
        format === 'link' ||
        format === 'dynamic' ||
        media.length > 0 ||
        Boolean(linkUrl.trim())) && (
        <FormSection
          title={
            format === 'video'
              ? t('postDetailVideoSection')
              : format === 'audio'
                ? t('postDetailAudioSection')
                : format === 'quote'
                  ? t('postDetailQuoteSection')
                  : format === 'link'
                    ? t('postDetailLinkSection')
                    : t('postSectionFormatExtras')
          }
          description={
            format === 'video'
              ? t('postFormVideoHint')
              : format === 'audio'
                ? t('postFormAudioHint')
                : t('postSectionFormatExtrasDesc')
          }
        >
          {(format === 'video' || format === 'audio' || format === 'dynamic' || media.length > 0) && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {format === 'audio' ? (
                    <Music className="h-3.5 w-3.5 text-indigo-500" />
                  ) : (
                    <Film className="h-3.5 w-3.5 text-indigo-500" />
                  )}
                  <span>{t('postMediaEmbedsTitle')}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMediaPickerOpen(true)}
                    className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
                  >
                    <FolderOpen className="h-3 w-3" />
                    <span>{t('postPickMediaLibraryBtn')}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMedia((prev) => [
                        ...prev,
                        { type: format === 'audio' ? 'audio' : 'video', url: '', title: '' },
                      ]);
                      markDirty();
                    }}
                    className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{t('postAddMediaEmbedBtn')}</span>
                  </Button>
                </div>
              </div>
              {media.length === 0 ? (
                <p className="rounded-md border border-dashed border-[var(--tm-hairline)] py-4 text-center text-xs text-slate-400">
                  {t('postMediaEmbedsEmpty')}
                </p>
              ) : (
                <div className="space-y-3">
                  {media.map((m, idx) => (
                    <div
                      key={idx}
                      className="space-y-2.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-3">
                          <AppSelect
                            value={m.type}
                            onChange={(e) => {
                              const nextType = e.target.value as 'video' | 'audio' | 'iframe';
                              setMedia((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, type: nextType } : row))
                              );
                              markDirty();
                            }}
                            className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2 text-xs"
                          >
                            <option value="video">Video</option>
                            <option value="audio">Audio</option>
                            <option value="iframe">Iframe</option>
                          </AppSelect>
                        </div>
                        <div className="sm:col-span-5">
                          <AppInput
                            showCount={false}
                            value={m.url}
                            onChange={(e) => {
                              const val = e.target.value;
                              setMedia((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, url: val } : row))
                              );
                              markDirty();
                            }}
                            placeholder={
                              m.type === 'audio'
                                ? 'https://.../episode.mp3'
                                : 'https://youtube.com/watch?v=...'
                            }
                            className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 font-mono text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 sm:col-span-4">
                          <AppInput
                            showCount={false}
                            value={m.title ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setMedia((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, title: val } : row))
                              );
                              markDirty();
                            }}
                            placeholder={t('fieldTitle')}
                            className="h-8 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setMedia((prev) => prev.filter((_, i) => i !== idx));
                              markDirty();
                            }}
                            className="h-8 w-8 shrink-0 rounded-md p-0 text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      {/* Live inline Video / Audio / Iframe preview */}
                      {m.url.trim() && (
                        <PostMediaEmbedPlayer
                          type={m.type}
                          url={m.url}
                          title={m.title}
                          compact
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(format === 'quote' || format === 'dynamic') && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  label={`${t('postQuoteTextLabel')} (${editLocale.toUpperCase()})`}
                  className="sm:col-span-2"
                >
                  <div className="relative">
                    <Quote className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-slate-400" />
                    <AppTextarea
                      rows={2}
                      value={quoteText[editLocale] ?? ''}
                      onChange={(e) => {
                        setQuoteText((prev) => ({ ...prev, [editLocale]: e.target.value }));
                        markDirty();
                      }}
                      className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] py-2.5 pr-3 pl-9 text-sm"
                    />
                  </div>
                </FormField>
                <FormField label={t('postQuoteAuthorLabel')} className="sm:col-span-2">
                  <AppInput
                    value={quoteAuthor}
                    onChange={(e) => {
                      setQuoteAuthor(e.target.value);
                      markDirty();
                    }}
                    className={INPUT_CLASS}
                  />
                </FormField>
              </div>
              {((quoteText[editLocale] ?? '').trim() || quoteAuthor.trim()) && (
                <blockquote className="relative rounded-lg border border-indigo-500/20 bg-indigo-500/[0.04] px-4 py-3 dark:bg-indigo-500/[0.08]">
                  <p className="text-sm italic text-slate-800 dark:text-slate-100">
                    &ldquo;{(quoteText[editLocale] ?? '').trim()}&rdquo;
                  </p>
                  {quoteAuthor.trim() && (
                    <footer className="mt-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      — {quoteAuthor.trim()}
                    </footer>
                  )}
                </blockquote>
              )}
            </div>
          )}

          {(format === 'link' || format === 'dynamic' || Boolean(linkUrl.trim())) && (
            <div className="space-y-2.5">
              <FormField label={t('postExternalLinkLabel')}>
                <AppInput
                  type="url"
                  value={linkUrl}
                  onChange={(e) => {
                    setLinkUrl(e.target.value);
                    markDirty();
                  }}
                  startAdornment={<Link2 className="h-3.5 w-3.5" />}
                  placeholder="https://example.com/..."
                  className={cn(INPUT_CLASS, 'font-mono text-xs')}
                />
              </FormField>
              {(() => {
                const safeHref = sanitizeSafeHttpUrl(linkUrl);
                if (!safeHref) return null;
                const host = extractUrlHostname(safeHref);
                return (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-2.5 transition-colors hover:border-indigo-500/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Globe className="h-4 w-4 shrink-0 text-indigo-500" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-800 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-300">
                          {host || safeHref}
                        </p>
                        <p className="truncate font-mono text-[11px] text-slate-400">{safeHref}</p>
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-indigo-500" />
                  </a>
                );
              })()}
            </div>
          )}
        </FormSection>
      )}

      {/* Interactive 3D Model Section — highlighted for 3D & dynamic posts (or when already attached) */}
      {(format === '3d' || format === 'dynamic' || Boolean(model3d?.url)) && (
        <FormSection
          title={t('contentModel3dHeading')}
          icon={Box}
          description={t('contentModel3dHint')}
        >
          <Model3DFieldSection
            value={model3d}
            onChange={(next) => {
              setModel3d(next);
              markDirty();
            }}
            fallbackPosterUrl={thumbnail}
            defaultFolder="posts"
          />
        </FormSection>
      )}

      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        multiple
        defaultFolder="posts"
        resourceTypeFilter={format === 'audio' ? 'audio' : format === 'video' ? 'video' : 'all'}
        onSelect={(assets) => {
          const picked = assets
            .filter((a) => Boolean(a.url?.trim()))
            .map((a) => ({
              type: (a.resourceType === 'audio' ? 'audio' : 'video') as 'video' | 'audio' | 'iframe',
              url: a.url,
              title:
                (typeof a.alt === 'object' && a.alt
                  ? a.alt[editLocale] || a.alt.vi || a.alt.en
                  : '') ||
                a.name ||
                '',
            }));
          if (picked.length > 0) {
            setMedia((prev) => [...prev, ...picked].slice(0, 20));
            markDirty();
          }
          setMediaPickerOpen(false);
        }}
      />

      {/* SEO & Keywords */}
      <FormSection title={t('seoSectionTitle')} description={t('seoSectionDesc')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label={`${t('seoFieldTitle')} (${editLocale.toUpperCase()})`}
            className="sm:col-span-2"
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
            className="sm:col-span-2"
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
              placeholder={excerpt[editLocale] || t('seoDescPlaceholder')}
              className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
            />
          </FormField>

          {/* Interactive SEO Keyword Chips */}
          <FormField
            label={t('seoKeywordsLabel')}
            hint={t('seoKeywordsHint')}
            className="sm:col-span-2"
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
          <SeoPreviewUrl
            path={`posts/${serpSlug}`}
            adminDetailPath={initialPost ? `/posts/${initialPost.id}` : undefined}
          />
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
