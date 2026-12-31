'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Box, ExternalLink, Loader2, Pause, Play, RotateCcw, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { Button } from '@/components/ui/button';

export interface Model3DPreviewProps {
  url: string;
  posterUrl?: string;
  usdzUrl?: string;
  autoRotate?: boolean;
  cameraControls?: boolean;
  autoPlayAnimation?: boolean;
  className?: string;
}

function isUsdzFile(url: string): boolean {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return clean.endsWith('.usdz');
}

function isWebGLAvailable(): { supported: boolean; isSoftware: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftware: false };
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftware = /swiftshader|llvmpipe|software|mesa/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return { supported: true, isSoftware };
  } catch {
    return { supported: false, isSoftware: false };
  }
}

export default function Model3DPreview({
  url,
  posterUrl,
  usdzUrl,
  autoRotate = false,
  cameraControls = true,
  autoPlayAnimation = false,
  className,
}: Model3DPreviewProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);
  const setSpinRef = useRef<((val: boolean) => void) | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [spinning, setSpinning] = useState(autoRotate);
  const [retryCount, setRetryCount] = useState(0);

  const usdzOnly = isUsdzFile(url);

  useEffect(() => {
    setSpinning(autoRotate);
    setSpinRef.current?.(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    if (!url || usdzOnly) {
      setLoading(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const webgl = isWebGLAvailable();
    if (!webgl.supported) {
      setWebglUnsupported(true);
      setLoading(false);
      return;
    }

    let disposed = false;
    let rafId = 0;
    let cleanupFn: (() => void) | null = null;

    setLoading(true);
    setErrorMsg('');
    setWebglUnsupported(false);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const boot = async () => {
      try {
        const [THREE, { GLTFLoader }, { DRACOLoader }, { OrbitControls }, { RoomEnvironment }] =
          await Promise.all([
            import('three'),
            import('three/examples/jsm/loaders/GLTFLoader.js'),
            import('three/examples/jsm/loaders/DRACOLoader.js'),
            import('three/examples/jsm/controls/OrbitControls.js'),
            import('three/examples/jsm/environments/RoomEnvironment.js'),
          ]);

        if (disposed || !containerRef.current) return;

        const host = containerRef.current;
        const width = Math.max(host.clientWidth, 240);
        const height = Math.max(host.clientHeight, 220);

        const renderer = new THREE.WebGLRenderer({
          antialias: !webgl.isSoftware,
          alpha: true,
          powerPreference: webgl.isSoftware ? 'default' : 'high-performance',
        });
        renderer.setPixelRatio(webgl.isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';

        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        // Studio neutral environment reflections
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTexture;

        // Warm key + cool sky/ground fill
        const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x334155, 0.9);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.4);
        keyLight.position.set(4, 7, 5);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.65);
        rimLight.position.set(-4, 3, -5);
        scene.add(rimLight);

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 500);
        camera.position.set(2.4, 1.8, 3.2);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = !webgl.isSoftware;
        controls.dampingFactor = 0.08;
        controls.enabled = cameraControls;
        controls.autoRotate = Boolean(autoRotate && !prefersReducedMotion);
        controls.autoRotateSpeed = 1.4;

        let defaultCamPos = new THREE.Vector3(2.4, 1.8, 3.2);
        let defaultTarget = new THREE.Vector3(0, 0, 0);
        let mixer: InstanceType<typeof THREE.AnimationMixer> | null = null;
        let loadedRoot: InstanceType<typeof THREE.Object3D> | null = null;
        const clock = new THREE.Clock();

        let needsRender = true;
        let lastRenderAt = 0;

        const requestRender = () => {
          needsRender = true;
          if (!rafId && !disposed) {
            rafId = window.requestAnimationFrame(tick);
          }
        };

        const tick = (now: number) => {
          rafId = 0;
          if (disposed) return;

          const minFrameInterval = webgl.isSoftware ? 60 : 16;
          if (now - lastRenderAt < minFrameInterval) {
            rafId = window.requestAnimationFrame(tick);
            return;
          }

          const delta = Math.min(clock.getDelta(), 0.05);
          let keepAnimating = false;

          if (mixer) {
            mixer.update(delta);
            keepAnimating = true;
          }
          if (controls.autoRotate && !prefersReducedMotion) {
            keepAnimating = true;
          }
          const moved = controls.update();
          if (moved || needsRender || keepAnimating) {
            renderer.render(scene, camera);
            lastRenderAt = now;
            needsRender = false;
          }
          if (keepAnimating || moved) {
            rafId = window.requestAnimationFrame(tick);
          }
        };

        const onControlChange = () => requestRender();
        controls.addEventListener('change', onControlChange);

        resetViewRef.current = () => {
          camera.position.copy(defaultCamPos);
          controls.target.copy(defaultTarget);
          controls.update();
          requestRender();
        };

        setSpinRef.current = (enabled: boolean) => {
          controls.autoRotate = Boolean(enabled && !prefersReducedMotion);
          requestRender();
        };

        const ro = new ResizeObserver((entries) => {
          const entry = entries[0];
          if (!entry || disposed) return;
          const w = Math.max(Math.floor(entry.contentRect.width), 200);
          const h = Math.max(Math.floor(entry.contentRect.height), 180);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          requestRender();
        });
        ro.observe(host);

        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath(
          'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
        );
        const loader = new GLTFLoader();
        loader.setCrossOrigin('anonymous');
        loader.setDRACOLoader(dracoLoader);

        loader.load(
          url,
          (gltf) => {
            if (disposed) return;
            loadedRoot = gltf.scene;
            scene.add(loadedRoot);

            // Center & fit camera to bounding box
            const box = new THREE.Box3().setFromObject(loadedRoot);
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            box.getSize(size);
            box.getCenter(center);

            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const scale = 2.0 / maxDim;
            loadedRoot.scale.setScalar(scale);
            loadedRoot.position.sub(center.multiplyScalar(scale));

            // Recompute fitted bounds
            const fittedBox = new THREE.Box3().setFromObject(loadedRoot);
            const fittedSize = new THREE.Vector3();
            const fittedCenter = new THREE.Vector3();
            fittedBox.getSize(fittedSize);
            fittedBox.getCenter(fittedCenter);

            const radius = Math.max(fittedSize.length() * 0.5, 0.5);
            const fovRad = (camera.fov * Math.PI) / 180;
            const distance = (radius / Math.sin(fovRad / 2)) * 1.15;

            defaultTarget = fittedCenter.clone();
            defaultCamPos = new THREE.Vector3(
              fittedCenter.x + distance * 0.55,
              fittedCenter.y + distance * 0.35,
              fittedCenter.z + distance * 0.85
            );
            camera.near = Math.max(0.01, distance / 100);
            camera.far = Math.max(100, distance * 20);
            camera.updateProjectionMatrix();
            camera.position.copy(defaultCamPos);
            controls.target.copy(defaultTarget);
            controls.minDistance = radius * 0.4;
            controls.maxDistance = radius * 8;
            controls.update();

            if (autoPlayAnimation && !prefersReducedMotion && gltf.animations?.length > 0) {
              mixer = new THREE.AnimationMixer(loadedRoot);
              gltf.animations.forEach((clip) => {
                mixer?.clipAction(clip).play();
              });
            }

            setLoading(false);
            requestRender();
          },
          undefined,
          () => {
            if (disposed) return;
            setErrorMsg(t('model3dLoadFailed'));
            setLoading(false);
          }
        );

        cleanupFn = () => {
          ro.disconnect();
          controls.removeEventListener('change', onControlChange);
          controls.dispose();
          if (mixer) {
            mixer.stopAllAction();
          }
          if (loadedRoot) {
            loadedRoot.traverse((obj) => {
              const mesh = obj as {
                geometry?: { dispose: () => void };
                material?:
                  | { dispose: () => void; [k: string]: unknown }
                  | Array<{ dispose: () => void; [k: string]: unknown }>;
              };
              if (mesh.geometry) mesh.geometry.dispose();
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : mesh.material
                  ? [mesh.material]
                  : [];
              for (const mat of mats) {
                for (const val of Object.values(mat)) {
                  if (val && typeof val === 'object' && 'isTexture' in val && 'dispose' in val) {
                    (val as unknown as { dispose: () => void }).dispose();
                  }
                }
                mat.dispose();
              }
            });
          }
          dracoLoader.dispose();
          envTexture.dispose();
          pmrem.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === host) {
            host.removeChild(renderer.domElement);
          }
        };
      } catch {
        if (!disposed) {
          setErrorMsg(t('model3dLoadFailed'));
          setLoading(false);
        }
      }
    };

    void boot();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      resetViewRef.current = null;
      setSpinRef.current = null;
      cleanupFn?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, usdzOnly, cameraControls, autoPlayAnimation, retryCount]);

  const toggleSpin = () => {
    const next = !spinning;
    setSpinning(next);
    setSpinRef.current?.(next);
  };

  if (usdzOnly) {
    return (
      <div
        className={cn(
          'relative flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 p-4 text-center dark:bg-[#0e1118]',
          className
        )}
      >
        <Box className="h-7 w-7 text-indigo-500" />
        <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
          {t('model3dUsdzNoticeTitle')}
        </p>
        <p className="max-w-xs text-[11px] text-slate-500 dark:text-slate-400">
          {t('model3dUsdzNoticeDesc')}
        </p>
        <a
          href={url}
          rel="ar"
          target="_blank"
          className="mt-1 inline-flex h-7 items-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 text-xs font-normal text-slate-700 hover:bg-slate-50 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{t('model3dOpenUsdz')}</span>
        </a>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-gradient-to-b from-slate-100 to-slate-200/70 dark:from-[#121622] dark:to-[#0b0e16]',
        className
      )}
    >
      {/* WebGL Canvas Host */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Poster Fallback when loading, error, or WebGL unavailable */}
      {(loading || errorMsg || webglUnsupported) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-100/90 p-4 text-center dark:bg-[#0d1017]/90">
          {posterUrl && (
            <div className="absolute inset-0 opacity-30">
              <SmartImage
                src={posterUrl}
                alt="3D model poster"
                preset="preview"
                fit="contain"
                containerClassName="h-full w-full"
              />
            </div>
          )}
          <div className="relative z-10 flex flex-col items-center gap-2">
            {loading ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {t('model3dLoading')}
                </span>
              </>
            ) : (
              <>
                <TriangleAlert className="h-5 w-5 text-amber-500" />
                <span className="max-w-xs text-xs font-medium text-slate-800 dark:text-slate-100">
                  {webglUnsupported ? t('model3dWebglUnsupported') : errorMsg}
                </span>
                {!webglUnsupported && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="h-7 rounded-md font-normal"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t('retry')}</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Minimal non-blurred viewport controls */}
      {!loading && !errorMsg && !webglUnsupported && (
        <div className="absolute right-2 bottom-2 left-2 flex items-center justify-between gap-2 pointer-events-none">
          <span className="pointer-events-auto inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2 py-1 font-mono text-[10px] text-slate-100">
            <Box className="h-3 w-3 text-indigo-300" />
            <span>3D · {t('model3dDragHint')}</span>
          </span>
          <div className="pointer-events-auto flex items-center gap-1">
            {usdzUrl && (
              <a
                href={usdzUrl}
                rel="ar"
                target="_blank"
                className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-900/75 px-2 text-[11px] font-normal text-slate-100 hover:bg-slate-900"
              >
                <ExternalLink className="h-3 w-3" />
                <span>AR USDZ</span>
              </a>
            )}
            <button
              type="button"
              onClick={toggleSpin}
              title={spinning ? t('model3dPauseSpin') : t('model3dAutoRotate')}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900/75 text-slate-100 hover:bg-slate-900"
            >
              {spinning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => resetViewRef.current?.()}
              title={t('model3dResetView')}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900/75 text-slate-100 hover:bg-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
