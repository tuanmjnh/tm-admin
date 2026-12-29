'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import type { PageAction } from './types';

interface MobileActionLayout {
  inline: PageAction[];
  overflow: PageAction[];
}

export function mobileActionLayout(actions: PageAction[], maxInline = 3): MobileActionLayout {
  const inline: PageAction[] = [];
  const overflow: PageAction[] = [];

  for (const action of actions) {
    if (action.primary && inline.length < maxInline) {
      inline.push(action);
    } else {
      overflow.push(action);
    }
  }

  return { inline, overflow };
}

function getActionsSignature(list: PageAction[]): string {
  return list
    .map(
      (a) =>
        `${a.id}:${a.label}:${Boolean(a.disabled)}:${Boolean(a.loading)}:${Boolean(a.primary)}:${a.tone ?? ''}`
    )
    .join('|');
}

export interface PageHeaderMeta {
  title: string;
  subtitle?: string;
}

export const MOBILE_CUSTOM_FOOTER_SLOT_ID = 'tm-mobile-custom-footer-slot';

interface MobileBarContextValue {
  actions: PageAction[];
  setActions: (actions: PageAction[]) => void;
  pageMeta: PageHeaderMeta | null;
  setPageMeta: (meta: PageHeaderMeta | null) => void;
  hasCustomFooter: boolean;
  registerCustomFooter: () => () => void;
}

const MobileBarContext = createContext<MobileBarContextValue | null>(null);

export function MobileBarProvider({ children }: { children: React.ReactNode }) {
  const [actions, setActionsState] = useState<PageAction[]>([]);
  const [pageMeta, setPageMetaState] = useState<PageHeaderMeta | null>(null);
  const [customFooterCount, setCustomFooterCount] = useState(0);

  const setActions = useCallback((next: PageAction[]) => {
    setActionsState((prev) => {
      if (getActionsSignature(prev) === getActionsSignature(next)) {
        return prev;
      }
      return next;
    });
  }, []);

  const setPageMeta = useCallback((next: PageHeaderMeta | null) => {
    setPageMetaState((prev) => {
      if (prev?.title === next?.title && prev?.subtitle === next?.subtitle) {
        return prev;
      }
      return next;
    });
  }, []);

  const registerCustomFooter = useCallback(() => {
    setCustomFooterCount((c) => c + 1);
    return () => {
      setCustomFooterCount((c) => Math.max(0, c - 1));
    };
  }, []);

  return (
    <MobileBarContext.Provider
      value={{
        actions,
        setActions,
        pageMeta,
        setPageMeta,
        hasCustomFooter: customFooterCount > 0,
        registerCustomFooter,
      }}
    >
      {children}
    </MobileBarContext.Provider>
  );
}

export function useMobileBar() {
  const ctx = useContext(MobileBarContext);
  if (!ctx) {
    throw new Error('useMobileBar must be used inside MobileBarProvider');
  }
  return ctx;
}

export function useOptionalMobileBar() {
  return useContext(MobileBarContext);
}
