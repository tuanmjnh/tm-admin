import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { extractLocalizedString } from '@/server/db/legacyCompat';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export const ALL_ROLE_MODULES = [
  'orders',
  'shipping',
  'pos',
  'products',
  'inventory',
  'customers',
  'promotions',
  'purchasing',
  'finance',
  'staff',
  'content',
  'audit',
  'data',
  'workspace_settings',
  'settings',
] as const;

export const ALL_ROLE_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'export',
];

export interface RoleDoc {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  memberCount: number;
  permissions: Map<string, string[]>;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<RoleDoc>(
  {
    code: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    isSystem: { type: Boolean, default: false },
    memberCount: { type: Number, default: 0, min: 0 },
    permissions: { type: Map, of: [String], default: {} },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'roles',
  }
);

export function getRoleModel(conn: Connection): Model<RoleDoc> {
  return (conn.models.Role as Model<RoleDoc>) || conn.model<RoleDoc>('Role', roleSchema);
}

const FULL_ACCESS_ROLE_CODES = new Set([
  'root',
  'super_root',
  'superadmin',
  'super_admin',
  'admin',
  'administrator',
]);

export function buildFullPermissionsMatrix(): Record<string, PermissionAction[]> {
  const out: Record<string, PermissionAction[]> = {};
  for (const mod of ALL_ROLE_MODULES) {
    out[mod] = [...ALL_ROLE_ACTIONS];
  }
  return out;
}

function mapPermissionsToRecord(
  input: Map<string, string[]> | Record<string, string[]> | undefined
): Record<string, PermissionAction[]> {
  const out: Record<string, PermissionAction[]> = {};
  if (!input) return out;
  const entries = input instanceof Map ? Array.from(input.entries()) : Object.entries(input);
  for (const [k, v] of entries) {
    if (!Array.isArray(v)) continue;
    const valid = v.filter((a): a is PermissionAction =>
      ALL_ROLE_ACTIONS.includes(a as PermissionAction)
    );
    if (valid.length > 0) {
      out[k] = Array.from(new Set(valid));
    }
  }
  return out;
}

function addActions(
  target: Record<string, Set<PermissionAction>>,
  mod: string,
  actions: PermissionAction[]
): void {
  if (!target[mod]) target[mod] = new Set<PermissionAction>();
  for (const action of actions) {
    target[mod].add(action);
  }
}

/**
 * Compatibility bridge converting legacy nuxt4-cms `allowedRoutes` (system_routes paths)
 * and role metadata into TM-Admin module/action permissions without mutating legacy documents.
 */
export function derivePermissionsFromLegacyRole(
  raw: Record<string, unknown>,
  routeInfoById?: Map<string, { path: string; method?: string; code?: string }>
): Record<string, PermissionAction[]> {
  const codeLower = String(raw.code ?? '').trim().toLowerCase();

  // Explicit TM-Admin permissions matrix always takes priority when non-empty
  const explicit = mapPermissionsToRecord(
    raw.permissions as Map<string, string[]> | Record<string, string[]> | undefined
  );
  if (Object.keys(explicit).length > 0) {
    return explicit;
  }

  // Root / Admin system roles always receive full module permissions
  if (FULL_ACCESS_ROLE_CODES.has(codeLower)) {
    return buildFullPermissionsMatrix();
  }

  const acc: Record<string, Set<PermissionAction>> = {};
  const allowedRoutes = Array.isArray(raw.allowedRoutes) ? raw.allowedRoutes : [];

  if (allowedRoutes.length > 0 && routeInfoById && routeInfoById.size > 0) {
    for (const ref of allowedRoutes) {
      const refStr = typeof ref === 'string' ? ref : String(ref ?? '');
      const route = routeInfoById.get(refStr);
      const token = `${route?.path ?? ''} ${route?.code ?? ''}`.toLowerCase();
      if (!token.trim()) continue;

      const method = (route?.method ?? '').toUpperCase();
      const inferredActions: PermissionAction[] =
        method === 'GET'
          ? ['view']
          : method === 'POST'
            ? ['view', 'create']
            : method === 'PUT' || method === 'PATCH'
              ? ['view', 'edit']
              : method === 'DELETE'
                ? ['view', 'delete']
                : ['view', 'create', 'edit'];

      if (/product|item|catalog|brand|attribute/.test(token)) {
        addActions(acc, 'products', inferredActions);
      }
      if (/order|quotation|sale|commerce|cart|checkout/.test(token)) {
        addActions(acc, 'orders', inferredActions);
      }
      if (/ship|carrier|delivery|logistics|webhook/.test(token)) {
        addActions(acc, 'shipping', inferredActions);
      }
      if (/pos|cashier|counter/.test(token)) {
        addActions(acc, 'pos', ['view', 'create']);
      }
      if (/inventory|warehouse|stock/.test(token)) {
        addActions(acc, 'inventory', inferredActions);
      }
      if (/customer|crm|segment|lead|inquir/.test(token)) {
        addActions(acc, 'customers', inferredActions);
      }
      if (/promotion|voucher|coupon|discount|campaign/.test(token)) {
        addActions(acc, 'promotions', inferredActions);
      }
      if (/purchas|supplier|vendor|po/.test(token)) {
        addActions(acc, 'purchasing', inferredActions);
      }
      if (/finance|transaction|debt|payment|cashbook|accounting/.test(token)) {
        addActions(acc, 'finance', inferredActions);
      }
      if (/hr|staff|employee|payroll|attendance|salary|role|user/.test(token)) {
        addActions(acc, 'staff', inferredActions);
      }
      if (/content|post|article|news|page|category|menu|media|banner|redirect/.test(token)) {
        addActions(acc, 'content', inferredActions);
      }
      if (/audit|log|activity/.test(token)) {
        addActions(acc, 'audit', ['view', 'create']);
      }
      if (/setting|config|company|system|provider|language/.test(token)) {
        addActions(acc, 'workspace_settings', ['view']);
        addActions(acc, 'settings', inferredActions);
      }
    }
  }

  // Fallback mapping by legacy role code / domain types when allowedRoutes has no mapped entries
  if (Object.keys(acc).length === 0) {
    if (codeLower.includes('manager') || codeLower === 'director') {
      for (const mod of ALL_ROLE_MODULES) {
        if (mod === 'settings') {
          addActions(acc, mod, ['view']);
        } else {
          addActions(acc, mod, ['view', 'create', 'edit', 'export']);
        }
      }
    } else if (codeLower.includes('sale') || codeLower.includes('cashier') || codeLower.includes('pos')) {
      addActions(acc, 'orders', ['view', 'create', 'edit', 'export']);
      addActions(acc, 'pos', ['view', 'create']);
      addActions(acc, 'products', ['view']);
      addActions(acc, 'customers', ['view', 'create', 'edit']);
      addActions(acc, 'promotions', ['view']);
      addActions(acc, 'workspace_settings', ['view']);
    } else if (codeLower.includes('warehouse') || codeLower.includes('inventory') || codeLower.includes('stock')) {
      addActions(acc, 'products', ['view', 'edit']);
      addActions(acc, 'inventory', ['view', 'create', 'edit', 'export']);
      addActions(acc, 'purchasing', ['view', 'create', 'edit']);
      addActions(acc, 'orders', ['view', 'edit']);
      addActions(acc, 'workspace_settings', ['view']);
    } else if (codeLower.includes('account') || codeLower.includes('finance')) {
      addActions(acc, 'finance', ['view', 'create', 'edit', 'export']);
      addActions(acc, 'orders', ['view', 'export']);
      addActions(acc, 'purchasing', ['view', 'export']);
      addActions(acc, 'customers', ['view']);
      addActions(acc, 'workspace_settings', ['view']);
    } else if (codeLower.includes('content') || codeLower.includes('editor') || codeLower.includes('marketing') || codeLower.includes('seo')) {
      addActions(acc, 'content', ['view', 'create', 'edit', 'delete']);
      addActions(acc, 'products', ['view', 'edit']);
      addActions(acc, 'promotions', ['view', 'create', 'edit']);
      addActions(acc, 'workspace_settings', ['view']);
    } else if (codeLower.includes('hr')) {
      addActions(acc, 'staff', ['view', 'create', 'edit', 'export']);
      addActions(acc, 'workspace_settings', ['view']);
    } else if (codeLower === 'staff' || codeLower === 'operator' || codeLower === 'employee') {
      addActions(acc, 'orders', ['view', 'create', 'edit']);
      addActions(acc, 'pos', ['view', 'create']);
      addActions(acc, 'products', ['view', 'create', 'edit']);
      addActions(acc, 'inventory', ['view', 'create']);
      addActions(acc, 'customers', ['view', 'create', 'edit']);
      addActions(acc, 'content', ['view', 'create', 'edit']);
      addActions(acc, 'workspace_settings', ['view']);
    }
  }

  const out: Record<string, PermissionAction[]> = {};
  for (const [mod, set] of Object.entries(acc)) {
    if (set.size > 0) {
      out[mod] = Array.from(set);
    }
  }
  return out;
}

export function serializeRole(
  doc: RoleDoc & { _id: { toString: () => string } },
  routeInfoById?: Map<string, { path: string; method?: string; code?: string }>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const code = String(raw.code ?? 'ROLE');
  const codeUpper = code.toUpperCase();
  const name =
    (typeof raw.name === 'string' && raw.name.trim()) ||
    extractLocalizedString(raw.title) ||
    code;
  const description = extractLocalizedString(raw.description);

  return {
    id: doc._id.toString(),
    code,
    name,
    description,
    isSystem: Boolean(raw.isSystem ?? (codeUpper === 'ROOT' || codeUpper === 'ADMIN')),
    memberCount: Number(raw.memberCount ?? 0) || 0,
    permissions: derivePermissionsFromLegacyRole(raw, routeInfoById),
  };
}

export async function loadSystemRouteLookup(
  conn: Connection
): Promise<Map<string, { path: string; method?: string; code?: string }>> {
  const map = new Map<string, { path: string; method?: string; code?: string }>();
  if (!conn.db) return map;
  try {
    const routes = await conn.db
      .collection('system_routes')
      .find({}, { projection: { path: 1, method: 1, code: 1, name: 1 } })
      .toArray();
    for (const r of routes) {
      map.set(String(r._id), {
        path: typeof r.path === 'string' ? r.path : '',
        method: typeof r.method === 'string' ? r.method : '',
        code: typeof r.code === 'string' ? r.code : typeof r.name === 'string' ? r.name : '',
      });
    }
  } catch {
    // system_routes may not exist in fresh databases
  }
  return map;
}
