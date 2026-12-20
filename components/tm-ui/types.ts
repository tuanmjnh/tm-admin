import type { ComponentType } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';

export type ResolvedTheme = 'dark' | 'light';

export type AccentColor = 'indigo' | 'blue' | 'emerald' | 'violet' | 'amber' | 'rose';

export type UiDensity = 'compact' | 'comfortable' | 'spacious';

export type FontScale = 'sm' | 'md' | 'lg';

export type PanelRadius = 'sharp' | 'default' | 'rounded';

export type SidebarMode = 'expanded' | 'rail' | 'hidden';

export type ContentWidthMode = 'standard' | 'wide' | 'full';

export type MobileHandMode = 'left' | 'right';

export interface AppearanceSettings {
  theme: ThemeMode;
  accent: AccentColor;
  density: UiDensity;
  fontScale: FontScale;
  radius: PanelRadius;
  glassEffects: boolean;
  reduceMotion: boolean;
  sidebarMode: SidebarMode;
  contentWidth: ContentWidthMode;
  mobileHandMode: MobileHandMode;
}

export type EditorEngine = 'tiptap' | 'tinymce';

export type ViewMode = 'list' | 'grid' | 'kanban';

export type ActionTone = 'primary' | 'neutral' | 'danger';

export interface PageAction {
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  tone?: ActionTone;
  /** True = rendered inline on mobile bottom bar (up to maxInline=3); false = overflow sheet */
  primary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onSelect: () => void;
}

export interface GridColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  widthClass?: string;
  hideOnMobileCard?: boolean;
  render: (item: T) => React.ReactNode;
}
