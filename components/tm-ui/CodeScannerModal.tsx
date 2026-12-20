'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  ImageUp,
  Loader2,
  ScanBarcode,
  SwitchCamera,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { useI18n } from './I18nProvider';
import { ResponsiveModal } from './ResponsiveModal';

export interface CodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  /**
   * Called with the decoded text (and optional detected format name).
   * Return `false` to keep the scanner open (e.g. when a POS lookup misses).
   */
  onScan: (code: string, format?: string) => boolean | void;
  title?: string;
  description?: string;
  manualPlaceholder?: string;
  submitLabel?: string;
  autoCloseOnScan?: boolean;
}

const REQUESTED_BARCODE_FORMATS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'code_128',
  'code_39',
  'code_93',
  'codabar',
  'itf',
  'upc_a',
  'upc_e',
  'data_matrix',
  'pdf417',
] as const;

type NativeBarcodeDetector = {
  detect: (src: HTMLVideoElement | HTMLImageElement | ImageBitmap) => Promise<
    Array<{ rawValue?: string; format?: string }>
  >;
};

type NativeBarcodeDetectorCtor = {
  new (opts?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

function getNativeDetectorCtor(): NativeBarcodeDetectorCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }).BarcodeDetector;
}

async function createNativeDetector(): Promise<NativeBarcodeDetector | null> {
  const Ctor = getNativeDetectorCtor();
  if (!Ctor) return null;
  try {
    let formats: string[] = [...REQUESTED_BARCODE_FORMATS];
    if (typeof Ctor.getSupportedFormats === 'function') {
      const supported = await Ctor.getSupportedFormats().catch((): string[] => []);
      if (supported.length > 0) {
        formats = REQUESTED_BARCODE_FORMATS.filter((f) => supported.includes(f));
      }
    }
    if (formats.length === 0) return null;
    // Require both QR and at least one 1D barcode format; otherwise use ZXing fallback
    const hasQr = formats.includes('qr_code');
    const has1d = formats.some((f) => f === 'ean_13' || f === 'code_128' || f === 'ean_8');
    if (!hasQr || !has1d) return null;
    return new Ctor({ formats });
  } catch {
    return null;
  }
}

