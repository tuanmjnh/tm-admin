'use client';

import React from 'react';
import {
  Bell,
  Bot,
  Box,
  Brain,
  Cloud,
  Code2,
  Compass,
  Cpu,
  Database,
  Flame,
  GitBranch,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Mail,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const PROVIDER_ACCENTS: Record<string, string> = {
  // AI Providers
  'ai:gemini': '#4285F4',
  'ai:openai': '#10A37F',
  'ai:anthropic': '#D97757',
  'ai:openrouter': '#6366F1',
  'ai:groq': '#F55036',
  'ai:deepseek': '#4D6BFE',
  'ai:mistral': '#FA520F',
  'ai:together': '#0EA5E9',
  'ai:cerebras': '#F97316',
  'ai:cohere': '#39594D',
  'ai:github_models': '#24292F',
  'ai:nvidia': '#76B900',
  'ai:amd_radeon': '#ED1C24',
  'ai:huggingface': '#FF9D00',
  'ai:zhipu': '#3B82F6',
  'ai:ollama': '#334155',
  'ai:freellmapi': '#0D9488',
  'ai:opencode': '#7C3AED',
  'ai:custom_openai': '#64748B',
  // Infra Providers
  'infra:cloudinary': '#3448C5',
  'infra:cloudflare_r2': '#F38020',
  'infra:s3': '#FF9900',
  'infra:supabase_storage': '#3ECF8E',
  'infra:backblaze_b2': '#E21E29',
  'infra:uploadthing': '#EF4444',
  'infra:google': '#4285F4',
  'infra:pexels': '#05A081',
  'infra:pixabay': '#00AB6C',
  'infra:smtp': '#475569',
  'infra:resend': '#18181B',
  'infra:brevo': '#0B996E',
  'infra:sendgrid': '#1A82E2',
  'infra:mailgun': '#C22026',
  'infra:postmark': '#FFDE00',
  'infra:vapid': '#8B5CF6',
  'infra:tm_hub': '#4F46E5',
};

function renderProviderGlyph(key: string, className: string) {
  switch (key) {
    case 'ai:gemini':
      return <Sparkles className={className} />;
    case 'ai:openai':
      return <Bot className={className} />;
    case 'ai:anthropic':
      return <Brain className={className} />;
    case 'ai:deepseek':
      return <Compass className={className} />;
    case 'ai:groq':
    case 'ai:cerebras':
      return <Zap className={className} />;
    case 'ai:openrouter':
      return <Globe className={className} />;
    case 'ai:mistral':
      return <Flame className={className} />;
    case 'ai:nvidia':
    case 'ai:amd_radeon':
      return <Cpu className={className} />;
    case 'ai:together':
    case 'ai:cohere':
    case 'ai:huggingface':
      return <Layers className={className} />;
    case 'ai:github_models':
      return <GitBranch className={className} />;
    case 'ai:ollama':
    case 'ai:freellmapi':
      return <Terminal className={className} />;
    case 'ai:opencode':
      return <Code2 className={className} />;
    case 'ai:custom_openai':
    case 'ai:zhipu':
      return <Server className={className} />;
    case 'infra:cloudinary':
    case 'infra:cloudflare_r2':
      return <Cloud className={className} />;
    case 'infra:s3':
    case 'infra:backblaze_b2':
      return <HardDrive className={className} />;
    case 'infra:supabase_storage':
      return <Database className={className} />;
    case 'infra:uploadthing':
      return <UploadCloud className={className} />;
    case 'infra:google':
      return <Globe className={className} />;
    case 'infra:pexels':
    case 'infra:pixabay':
      return <ImageIcon className={className} />;
    case 'infra:smtp':
    case 'infra:sendgrid':
    case 'infra:mailgun':
    case 'infra:postmark':
      return <Mail className={className} />;
    case 'infra:resend':
    case 'infra:brevo':
      return <Send className={className} />;
    case 'infra:vapid':
      return <Bell className={className} />;
    case 'infra:tm_hub':
      return <ShieldCheck className={className} />;
    default:
      return <Box className={className} />;
  }
}

export interface ProviderBadgeProps {
  providerKey: string;
  label?: string;
  display?: 'icon' | 'text' | 'both';
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Brand-colored provider icon + label pill matching tm-document ProviderBadge.
 */
export function ProviderBadge({
  providerKey,
  label,
  display = 'both',
  size = 'sm',
  className,
}: ProviderBadgeProps) {
  const accentHex = PROVIDER_ACCENTS[providerKey] ?? '#6366F1';
  const boxClass = size === 'md' ? 'h-8 w-8 rounded-md' : 'h-6 w-6 rounded-[5px]';
  const iconClass = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  const isLightBg = providerKey === 'infra:postmark';

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      {display !== 'text' && (
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center shadow-xs',
            isLightBg ? 'text-slate-900' : 'text-white',
            boxClass
          )}
          style={{ backgroundColor: accentHex }}
          title={label ?? providerKey}
          aria-hidden={display === 'both'}
        >
          {renderProviderGlyph(providerKey, iconClass)}
        </span>
      )}
      {display !== 'icon' && label && (
        <span
          className={cn(
            'truncate font-medium text-slate-800 dark:text-slate-100',
            size === 'md' ? 'text-sm' : 'text-xs'
          )}
        >
          {label}
        </span>
      )}
    </span>
  );
}
