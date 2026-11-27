'use client';

import React, { createContext, useContext } from 'react';
import {
  DEFAULT_BRAND_ASSETS,
  DEFAULT_BRAND_META,
  type TenantBrandingDTO,
} from '@/lib/brandKit';

const DEFAULT_CONTEXT: TenantBrandingDTO = {
  tenantCode: 'default',
  isFallbackTenant: true,
  brand: DEFAULT_BRAND_META,
  assets: DEFAULT_BRAND_ASSETS,
};

const BrandContext = createContext<TenantBrandingDTO>(DEFAULT_CONTEXT);

export function BrandProvider({
  branding,
  children,
}: {
  branding?: TenantBrandingDTO;
  children: React.ReactNode;
}) {
  return (
    <BrandContext.Provider value={branding ?? DEFAULT_CONTEXT}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand(): TenantBrandingDTO {
  return useContext(BrandContext);
}
