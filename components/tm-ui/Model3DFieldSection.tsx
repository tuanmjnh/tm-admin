'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { Box, Image as ImageIcon, Loader2, Trash2 } from 'lucide-react';
import type { MediaFolderKey, ProductModel3DItem } from '@/components/admin/types';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

const Model3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading 3D...
    </div>
  ),
});

export interface Model3DFieldSectionProps {
  value: ProductModel3DItem | null;
  onChange: (next: ProductModel3DItem | null) => void;
  fallbackPosterUrl?: string;
  defaultFolder?: MediaFolderKey;
}

function detect3DFormat(url: string): 'glb' | 'gltf' {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return clean.endsWith('.gltf') ? 'gltf' : 'glb';
}

export function Model3DFieldSection({
  value,
  onChange,
  fallbackPosterUrl = '',
  defaultFolder = 'posts',
}: Model3DFieldSectionProps) {
  const { t } = useI18n();
  const [pickerTarget, setPickerTarget] = useState<'model' | 'poster' | 'usdz' | null>(null);

  const updateField = (patch: Partial<ProductModel3DItem>) => {
    const base: ProductModel3DItem = value ?? {
      url: '',
      format: 'glb',
      posterUrl: fallbackPosterUrl || '',
      autoRotate: true,
      cameraControls: true,
      autoPlayAnimation: false,
    };
    onChange({ ...base, ...patch });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
          <Box className="h-3.5 w-3.5 text-indigo-500" />
          <span>{t('contentModel3dHeading')}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPickerTarget('model')}
          >
            <Box className="h-3.5 w-3.5" />
            {t('contentModel3dPickBtn')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPickerTarget('poster')}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {t('contentModel3dPickPosterBtn')}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(null)}
              className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('prodClearBtn')}
            </Button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        {t('contentModel3dHint')}
      </p>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {t('contentModel3dUrlLabel')} (.glb / .gltf)
          </label>
          <AppInput
            type="text"
            value={value?.url ?? ''}
            onChange={(e) => {
              const url = e.target.value.trim();
              if (!url && !value?.posterUrl && !value?.usdzUrl) {
                onChange(null);
              } else {
                updateField({
                  url,
                  format: detect3DFormat(url),
                  posterUrl: value?.posterUrl || fallbackPosterUrl || '',
                });
              }
            }}
            placeholder="https://.../model.glb"
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {t('contentModel3dPosterLabel')}
          </label>
          <AppInput
            type="text"
            value={value?.posterUrl ?? ''}
            onChange={(e) => updateField({ posterUrl: e.target.value.trim() })}
            placeholder="https://.../poster.webp"
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {t('contentModel3dUsdzLabel')}
            </label>
            <button
              type="button"
              onClick={() => setPickerTarget('usdz')}
              className="text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {t('prodPickMediaBtn')}
            </button>
          </div>
          <AppInput
            type="text"
            value={value?.usdzUrl ?? ''}
            onChange={(e) => updateField({ usdzUrl: e.target.value.trim() || undefined })}
            placeholder="https://.../model.usdz (Apple AR Quick Look)"
            className="font-mono text-xs"
          />
        </div>
      </div>

      {value?.url && (
        <>
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5 sm:grid-cols-3">
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span>{t('contentModel3dAutoRotate')}</span>
              <Switch
                checked={Boolean(value.autoRotate)}
                onCheckedChange={(checked) => updateField({ autoRotate: checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span>{t('contentModel3dCameraControls')}</span>
              <Switch
                checked={value.cameraControls !== false}
                onCheckedChange={(checked) => updateField({ cameraControls: checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span>{t('contentModel3dAutoPlay')}</span>
              <Switch
                checked={Boolean(value.autoPlayAnimation)}
                onCheckedChange={(checked) => updateField({ autoPlayAnimation: checked })}
              />
            </label>
          </div>

          <Model3DPreview
            url={value.url}
            posterUrl={value.posterUrl || fallbackPosterUrl}
            usdzUrl={value.usdzUrl}
            autoRotate={value.autoRotate}
            cameraControls={value.cameraControls}
            autoPlayAnimation={value.autoPlayAnimation}
            className="h-64 w-full"
          />
        </>
      )}

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        defaultFolder={defaultFolder}
        resourceTypeFilter={pickerTarget === 'poster' ? 'image' : 'model3d'}
        multiple={false}
        onSelect={(assets) => {
          const picked = assets[0];
          if (!picked) return;
          if (pickerTarget === 'model') {
            updateField({
              url: picked.url,
              format: detect3DFormat(picked.url),
              assetId: picked.id,
              posterUrl: value?.posterUrl || fallbackPosterUrl || '',
            });
          } else if (pickerTarget === 'poster') {
            updateField({
              posterUrl: picked.url,
              posterAssetId: picked.id,
            });
          } else if (pickerTarget === 'usdz') {
            updateField({
              usdzUrl: picked.url,
              usdzAssetId: picked.id,
            });
          }
          setPickerTarget(null);
        }}
      />
    </div>
  );
}
