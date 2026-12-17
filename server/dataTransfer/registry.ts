import 'server-only';
import { DATA_FORMATS, type EntitySummary } from './types';
import { attributesAdapter } from './adapters/attributes';
import { categoriesAdapter } from './adapters/categories';
import { customersAdapter } from './adapters/customers';
import { deliveriesAdapter } from './adapters/deliveries';
import { inventoryAdapter } from './adapters/inventory';
import { optionsAdapter } from './adapters/options';
import { ordersAdapter } from './adapters/orders';
import { pagesAdapter } from './adapters/pages';
import { postsAdapter } from './adapters/posts';
import { productsAdapter } from './adapters/products';
import { promotionsAdapter } from './adapters/promotions';
import { suppliersAdapter } from './adapters/suppliers';
import type { EntityAdapter } from './types';

export const ENTITY_ADAPTERS: readonly EntityAdapter[] = [
  productsAdapter,
  ordersAdapter,
  deliveriesAdapter,
  inventoryAdapter,
  attributesAdapter,
  optionsAdapter,
  categoriesAdapter,
  customersAdapter,
  suppliersAdapter,
  pagesAdapter,
  postsAdapter,
  promotionsAdapter,
];

const ADAPTER_BY_KEY = new Map<string, EntityAdapter>(
  ENTITY_ADAPTERS.map((adapter) => [adapter.key, adapter])
);

export const SUPPORTED_FORMATS = DATA_FORMATS;

export function getEntityAdapter(key: string): EntityAdapter | null {
  return ADAPTER_BY_KEY.get(key.trim().toLowerCase()) ?? null;
}

export function listEntitySummaries(): EntitySummary[] {
  return ENTITY_ADAPTERS.map((adapter) => ({
    key: adapter.key,
    module: adapter.module,
    title: adapter.title,
    description: adapter.description,
    fields: adapter.fields,
    formats: SUPPORTED_FORMATS,
  }));
}
