'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import type { PageAction } from './types';

interface MobileActionLayout {
  inline: PageAction[];
  overflow: PageAction[];
}

/**
 * Ported directly from @tuanmjnh/tm-ui `mobileActionLayout(actions, maxInline = 3)`.
 * Only primary actions render as inline buttons on mobile bottom bar; everything
 * else moves into the overflow sheet so pages define actions once.
 */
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

interface MobileBarContextValue {
  actions: PageAction[];
  setActions: (actions: PageAction[]) => void;
}

const MobileBarContext = createContext<MobileBarContextValue | null>(null);

export function MobileBarProvider({ children }: { children: React.ReactNode }) {
  const [actions, setActionsState] = useState<PageAction[]>([]);

  const setActions = useCallback((next: PageAction[]) => {
    setActionsState(next);
  }, []);

  return (
    <MobileBarContext.Provider value={{ actions, setActions }}>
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