async function decodeImageWithFallback(file: File): Promise<{ value: string; format?: string } | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const detector = await createNativeDetector();
    if (detector) {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = objectUrl;
      });
      const hits = await detector.detect(img).catch(() => []);
      const first = hits.find((h) => h.rawValue && h.rawValue.trim());
      if (first?.rawValue) {
        return { value: first.rawValue.trim(), format: first.format };
      }
    }

    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'),
      import('@zxing/library'),
    ]);
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.CODE_93,
      BarcodeFormat.CODABAR,
      BarcodeFormat.ITF,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.PDF_417,
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    const reader = new BrowserMultiFormatReader(hints);
    const result = await reader.decodeFromImageUrl(objectUrl);
    const value = result.getText().trim();
    if (value) {
      return { value, format: String(result.getBarcodeFormat()) };
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function CodeScannerModal({
  open,
  onClose,
  onScan,
  title,
  description,
  manualPlaceholder,
  submitLabel,
  autoCloseOnScan = true,
}: CodeScannerModalProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastHitRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [decodingPhoto, setDecodingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [manualCode, setManualCode] = useState('');

  const emitCode = useCallback(
    (raw: string, format?: string) => {
      const value = raw.trim();
      if (!value) return;
      const res = onScanRef.current(value, format);
      if (res !== false && autoCloseOnScan) {
        setManualCode('');
        onCloseRef.current();
      }
    },
    [autoCloseOnScan]
  );

  const handleToggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Torch unavailable on this lens
    }
  }, [torchOn]);

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setDecodingPhoto(true);
    try {
      const found = await decodeImageWithFallback(file);
      if (!found) {
        setPhotoError(t('scannerPhotoNoCode'));
        return;
      }
      emitCode(found.value, found.format);
    } finally {
      setDecodingPhoto(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let rafId = 0;
    let activeStream: MediaStream | null = null;
    let zxingControls: { stop: () => void } | null = null;

    const cleanupStream = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (zxingControls) {
        try {
          zxingControls.stop();
        } catch {
          // Ignore stop errors
        }
        zxingControls = null;
      }
      if (activeStream) {
        activeStream.getTracks().forEach((tr) => tr.stop());
        activeStream = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const start = async () => {
      setPhotoError('');
      setTorchOn(false);
      setTorchSupported(false);
      setIsStarting(true);
      setStatusMsg(t('scannerStarting'));

      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setIsStarting(false);
          setStatusMsg(t('scannerPermissionDenied'));
        }
        return;
      }

      const handleDetected = (raw: string, format?: string) => {
        const value = raw.trim();
        if (!value || cancelled) return;
        const now = Date.now();
        if (lastHitRef.current.value === value && now - lastHitRef.current.at < 1400) {
          return;
        }
        lastHitRef.current = { value, at: now };
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(40);
          } catch {
            // Ignore vibration restrictions
          }
        }
        emitCode(value, format);
      };

      const checkTorchSupport = (stream: MediaStream) => {
        const track = stream.getVideoTracks?.()[0];
        if (!track || typeof track.getCapabilities !== 'function') return;
        try {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          if (caps.torch) setTorchSupported(true);
        } catch {
          // Ignore
        }
      };

      const nativeDetector = await createNativeDetector();
      if (cancelled) return;

      if (nativeDetector) {
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
          if (cancelled) {
            cleanupStream();
            return;
          }
          streamRef.current = activeStream;
          checkTorchSupport(activeStream);
          const videoEl = videoRef.current;
          if (videoEl) {
            videoEl.srcObject = activeStream;
            await videoEl.play().catch(() => {});
          }
          setIsStarting(false);
          setStatusMsg(null);

          const tick = async () => {
            if (cancelled) return;
            const el = videoRef.current;
            if (el && el.readyState >= 2) {
              try {
                const hits = await nativeDetector.detect(el);
                const first = hits.find((h) => h.rawValue && h.rawValue.trim());
                if (first?.rawValue) {
                  handleDetected(first.rawValue, first.format);
                  if (cancelled) return;
                }
              } catch {
                // Ignore transient per-frame errors
              }
            }
            rafId = window.requestAnimationFrame(() => {
              void tick();
            });
          };
          rafId = window.requestAnimationFrame(() => {
            void tick();
          });
          return;
        } catch {
          if (!cancelled) {
            setIsStarting(false);
            setStatusMsg(t('scannerPermissionDenied'));
          }
          return;
        }
      }

      // Cross-browser fallback via @zxing/browser (works on iOS Safari, Firefox, etc.)
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ]);
        if (cancelled) return;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.QR_CODE,
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.CODE_93,
          BarcodeFormat.CODABAR,
          BarcodeFormat.ITF,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.DATA_MATRIX,
          BarcodeFormat.PDF_417,
        ]);
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 180,
          delayBetweenScanSuccess: 900,
        });

        const videoEl = videoRef.current;
        if (!videoEl) {
          setIsStarting(false);
          setStatusMsg(t('scannerPermissionDenied'));
          return;
        }

        const controls = await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          videoEl,
          (result) => {
            if (!result || cancelled) return;
            handleDetected(result.getText(), String(result.getBarcodeFormat()));
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        zxingControls = controls;
        const srcObj = videoEl.srcObject as MediaStream | null;
        if (srcObj) {
          activeStream = srcObj;
          streamRef.current = srcObj;
          checkTorchSupport(srcObj);
        }
        setIsStarting(false);
        setStatusMsg(null);
      } catch {
        if (!cancelled) {
          setIsStarting(false);
          setStatusMsg(t('scannerPermissionDenied'));
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      cleanupStream();
    };
  }, [open, facingMode, emitCode, t]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    emitCode(manualCode.trim(), 'manual');
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title || t('scannerModalTitle')}
      description={description || t('scannerModalDesc')}
      size="sm"
      zIndexClassName="z-[110]"
    >
      <div className="space-y-3">
        {/* Camera Viewport */}
        <div className="relative overflow-hidden rounded-xl border border-[var(--tm-hairline-strong)] bg-slate-950">
          <video
            ref={videoRef}
            className="aspect-[4/3] w-full object-cover sm:aspect-video"
            muted
            playsInline
            autoPlay
          />

          {/* Scan Reticle Overlay */}
          {!statusMsg && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-[58%] w-[72%] max-w-[260px]">
                <span className="absolute top-0 left-0 h-5 w-5 rounded-tl-md border-t-2 border-l-2 border-indigo-400" />
                <span className="absolute top-0 right-0 h-5 w-5 rounded-tr-md border-t-2 border-r-2 border-indigo-400" />
                <span className="absolute bottom-0 left-0 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-indigo-400" />
                <span className="absolute right-0 bottom-0 h-5 w-5 rounded-br-md border-r-2 border-b-2 border-indigo-400" />
                <span className="absolute inset-x-2 top-1/2 h-[2px] -translate-y-1/2 animate-pulse rounded-full bg-indigo-400/90 shadow-[0_0_12px_rgba(129,140,248,0.85)]" />
              </div>
            </div>
          )}

          {/* Status / Error Overlay */}
          {statusMsg && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 p-5 text-center text-xs text-slate-200">
              {isStarting ? (
                <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              ) : (
                <Camera className="h-5 w-5 text-slate-400" />
              )}
              <p className="max-w-[260px] leading-relaxed">{statusMsg}</p>
            </div>
          )}

          {/* Quick Camera Controls */}
          {!statusMsg && (
            <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
              {torchSupported && (
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label={t('scannerToggleTorch')}
                  onClick={() => void handleToggleTorch()}
                  className={cn(
                    'h-8 w-8 rounded-md bg-slate-950/70 text-white backdrop-blur-xs hover:bg-slate-950/90',
                    torchOn && 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  )}
                >
                  {torchOn ? (
                    <FlashlightOff className="h-4 w-4" />
                  ) : (
                    <Flashlight className="h-4 w-4" />
                  )}
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="secondary"
                aria-label={t('scannerSwitchCamera')}
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="h-8 w-8 rounded-md bg-slate-950/70 text-white backdrop-blur-xs hover:bg-slate-950/90"
              >
                <SwitchCamera className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {/* Supported Formats Hint + Photo Upload */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('scannerCameraHint')}
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoPick(e)}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={decodingPhoto}
            onClick={() => fileInputRef.current?.click()}
            className="h-7 shrink-0 rounded-md font-normal"
          >
            {decodingPhoto ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageUp className="h-3.5 w-3.5" />
            )}
            <span>{t('scannerPickPhoto')}</span>
          </Button>
        </div>

        {photoError && (
          <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
            {photoError}
          </p>
        )}

        {/* Manual Code Input Fallback */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2 pt-1">
          <AppInput
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            showCount={false}
            placeholder={manualPlaceholder || t('scannerManualPlaceholder')}
            startAdornment={<ScanBarcode className="h-4 w-4" />}
            wrapperClassName="flex-1"
            className="h-9 w-full font-mono text-xs"
          />
          <Button
            type="submit"
            size="md"
            disabled={!manualCode.trim()}
            className="h-9 shrink-0 rounded-md font-normal"
          >
            {submitLabel || t('scannerSubmitBtn')}
          </Button>
        </form>
      </div>
    </ResponsiveModal>
  );
}
