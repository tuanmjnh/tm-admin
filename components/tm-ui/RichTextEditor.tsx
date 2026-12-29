'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCheck,
  Code,
  Code2,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Images,
  Italic,
  Languages,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  PenLine,
  Plus,
  Quote,
  Redo2,
  RemoveFormatting,
  RotateCcw,
  Smile,
  Sparkles,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import {
  CHROME_AI_ERROR_KEY_MAP,
  generateRichTextWithAI,
  transformRichTextHybrid,
  type EditorAiAction,
  type EditorGenerateMode,
  type EditorGenerateTone,
} from '@/lib/hybridAi';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import { DropdownMenu } from './DropdownMenu';
import { useI18n } from './I18nProvider';
import type { EditorEngine, PageAction } from './types';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  engine?: EditorEngine;
  onEngineChange?: (engine: EditorEngine) => void;
  defaultEngine?: EditorEngine;
  allowEngineSwitch?: boolean;
  storageKey?: string;
  placeholder?: string;
  minHeightClass?: string;
  contentLocale?: string;
  enableAi?: boolean;
  onAiNotice?: (msg: string) => void;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeEditorHtml(raw: string): string {
  return sanitizeRichHtml(raw);
}

function ToolbarBtn({
  onClick,
  title,
  active = false,
  children,
}: {
  onClick: () => void;
  title: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 min-w-[32px] items-center justify-center rounded-md px-1.5 text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
        active && 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
      )}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  value,
  onChange,
  engine: controlledEngine,
  onEngineChange,
  defaultEngine = 'tiptap',
  allowEngineSwitch = true,
  storageKey = 'tm-admin-editor-engine',
  placeholder,
  minHeightClass = 'min-h-[240px]',
  contentLocale,
  enableAi = true,
  onAiNotice,
}: RichTextEditorProps) {
  const { locale, t } = useI18n();
  const [internalEngine, setInternalEngine] = useState<EditorEngine>(defaultEngine);
  const [sourceMode, setSourceMode] = useState(false);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [activePopover, setActivePopover] = useState<
    null | 'link' | 'image' | 'video' | 'gallery' | 'emoji' | 'ai_generate'
  >(null);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [imageUrl, setImageUrl] = useState('https://');
  const [imageAlt, setImageAlt] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [galleryUrls, setGalleryUrls] = useState('');
  const [aiGenMode, setAiGenMode] = useState<EditorGenerateMode>('article');
  const [aiGenTone, setAiGenTone] = useState<EditorGenerateTone>('professional');
  const [aiGenInsertMode, setAiGenInsertMode] = useState<'replace' | 'append'>('append');
  const [aiGenPrompt, setAiGenPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<{
    tone: 'success' | 'error';
    text: string;
    undoHtml?: string;
  } | null>(null);
  const editableRef = useRef<HTMLDivElement | null>(null);
  const lastExternalValue = useRef<string>(value);

  const activeEngine = controlledEngine ?? internalEngine;
  const effectiveLang: 'vi' | 'en' = (contentLocale ?? locale) === 'en' ? 'en' : 'vi';

  useEffect(() => {
    if (sourceMode) return;
    const el = editableRef.current;
    if (!el) return;
    if (value !== lastExternalValue.current || el.innerHTML === '') {
      const safeHtml = sanitizeEditorHtml(value);
      if (el.innerHTML !== safeHtml) {
        el.innerHTML = safeHtml;
      }
      lastExternalValue.current = value;
    }
  }, [value, activeEngine, sourceMode]);

  const switchEngine = (next: EditorEngine) => {
    if (next === activeEngine) return;
    setSourceMode(false);
    setSlashMenuOpen(false);
    if (!controlledEngine) {
      setInternalEngine(next);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage errors
      }
    }
    onEngineChange?.(next);
  };

  const exec = (command: string, commandValue?: string) => {
    if (sourceMode) return;
    editableRef.current?.focus();
    document.execCommand(command, false, commandValue);
    if (editableRef.current) {
      const nextHtml = editableRef.current.innerHTML;
      lastExternalValue.current = nextHtml;
      onChange(nextHtml);
    }
  };

  const insertTable = () => {
    const html =
      '<table><thead><tr><th>Hạng mục</th><th>Giá trị</th><th>Ghi chú</th></tr></thead><tbody><tr><td>Mẫu thông số</td><td>100%</td><td>Đang áp dụng</td></tr></tbody></table><p></p>';
    exec('insertHTML', html);
    setSlashMenuOpen(false);
  };

  const insertCallout = () => {
    const html =
      '<blockquote>Lưu ý: Kiểm tra bản dịch cho tất cả ngôn ngữ đang bật trước khi xuất bản.</blockquote><p></p>';
    exec('insertHTML', html);
    setSlashMenuOpen(false);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (trimmed && /^https?:\/\//i.test(trimmed)) {
      exec('createLink', trimmed);
    }
    setActivePopover(null);
    setLinkUrl('https://');
  };

  const escapeHtmlAttr = (raw: string) =>
    raw.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const applyImage = () => {
    const trimmed = imageUrl.trim();
    if (trimmed && (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/'))) {
      const safeSrc = escapeHtmlAttr(trimmed);
      const safeAlt = escapeHtmlAttr(imageAlt.trim());
      exec(
        'insertHTML',
        `<figure><img src="${safeSrc}" alt="${safeAlt}" loading="lazy" decoding="async" /></figure><p></p>`
      );
    }
    setActivePopover(null);
    setImageUrl('https://');
    setImageAlt('');
  };

  const extractYoutubeEmbed = (raw: string): string | null => {
    const trimmed = raw.trim();
    const match = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (!match) return null;
    return `https://www.youtube.com/embed/${match[1]}`;
  };

  const applyYoutubeVideo = () => {
    const embed = extractYoutubeEmbed(videoUrl);
    if (embed) {
      exec(
        'insertHTML',
        `<figure><iframe src="${embed}" title="YouTube video" allowfullscreen></iframe></figure><p></p>`
      );
    }
    setActivePopover(null);
    setVideoUrl('');
  };

  const applyGallery = () => {
    const urls = galleryUrls
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u) || u.startsWith('/'));
    if (urls.length > 0) {
      const imgs = urls
        .map(
          (u) =>
            `<img src="${escapeHtmlAttr(u)}" alt="Gallery image" loading="lazy" decoding="async" />`
        )
        .join('');
      exec('insertHTML', `<figure data-gallery="true">${imgs}</figure><p></p>`);
    }
    setActivePopover(null);
    setGalleryUrls('');
  };

  const insertHorizontalRule = () => {
    exec('insertHTML', '<hr /><p></p>');
    setSlashMenuOpen(false);
  };

  const insertEmoji = (emoji: string) => {
    exec('insertText', emoji);
    setActivePopover(null);
  };

  const togglePopover = (
    name: 'link' | 'image' | 'video' | 'gallery' | 'emoji' | 'ai_generate'
  ) => {
    setActivePopover((prev) => (prev === name ? null : name));
  };

  const runAiGenerate = async () => {
    if (aiBusy) return;
    const promptText = aiGenPrompt.trim();
    if (promptText.length < 2) {
      const msg = t('editorAiGenPromptRequired');
      setAiStatus({ tone: 'error', text: msg });
      onAiNotice?.(msg);
      return;
    }

    const previousHtml = value;
    setAiBusy(true);
    setAiStatus(null);
    try {
      const res = await generateRichTextWithAI({
        mode: aiGenMode,
        prompt: promptText,
        tone: aiGenTone,
        language: effectiveLang,
      });
      if (!res.ok || !res.html) {
        const msg = res.error || t('editorAiFailed');
        setAiStatus({ tone: 'error', text: msg });
        onAiNotice?.(msg);
        return;
      }

      const generated = sanitizeEditorHtml(res.html);
      const nextHtml =
        aiGenInsertMode === 'append' && stripTags(previousHtml)
          ? sanitizeEditorHtml(`${previousHtml}\n${generated}`)
          : generated;

      lastExternalValue.current = nextHtml;
      if (editableRef.current && !sourceMode) {
        editableRef.current.innerHTML = nextHtml;
      }
      onChange(nextHtml);
      const label = res.providerLabel || 'AI';
      const msg = `${t('editorAiAppliedBy')} ${label}`;
      setAiStatus({ tone: 'success', text: msg, undoHtml: previousHtml });
      onAiNotice?.(msg);
      setAiGenPrompt('');
      setActivePopover(null);
    } finally {
      setAiBusy(false);
    }
  };

  const runAiAction = async (action: EditorAiAction) => {
    if (aiBusy) return;
    const plain = stripTags(value);
    if (!plain) {
      const msg = t('editorAiEmptyError');
      setAiStatus({ tone: 'error', text: msg });
      onAiNotice?.(msg);
      return;
    }

    const previousHtml = value;
    setAiBusy(true);
    setAiStatus(null);
    try {
      const res = await transformRichTextHybrid({
        action,
        html: value,
        language: effectiveLang,
      });
      if (!res.ok || !res.html) {
        const msg =
          res.error ||
          (res.chromeErrorCode ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode]) : '') ||
          t('editorAiFailed');
        setAiStatus({ tone: 'error', text: msg });
        onAiNotice?.(msg);
        return;
      }

      const safeHtml = sanitizeEditorHtml(res.html);
      lastExternalValue.current = safeHtml;
      if (editableRef.current && !sourceMode) {
        editableRef.current.innerHTML = safeHtml;
      }
      onChange(safeHtml);
      const label = res.providerLabel || 'AI';
      const msg = `${t('editorAiAppliedBy')} ${label}`;
      setAiStatus({ tone: 'success', text: msg, undoHtml: previousHtml });
      onAiNotice?.(msg);
    } finally {
      setAiBusy(false);
    }
  };

  const handleUndoAi = () => {
    if (!aiStatus?.undoHtml && aiStatus?.undoHtml !== '') return;
    const restored = sanitizeEditorHtml(aiStatus.undoHtml);
    lastExternalValue.current = restored;
    if (editableRef.current && !sourceMode) {
      editableRef.current.innerHTML = restored;
    }
    onChange(restored);
    setAiStatus(null);
  };

  const aiMenuActions: PageAction[] = [
    {
      id: 'ai-generate',
      label: t('editorAiGenerateMenu'),
      icon: PenLine,
      disabled: aiBusy,
      onSelect: () => setActivePopover('ai_generate'),
    },
    {
      id: 'ai-summarize',
      label: t('editorAiSummarize'),
      icon: FileText,
      disabled: aiBusy,
      onSelect: () => void runAiAction('summarize'),
    },
    {
      id: 'ai-rewrite',
      label: t('editorAiRewrite'),
      icon: Wand2,
      disabled: aiBusy,
      onSelect: () => void runAiAction('rewrite'),
    },
    {
      id: 'ai-proofread',
      label: t('editorAiProofread'),
      icon: CheckCheck,
      disabled: aiBusy,
      onSelect: () => void runAiAction('proofread'),
    },
    {
      id: 'ai-translate-en',
      label: t('editorAiTranslateEn'),
      icon: Languages,
      disabled: aiBusy,
      onSelect: () => void runAiAction('translate_en'),
    },
    {
      id: 'ai-translate-vi',
      label: t('editorAiTranslateVi'),
      icon: Languages,
      disabled: aiBusy,
      onSelect: () => void runAiAction('translate_vi'),
    },
  ];

  const stats = useMemo(() => {
    const plain = stripTags(value);
    const words = plain ? plain.split(/\s+/).length : 0;
    return { words, chars: plain.length };
  }, [value]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-white/10 dark:bg-[#11141b]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.025]">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">{t('editorLabel')}</span>
          <span aria-hidden="true">·</span>
          <span>{activeEngine === 'tiptap' ? t('editorModeModern') : t('editorModeClassic')}</span>
        </div>

        <div
          className="no-scrollbar flex max-w-full touch-pan-x items-center gap-2 overflow-x-auto overscroll-x-contain"
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0) return;
            const el = e.currentTarget;
            const startX = e.clientX;
            const startScroll = el.scrollLeft;
            let moved = false;
            const onMove = (ev: PointerEvent) => {
              const dx = ev.clientX - startX;
              if (Math.abs(dx) > 5) moved = true;
              if (moved) el.scrollLeft = startScroll - dx;
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              if (moved) {
                el.dataset.dragged = '1';
                window.setTimeout(() => {
                  delete el.dataset.dragged;
                }, 0);
              }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
          onClickCapture={(e) => {
            if (e.currentTarget.dataset.dragged === '1') {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {enableAi && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={aiBusy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => togglePopover('ai_generate')}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-normal transition-colors disabled:opacity-60 whitespace-nowrap shrink-0',
                  activePopover === 'ai_generate'
                    ? 'border-indigo-400 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500'
                    : 'border-indigo-200/80 bg-white/90 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-white/[0.04] dark:text-indigo-200 dark:hover:bg-indigo-500/15'
                )}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>{t('editorAiGenerateBtn')}</span>
              </button>
              <DropdownMenu
                actions={aiMenuActions}
                align="right"
                sheetTitle={t('editorAiTrigger')}
                widthClass="w-56"
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    disabled={aiBusy}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggle}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-indigo-200/80 bg-indigo-50/80 px-2.5 text-xs font-normal text-indigo-700 transition-colors hover:bg-indigo-100/80 disabled:opacity-60 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25 whitespace-nowrap shrink-0"
                  >
                    {aiBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>{aiBusy ? t('editorAiRunning') : t('editorAiTrigger')}</span>
                  </button>
                )}
              />
            </div>
          )}

          {allowEngineSwitch && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
              role="group"
              aria-label={t('editorLabel')}
            >
              <button
                type="button"
                onClick={() => switchEngine('tiptap')}
                className={cn(
                  'h-7 rounded-md px-2.5 text-xs font-normal transition-colors whitespace-nowrap shrink-0',
                  activeEngine === 'tiptap'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-indigo-500/25 dark:text-indigo-200'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                TipTap
              </button>
              <button
                type="button"
                onClick={() => switchEngine('tinymce')}
                className={cn(
                  'h-7 rounded-md px-2.5 text-xs font-normal transition-colors whitespace-nowrap shrink-0',
                  activeEngine === 'tinymce'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-indigo-500/25 dark:text-indigo-200'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                TinyMCE
              </button>
            </div>
          )}
        </div>
      </div>

      {aiStatus && (
        <div
          className={cn(
            'flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs',
            aiStatus.tone === 'success'
              ? 'border-indigo-200/60 bg-indigo-50/50 text-indigo-800 dark:border-indigo-500/20 dark:bg-indigo-500/[0.08] dark:text-indigo-200'
              : 'border-amber-200/70 bg-amber-50/70 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/[0.08] dark:text-amber-200'
          )}
        >
          <span className="truncate">{aiStatus.text}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {aiStatus.tone === 'success' && aiStatus.undoHtml !== undefined && (
              <button
                type="button"
                onClick={handleUndoAi}
                className="inline-flex h-6 items-center gap-1 rounded-md border border-indigo-300/70 bg-white/80 px-2 text-[11px] font-normal text-indigo-700 transition-colors hover:bg-white dark:border-indigo-400/30 dark:bg-white/[0.06] dark:text-indigo-200 dark:hover:bg-white/12"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t('editorAiUndo')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAiStatus(null)}
              aria-label={t('close')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Engine-specific Toolbar */}
      {activeEngine === 'tiptap' ? (
        <div className="no-scrollbar relative flex touch-pan-x items-center gap-0.5 overflow-x-auto overscroll-x-contain border-b border-slate-200/70 px-2.5 py-1.5 dark:border-white/[0.07]">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSlashMenuOpen((o) => !o)}
            className="mr-1 inline-flex h-8 items-center gap-1 rounded-md border border-slate-200/90 bg-slate-50 px-2 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('editorInsertBlock')}</span>
          </button>

          <ToolbarBtn title="H1" onClick={() => exec('formatBlock', 'H1')}>
            <Heading1 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn title="H2" onClick={() => exec('formatBlock', 'H2')}>
            <Heading2 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn title="H3" onClick={() => exec('formatBlock', 'H3')}>
            <Heading3 className="h-4 w-4" />
          </ToolbarBtn>

          <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

          <ToolbarBtn title="Bold" onClick={() => exec('bold')}>
            <Bold className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Italic" onClick={() => exec('italic')}>
            <Italic className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Underline" onClick={() => exec('underline')}>
            <Underline className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Strikethrough" onClick={() => exec('strikeThrough')}>
            <Strikethrough className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Quote" onClick={() => exec('formatBlock', 'BLOCKQUOTE')}>
            <Quote className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Divider" onClick={insertHorizontalRule}>
            <Minus className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

          <ToolbarBtn title="Align left" onClick={() => exec('justifyLeft')}>
            <AlignLeft className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Align center" onClick={() => exec('justifyCenter')}>
            <AlignCenter className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Align right" onClick={() => exec('justifyRight')}>
            <AlignRight className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Align justify" onClick={() => exec('justifyFull')}>
            <AlignJustify className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

          <ToolbarBtn title="List" onClick={() => exec('insertUnorderedList')}>
            <List className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Ordered list" onClick={() => exec('insertOrderedList')}>
            <ListOrdered className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title={t('editorInsertLink')} active={activePopover === 'link'} onClick={() => togglePopover('link')}>
            <Link2 className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title={t('editorInsertImage')} active={activePopover === 'image'} onClick={() => togglePopover('image')}>
            <ImageIcon className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title={t('editorEmbedYoutube')} active={activePopover === 'video'} onClick={() => togglePopover('video')}>
            <Youtube className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title={t('editorInsertGallery')} active={activePopover === 'gallery'} onClick={() => togglePopover('gallery')}>
            <Images className="h-3.5 w-3.5" />
          </ToolbarBtn>
          <ToolbarBtn title="Emoji" active={activePopover === 'emoji'} onClick={() => togglePopover('emoji')}>
            <Smile className="h-3.5 w-3.5" />
          </ToolbarBtn>

          <div className="ml-auto flex items-center gap-0.5 pl-2">
            <ToolbarBtn title="Undo" onClick={() => exec('undo')}>
              <Undo2 className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Redo" onClick={() => exec('redo')}>
              <Redo2 className="h-3.5 w-3.5" />
            </ToolbarBtn>
          </div>
        </div>
      ) : (
        <div className="border-b border-slate-200/70 dark:border-white/[0.07]">
          <div className="no-scrollbar flex touch-pan-x items-center gap-3 overflow-x-auto overscroll-x-contain border-b border-slate-200/60 bg-slate-50/50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-white/[0.05] dark:bg-white/[0.015] dark:text-slate-400">
            <button
              type="button"
              onClick={() => exec('formatBlock', 'P')}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              {t('editorMenuParagraph')}
            </button>
            <button
              type="button"
              onClick={insertTable}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              {t('editorMenuInsertTable')}
            </button>
            <button
              type="button"
              onClick={insertCallout}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
            >
              {t('editorMenuInsertQuote')}
            </button>
            <button
              type="button"
              onClick={() => setSourceMode((m) => !m)}
              className={cn(
                'ml-auto inline-flex items-center gap-1 whitespace-nowrap',
                sourceMode
                  ? 'text-indigo-600 dark:text-indigo-300'
                  : 'hover:text-slate-900 dark:hover:text-white'
              )}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{sourceMode ? t('editorMenuVisual') : t('editorMenuHtml')}</span>
            </button>
          </div>

          <div className="no-scrollbar flex touch-pan-x items-center gap-0.5 overflow-x-auto overscroll-x-contain px-2.5 py-1.5">
            <ToolbarBtn title="Undo" onClick={() => exec('undo')}>
              <Undo2 className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Redo" onClick={() => exec('redo')}>
              <Redo2 className="h-3.5 w-3.5" />
            </ToolbarBtn>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

            <ToolbarBtn title="H1" onClick={() => exec('formatBlock', 'H1')}>
              <Heading1 className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn title="H2" onClick={() => exec('formatBlock', 'H2')}>
              <Heading2 className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn title="H3" onClick={() => exec('formatBlock', 'H3')}>
              <Heading3 className="h-4 w-4" />
            </ToolbarBtn>
            <ToolbarBtn title="Bold" onClick={() => exec('bold')}>
              <Bold className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Italic" onClick={() => exec('italic')}>
              <Italic className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Underline" onClick={() => exec('underline')}>
              <Underline className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Strikethrough" onClick={() => exec('strikeThrough')}>
              <Strikethrough className="h-3.5 w-3.5" />
            </ToolbarBtn>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

            <ToolbarBtn title="Align left" onClick={() => exec('justifyLeft')}>
              <AlignLeft className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Align center" onClick={() => exec('justifyCenter')}>
              <AlignCenter className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Align right" onClick={() => exec('justifyRight')}>
              <AlignRight className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Align justify" onClick={() => exec('justifyFull')}>
              <AlignJustify className="h-3.5 w-3.5" />
            </ToolbarBtn>

            <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-white/10" />

            <ToolbarBtn title="List" onClick={() => exec('insertUnorderedList')}>
              <List className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Ordered list" onClick={() => exec('insertOrderedList')}>
              <ListOrdered className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title={t('editorMenuInsertTable')} onClick={insertTable}>
              <Table className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title={t('editorInsertLink')} active={activePopover === 'link'} onClick={() => togglePopover('link')}>
              <Link2 className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title={t('editorInsertImage')} active={activePopover === 'image'} onClick={() => togglePopover('image')}>
              <ImageIcon className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title={t('editorEmbedYoutube')} active={activePopover === 'video'} onClick={() => togglePopover('video')}>
              <Youtube className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title={t('editorInsertGallery')} active={activePopover === 'gallery'} onClick={() => togglePopover('gallery')}>
              <Images className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Emoji" active={activePopover === 'emoji'} onClick={() => togglePopover('emoji')}>
              <Smile className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Divider" onClick={insertHorizontalRule}>
              <Minus className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn title="Clear formatting" onClick={() => exec('removeFormat')}>
              <RemoveFormatting className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title={t('editorMenuHtml')}
              active={sourceMode}
              onClick={() => setSourceMode((m) => !m)}
            >
              <Code className="h-3.5 w-3.5" />
            </ToolbarBtn>
          </div>
        </div>
      )}

      {activeEngine === 'tiptap' && slashMenuOpen && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/70 bg-indigo-50/40 px-3 py-2 text-xs dark:border-white/[0.07] dark:bg-indigo-500/[0.07]">
          <span className="mr-1 text-slate-500 dark:text-slate-400">{t('editorQuickInsert')}</span>
          <button
            type="button"
            onClick={() => {
              exec('formatBlock', 'H2');
              setSlashMenuOpen(false);
            }}
            className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-100/80 dark:border-white/10 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/12"
          >
            {t('editorBlockHeading')}
          </button>
          <button
            type="button"
            onClick={insertTable}
            className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-100/80 dark:border-white/10 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/12"
          >
            {t('editorBlockTable')}
          </button>
          <button
            type="button"
            onClick={insertCallout}
            className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-100/80 dark:border-white/10 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/12"
          >
            {t('editorBlockQuote')}
          </button>
        </div>
      )}

      {activePopover === 'link' && (
        <div className="flex items-center gap-2 border-b border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
            className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={applyLink}
            className="btn-glass-primary h-8 px-3"
          >
            {t('editorInsertLink')}
          </button>
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="h-8 rounded-md px-2 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            {t('cancel')}
          </button>
        </div>
      )}

      {activePopover === 'image' && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://.../image.jpg"
            className="h-8 min-w-[200px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
          <input
            type="text"
            value={imageAlt}
            onChange={(e) => setImageAlt(e.target.value)}
            placeholder={t('editorImageAltPlaceholder')}
            className="h-8 w-40 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={applyImage}
            className="btn-glass-primary h-8 px-3"
          >
            {t('editorInsertImageAction')}
          </button>
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="h-8 rounded-md px-2 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            {t('cancel')}
          </button>
        </div>
      )}

      {activePopover === 'video' && (
        <div className="flex items-center gap-2 border-b border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <input
            type="url"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder={t('editorYoutubePlaceholder')}
            className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={applyYoutubeVideo}
            className="btn-glass-primary h-8 px-3"
          >
            {t('editorEmbedVideoAction')}
          </button>
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="h-8 rounded-md px-2 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            {t('cancel')}
          </button>
        </div>
      )}

      {activePopover === 'gallery' && (
        <div className="space-y-2 border-b border-slate-200/70 bg-slate-50 px-3 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
          <textarea
            rows={3}
            value={galleryUrls}
            onChange={(e) => setGalleryUrls(e.target.value)}
            placeholder={t('editorGalleryPlaceholder')}
            className="max-h-[160px] w-full resize-y overflow-y-auto rounded-md border border-slate-200 bg-white p-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivePopover(null)}
              className="h-7 rounded-md px-2 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={applyGallery}
              className="btn-glass-primary h-7 px-3"
            >
              {t('editorInsertGalleryAction')}
            </button>
          </div>
        </div>
      )}

      {activePopover === 'ai_generate' && (
        <div className="space-y-2.5 border-b border-indigo-200/70 bg-indigo-50/40 px-3 py-3 dark:border-indigo-500/20 dark:bg-indigo-500/[0.06]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 dark:text-indigo-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t('editorAiGenerateHeading')}</span>
            </span>
            <button
              type="button"
              onClick={() => setActivePopover(null)}
              aria-label={t('close')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <AppSelect
              value={aiGenMode}
              onChange={(e) => setAiGenMode(e.target.value as EditorGenerateMode)}
              className="h-8 text-xs"
            >
              <option value="article">{t('editorAiGenModeArticle')}</option>
              <option value="outline">{t('editorAiGenModeOutline')}</option>
              <option value="project_desc">{t('editorAiGenModeProject')}</option>
              <option value="product_desc">{t('editorAiGenModeProduct')}</option>
              <option value="email_reply">{t('editorAiGenModeEmail')}</option>
            </AppSelect>
            <AppSelect
              value={aiGenTone}
              onChange={(e) => setAiGenTone(e.target.value as EditorGenerateTone)}
              className="h-8 text-xs"
            >
              <option value="professional">{t('editorAiGenToneProfessional')}</option>
              <option value="luxury">{t('editorAiGenToneLuxury')}</option>
              <option value="seo">{t('editorAiGenToneSeo')}</option>
              <option value="friendly">{t('editorAiGenToneFriendly')}</option>
              <option value="concise">{t('editorAiGenToneConcise')}</option>
            </AppSelect>
            <AppSelect
              value={aiGenInsertMode}
              onChange={(e) => setAiGenInsertMode(e.target.value as 'replace' | 'append')}
              className="h-8 text-xs"
            >
              <option value="append">{t('editorAiGenInsertAppend')}</option>
              <option value="replace">{t('editorAiGenInsertReplace')}</option>
            </AppSelect>
          </div>
          <AppTextarea
            rows={2}
            value={aiGenPrompt}
            onChange={(e) => setAiGenPrompt(e.target.value)}
            placeholder={t('editorAiGenPromptPlaceholder')}
            showCount={false}
            className="text-xs"
          />
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setActivePopover(null)}
              disabled={aiBusy}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void runAiGenerate()}
              disabled={aiBusy || aiGenPrompt.trim().length < 2}
            >
              {aiBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{aiBusy ? t('editorAiRunning') : t('editorAiGenerateRunBtn')}</span>
            </Button>
          </div>
        </div>
      )}

      {activePopover === 'emoji' && (
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-200/70 bg-slate-50 px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]">
          {['👍', '🔥', '✨', '🚀', '✅', '⚠️', '📌', '💡', '🎉', '❤️', '📊', '📝'].map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => insertEmoji(emoji)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sm transition-colors hover:bg-slate-200/70 dark:hover:bg-white/10"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {sourceMode ? (
        <textarea
          value={value}
          onChange={(e) => onChange(sanitizeEditorHtml(e.target.value))}
          spellCheck={false}
          className={cn(
            'w-full resize-y bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-300 focus:outline-none',
            minHeightClass
          )}
        />
      ) : (
        <div
          ref={editableRef}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder ?? t('editorPlaceholder')}
          onPaste={(e) => {
            const html = e.clipboardData.getData('text/html');
            if (html) {
              e.preventDefault();
              exec('insertHTML', sanitizeEditorHtml(html));
            }
          }}
          onInput={(e) => {
            const nextHtml = sanitizeEditorHtml((e.currentTarget as HTMLDivElement).innerHTML);
            lastExternalValue.current = nextHtml;
            onChange(nextHtml);
          }}
          className={cn(
            'tm-editor-prose w-full overflow-y-auto px-4 py-3.5 text-sm text-slate-800 focus:outline-none dark:text-slate-100',
            minHeightClass
          )}
        />
      )}

      <div className="flex items-center justify-between border-t border-slate-200/70 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-slate-400">
        <span>
          {activeEngine === 'tiptap' ? t('editorFooterTipTap') : t('editorFooterTinyMCE')}
        </span>
        <span className="font-mono tabular-nums">
          {stats.words} {t('editorWords')} · {stats.chars} {t('editorChars')}
        </span>
      </div>
    </div>
  );
}
