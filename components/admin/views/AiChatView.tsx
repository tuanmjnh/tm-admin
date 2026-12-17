'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Database,
  FileText,
  Loader2,
  MessageSquare,
  Package,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AppTextarea } from '@/components/ui/textarea';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  providerKey?: string;
  model?: string;
  contextUsed?: boolean;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface AiChatViewProps {
  showToast: (msg: string) => void;
}

const STORAGE_KEY = 'tm-admin-ai-chat-threads-v1';

function createEmptyThread(defaultTitle: string): ChatThread {
  const now = new Date().toISOString();
  return {
    id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: defaultTitle,
    updatedAt: now,
    messages: [],
  };
}

function loadSavedThreads(defaultTitle: string): ChatThread[] {
  if (typeof window === 'undefined') return [createEmptyThread(defaultTitle)];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createEmptyThread(defaultTitle)];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 30);
    }
  } catch {
    // Ignore invalid storage
  }
  return [createEmptyThread(defaultTitle)];
}

/**
 * Renders assistant markdown safely as React nodes without raw HTML injection.
 */
function SafeMarkdownContent({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const result: Array<
      | { type: 'heading'; level: number; text: string }
      | { type: 'list'; items: string[] }
      | { type: 'paragraph'; text: string }
    > = [];
    let listBuf: string[] = [];

    const flushList = () => {
      if (listBuf.length > 0) {
        result.push({ type: 'list', items: listBuf });
        listBuf = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }
      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        flushList();
        result.push({
          type: 'heading',
          level: headingMatch[1].length,
          text: headingMatch[2],
        });
        continue;
      }
      const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
      if (bulletMatch) {
        listBuf.push(bulletMatch[1]);
        continue;
      }
      flushList();
      result.push({ type: 'paragraph', text: line });
    }
    flushList();
    return result;
  }, [text]);

  const renderInline = (input: string) => {
    const parts = input.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={idx} className="font-medium text-slate-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code
            key={idx}
            className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-indigo-700 dark:bg-white/10 dark:text-indigo-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <p
              key={idx}
              className={cn(
                'font-medium text-slate-900 dark:text-white',
                block.level === 1 ? 'text-sm' : 'text-xs'
              )}
            >
              {renderInline(block.text)}
            </p>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-4">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        return <p key={idx}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

export function AiChatView({ showToast }: AiChatViewProps) {
  const { locale, t } = useI18n();
  const [threads, setThreads] = useState<ChatThread[]>(() =>
    loadSavedThreads(t('aiChatNewThreadTitle'))
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const [includeLiveContext, setIncludeLiveContext] = useState(true);
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatThread | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((th) => th.id === activeThreadId) ?? threads[0],
    [threads, activeThreadId]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [threads]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, sending]);

  const handleCreateThread = () => {
    const next = createEmptyThread(t('aiChatNewThreadTitle'));
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setDraft('');
  };

  const handleConfirmDeleteThread = () => {
    if (!deleteTarget) return;
    setThreads((prev) => {
      const remaining = prev.filter((th) => th.id !== deleteTarget.id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread(t('aiChatNewThreadTitle'));
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === deleteTarget.id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
    setDeleteTarget(null);
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      showToast(t('aiChatCopied'));
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
    } catch {
      showToast(t('aiChatCopyFailed'));
    }
  };

  const sendPrompt = async (customText?: string) => {
    if (sending || !activeThread) return;
    const text = (customText ?? draft).trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const targetThreadId = activeThread.id;
    const historyForApi = [...activeThread.messages, userMsg]
      .slice(-24)
      .map((m) => ({ role: m.role, content: m.content }));

    setThreads((prev) =>
      prev.map((th) => {
        if (th.id !== targetThreadId) return th;
        const nextTitle =
          th.messages.length === 0 ? text.slice(0, 48) + (text.length > 48 ? '…' : '') : th.title;
        return {
          ...th,
          title: nextTitle,
          updatedAt: userMsg.createdAt,
          messages: [...th.messages, userMsg],
        };
      })
    );
    setDraft('');
    setSending(true);

    try {
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyForApi,
          locale: locale === 'en' ? 'en' : 'vi',
          includeLiveContext,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.reply) {
        const errMsg =
          typeof payload?.error === 'string' ? payload.error : t('aiChatRequestError');
        showToast(errMsg);
        const errorAssistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-err`,
          role: 'assistant',
          content: errMsg,
          createdAt: new Date().toISOString(),
        };
        setThreads((prev) =>
          prev.map((th) =>
            th.id === targetThreadId
              ? { ...th, updatedAt: errorAssistantMsg.createdAt, messages: [...th.messages, errorAssistantMsg] }
              : th
          )
        );
        return;
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        content: String(payload.reply),
        createdAt: new Date().toISOString(),
        providerKey: typeof payload.providerKey === 'string' ? payload.providerKey : undefined,
        model: typeof payload.model === 'string' ? payload.model : undefined,
        contextUsed: Boolean(payload.contextUsed),
      };

      setThreads((prev) =>
        prev.map((th) =>
          th.id === targetThreadId
            ? { ...th, updatedAt: assistantMsg.createdAt, messages: [...th.messages, assistantMsg] }
            : th
        )
      );
    } catch {
      showToast(t('aiChatRequestError'));
    } finally {
      setSending(false);
    }
  };

  const starterPrompts = useMemo(
    () => [
      {
        id: 'ops-summary',
        icon: Package,
        title: t('aiChatStarterOpsTitle'),
        prompt: t('aiChatStarterOpsPrompt'),
      },
      {
        id: 'project-copy',
        icon: Sparkles,
        title: t('aiChatStarterProjectTitle'),
        prompt: t('aiChatStarterProjectPrompt'),
      },
      {
        id: 'seo-outline',
        icon: FileText,
        title: t('aiChatStarterOutlineTitle'),
        prompt: t('aiChatStarterOutlinePrompt'),
      },
      {
        id: 'customer-quote',
        icon: MessageSquare,
        title: t('aiChatStarterQuoteTitle'),
        prompt: t('aiChatStarterQuotePrompt'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  return (
    <Page
      title={t('aiChatTitle')}
      subtitle={t('aiChatSubtitle')}
      actions={[
        {
          id: 'new-chat',
          label: t('aiChatNewBtn'),
          icon: Plus,
          primary: true,
          onSelect: handleCreateThread,
        },
      ]}
      fill
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Thread list sidebar */}
        <aside className="glass-panel flex min-h-0 flex-col p-3 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--tm-hairline)] pb-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {t('aiChatThreadsHeading')}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={handleCreateThread}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t('aiChatNewShort')}</span>
            </Button>
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {threads.map((thread) => {
              const isActive = thread.id === activeThread?.id;
              return (
                <div
                  key={thread.id}
                  className={cn(
                    'group flex items-center justify-between gap-1.5 rounded-md border px-2.5 py-2 transition-colors',
                    isActive
                      ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-200'
                      : 'border-transparent text-slate-600 hover:bg-slate-100/80 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActiveThreadId(thread.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate text-xs">{thread.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(thread)}
                    aria-label={t('actionDelete')}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-70 hover:bg-rose-500/10 hover:text-rose-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-indigo-500" />
                <span>{t('aiChatLiveContextToggle')}</span>
              </span>
              <Switch
                checked={includeLiveContext}
                onCheckedChange={setIncludeLiveContext}
              />
            </label>
            <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              {t('aiChatLiveContextHint')}
            </p>
          </div>
        </aside>

        {/* Chat conversation canvas */}
        <section className="glass-panel flex min-h-0 flex-col p-4 lg:col-span-9">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {(!activeThread || activeThread.messages.length === 0) ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {t('aiChatWelcomeTitle')}
                </h2>
                <p className="mt-1 max-w-lg text-xs text-slate-500 dark:text-slate-400">
                  {t('aiChatWelcomeDesc')}
                </p>

                <div className="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                  {starterPrompts.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={sending}
                        onClick={() => void sendPrompt(item.prompt)}
                        className="flex flex-col gap-1 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3 transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/[0.04]"
                      >
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                          <Icon className="h-3.5 w-3.5 text-indigo-500" />
                          <span>{item.title}</span>
                        </span>
                        <span className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.prompt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              activeThread.messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={cn('flex gap-2.5', isUser ? 'justify-end' : 'justify-start')}
                  >
                    {!isUser && (
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div
                      className={cn(
                        'max-w-[85%] rounded-lg border px-3.5 py-2.5',
                        isUser
                          ? 'border-indigo-500/30 bg-indigo-600 text-white dark:bg-indigo-500/85'
                          : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-800 dark:text-slate-100'
                      )}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap text-xs leading-relaxed">{msg.content}</p>
                      ) : (
                        <>
                          <SafeMarkdownContent text={msg.content} />
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-1.5 text-[10px] text-slate-400">
                            <span className="font-mono">
                              {[msg.providerKey, msg.model].filter(Boolean).join(' · ')}
                              {msg.contextUsed ? ` · ${t('aiChatContextBadge')}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                              {copiedId === msg.id ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{t('aiChatCopyBtn')}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    {isUser && (
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-600 dark:text-slate-300">
                        <User className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                <span>{t('aiChatThinking')}</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input composer */}
          <div className="mt-3 border-t border-[var(--tm-hairline)] pt-3">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <AppTextarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendPrompt();
                    }
                  }}
                  placeholder={t('aiChatInputPlaceholder')}
                  showCount={false}
                  className="text-xs"
                />
              </div>
              <Button
                type="button"
                size="md"
                onClick={() => void sendPrompt()}
                disabled={sending || !draft.trim()}
                className="h-9 shrink-0 px-3.5"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{t('aiChatSendBtn')}</span>
              </Button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteThread}
        title={t('aiChatDeleteThreadTitle')}
        message={deleteTarget?.title ?? ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
