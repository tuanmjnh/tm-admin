/**
 * Standalone Automated Unit & Security Test Suite (`tm-admin` — Phase A5-T1 / F-05).
 *
 * Runs with zero external database and zero running Next.js server required:
 *   npm test   (or `node --test scripts/test-unit.mjs`)
 *
 * Covers:
 * - Password hashing (scrypt + timingSafeEqual + dummyVerifyPassword)
 * - Standalone session lifecycle (sign, verify, tamper, expire, persistent revoke, fail-closed)
 * - Full login -> refresh rotation -> inactive/DB-failure fail-closed -> logout + observability
 * - RBAC & F-09 requireAdminUser + CSRF cross-origin cookie mutation guard
 * - Tenant-scoped Module Registry (D4 = B, locked core modules, 403 MODULE_DISABLED)
 * - Provider secret AES-256-GCM v1 -> v2 key rotation (S-06) + masking
 * - Inventory non-negative stock & order idempotency / integer VND arithmetic invariants
 * - Phase A3 shared contract guards (@tuanmjnh/tm-admin-contracts@0.2.1 & @tuanmjnh/tm-core@0.6.1)
 * - Shared MongoDB data contracts parity (@tuanmjnh/tm-data-contracts@0.1.1), menu tree safety & OrderSiteCompatDoc interop
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import crypto from 'node:crypto';
import ts from 'typescript';
import {
  assertNoPrivatePublicFields,
  buildPublicMenuTree,
  FORBIDDEN_PUBLIC_FIELDS,
  PublicBootstrapResponseSchema,
} from '@tuanmjnh/tm-admin-contracts/public/v1';
import {
  calculateOrderLineTotal,
  clampPagination,
  normalizePhoneDigits,
  normalizeRedirectFromPath,
  resolveLocalized,
  sanitizePublicHref,
} from '@tuanmjnh/tm-core';
import { redactMongoUriCredentials } from '@tuanmjnh/tm-mongo';
import { COLLECTION_REGISTRY } from '@tuanmjnh/tm-data-contracts/registry';
import {
  CompanyDocSchema,
  LanguageDocSchema,
  SystemConfigDocSchema,
} from '@tuanmjnh/tm-data-contracts/config';
import {
  MenuGroupDocSchema,
  MenuItemDocSchema,
} from '@tuanmjnh/tm-data-contracts/navigation';
import {
  CategoryDocSchema,
  ProductDocSchema,
} from '@tuanmjnh/tm-data-contracts/catalog';
import {
  ContentRedirectDocSchema,
  PostDocSchema,
  StaticPageDocSchema,
} from '@tuanmjnh/tm-data-contracts/content';
import {
  DATA_CONTRACT_SCHEMA_VERSION,
  MEDIA_PRIVATE_FIELDS,
  MediaAssetDocSchema,
  MediaAssetUsageDocSchema,
} from '@tuanmjnh/tm-data-contracts';
import {
  InquiryDocSchema,
  ORDER_PRIVATE_FIELDS,
  OrderAdminDocSchema,
  OrderSiteCompatDocSchema,
  OrderTypeSchema,
  PromotionDocSchema,
} from '@tuanmjnh/tm-data-contracts/commerce';

const ROOT_DIR = process.cwd();

/**
 * Lightweight isolated CommonJS loader for TypeScript server modules with controllable stubs.
 */
function createTsHarness(stubs = {}) {
  const compiledCache = new Map();
  const origLoad = Module._load;

  function compileRel(relPath) {
    const full = path.join(ROOT_DIR, relPath);
    if (compiledCache.has(full)) return compiledCache.get(full);
    const src = fs.readFileSync(full, 'utf8');
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const m = new Module(full, undefined);
    m.filename = full;
    m.paths = Module._nodeModulePaths(path.dirname(full));
    compiledCache.set(full, m.exports);
    m._compile(out, full);
    compiledCache.set(full, m.exports);
    return m.exports;
  }

  function withStubs(fn) {
    Module._load = function patchedLoad(request, parent, isMain) {
      if (request === 'server-only') return {};
      if (Object.prototype.hasOwnProperty.call(stubs, request)) {
        return stubs[request];
      }
      if (request.startsWith('@/')) {
        const rel = `${request.slice(2)}.ts`;
        if (fs.existsSync(path.join(ROOT_DIR, rel))) {
          return compileRel(rel);
        }
      }
      if ((request.startsWith('./') || request.startsWith('../')) && parent?.filename) {
        const resolved = path.resolve(path.dirname(parent.filename), `${request}.ts`);
        if (fs.existsSync(resolved)) {
          return compileRel(path.relative(ROOT_DIR, resolved));
        }
      }
      return origLoad.call(this, request, parent, isMain);
    };
    try {
      return fn(compileRel);
    } finally {
      Module._load = origLoad;
    }
  }

  return { withStubs, compileRel };
}

function makeFakeNextServer() {
  return {
    NextResponse: {
      json(body, init = {}) {
        const headerMap = new Map(
          Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)])
        );
        const cookieStore = new Map();
        return {
          status: init.status || 200,
          body,
          headers: {
            get: (k) => headerMap.get(k.toLowerCase()) ?? null,
            set: (k, v) => headerMap.set(k.toLowerCase(), String(v)),
          },
          cookies: {
            set: (name, value, opts) => cookieStore.set(name, { value, opts }),
            get: (name) => cookieStore.get(name),
            all: () => cookieStore,
          },
        };
      },
    },
  };
}

function makeFakeRequest({ method = 'GET', headers = {}, cookies = {}, body = null, query = '' } = {}) {
  const hMap = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const cMap = new Map(Object.entries(cookies).map(([k, v]) => [k, { value: String(v) }]));
  return {
    method,
    headers: { get: (k) => hMap.get(k.toLowerCase()) ?? null },
    cookies: { get: (k) => cMap.get(k) },
    nextUrl: { protocol: 'http:', searchParams: new URLSearchParams(query) },
    json: async () => body,
  };
}

test('Auth: scrypt password hashing verifies valid passwords and rejects wrong or malformed hashes', async () => {
  const harness = createTsHarness();
  const pw = harness.withStubs((load) => load('server/auth/password.ts'));

  const hash = await pw.hashPassword('StrongPass!2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await pw.verifyPassword('StrongPass!2026', hash), true);
  assert.equal(await pw.verifyPassword('WrongPass!2026', hash), false);
  assert.equal(await pw.verifyPassword('StrongPass!2026', 'invalid-format'), false);
  await pw.dummyVerifyPassword('timing-check');
});

test('Auth: session signing, verification, tamper rejection, persistent revocation, and production fail-closed', async () => {
  const revokedInDb = new Map();
  let dbMode = 'connected'; // 'connected' | 'null' | 'throw'

  const harness = createTsHarness({
    '@/server/db/mongodb': {
      getMongoConnection: async () => (dbMode === 'null' ? null : { mock: true }),
    },
    '@/server/models/RevokedSession': {
      getRevokedSessionModel: () => ({
        findOne: ({ jti }) => ({
          select: () => ({
            lean: async () => {
              if (dbMode === 'throw') throw new Error('Mongo timeout');
              return revokedInDb.get(jti) ?? null;
            },
          }),
        }),
        updateOne: async ({ jti }, update) => {
          revokedInDb.set(jti, update.$setOnInsert);
        },
      }),
    },
  });

  const prevEnvSecret = process.env.AUTH_SESSION_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;

  try {
    process.env.AUTH_SESSION_SECRET = 'unit-test-session-secret-with-at-least-32-chars-01';
    process.env.NODE_ENV = 'production';
    global.__tmRevokedJtis = new Map();

    const session = harness.withStubs((load) => load('server/auth/session.ts'));
    const user = {
      id: '660000000000000000000001',
      email: 'root@tm-admin.test',
      username: 'root',
      displayName: 'Root Tester',
      role: 'root',
      roleCodes: ['root'],
      linkedEntityCode: '',
      provider: 'local',
    };

    const signed = session.signSessionToken(user);
    assert.ok(signed.token.includes('.'));

    const ok = await session.verifySessionTokenVerified(signed.token);
    assert.ok(ok);
    assert.equal(ok.user.email, 'root@tm-admin.test');

    // Tampered token must be rejected
    const [payloadPart, sigPart] = signed.token.split('.');
    const tamperedSig = `${sigPart.slice(0, -1)}${sigPart.endsWith('a') ? 'b' : 'a'}`;
    assert.equal(session.verifySessionToken(`${payloadPart}.${tamperedSig}`), null);

    // Fail-closed when MongoDB is unreachable or query throws
    dbMode = 'null';
    assert.equal(await session.isJtiRevokedPersistent(ok.jti), true);
    assert.equal(await session.verifySessionTokenVerified(signed.token), null);

    dbMode = 'throw';
    assert.equal(await session.isJtiRevokedPersistent(ok.jti), true);
    assert.equal(await session.verifySessionTokenVerified(signed.token), null);

    // Persistent revocation
    dbMode = 'connected';
    await session.revokeSessionTokenPersistent(signed.token, user.email, 'unit_test');
    assert.equal(await session.verifySessionTokenVerified(signed.token), null);
    assert.ok(revokedInDb.has(ok.jti));

    // Production must throw when AUTH_SESSION_SECRET is missing or < 32 chars
    process.env.AUTH_SESSION_SECRET = 'too-short';
    assert.throws(() => session.signSessionToken(user), /AUTH_SESSION_SECRET/);
    delete process.env.AUTH_SESSION_SECRET;
    assert.throws(() => session.signSessionToken(user), /AUTH_SESSION_SECRET/);
  } finally {
    if (prevEnvSecret === undefined) delete process.env.AUTH_SESSION_SECRET;
    else process.env.AUTH_SESSION_SECRET = prevEnvSecret;
    process.env.NODE_ENV = prevNodeEnv;
    global.__tmRevokedJtis = new Map();
  }
});

test('Auth lifecycle: full login -> refresh rotation -> fail-closed DB error -> logout + observability metrics', async () => {
  const prevSecret = process.env.AUTH_SESSION_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.AUTH_SESSION_SECRET = 'unit-test-lifecycle-secret-key-32-characters-long';
  process.env.NODE_ENV = 'test';
  global.__tmRevokedJtis = new Map();
  global.__tmAuthMetrics = undefined;
  global.__tmRateLimitStore = new Map();

  const revokedInDb = new Map();
  let accountRecord = null;
  let accountLookupShouldThrow = false;

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/auth/bootstrap': { ensureEnvBootstrapAccounts: async () => undefined },
    '@/server/db/mongodb': { getMongoConnection: async () => ({ mock: true }) },
    '@/server/policies/permissions': {
      getHomeRouteForRole: (r) => (r === 'customer' ? '/portal' : r === 'supplier' ? '/supplier' : '/'),
      resolveUserPermissions: async () => ({ dashboard: ['view'], settings: ['view', 'edit'] }),
      canUserPerform: async () => true,
      invalidateRbacCache: () => {},
    },
    '@/server/models/RevokedSession': {
      getRevokedSessionModel: () => ({
        findOne: ({ jti }) => ({
          select: () => ({ lean: async () => revokedInDb.get(jti) ?? null }),
        }),
        updateOne: async ({ jti }, update) => {
          revokedInDb.set(jti, update.$setOnInsert);
        },
      }),
    },
    '@/server/models/UserSession': {
      getUserSessionModel: () => ({
        create: async (doc) => doc,
      }),
    },
    '@/server/models/Account': {
      getAccountModel: () => ({
        findOne: ({ $or }) => ({
          lean: async () => {
            if (!accountRecord) return null;
            const match = $or.some(
              (cond) =>
                (cond.email && cond.email === accountRecord.email) ||
                (cond.username && cond.username === accountRecord.username)
            );
            return match ? accountRecord : null;
          },
        }),
        findById: (id) => ({
          select: () => ({
            lean: async () => {
              if (accountLookupShouldThrow) throw new Error('Transient Mongo failure');
              return accountRecord && accountRecord._id.toString() === id ? accountRecord : null;
            },
          }),
        }),
        updateOne: async () => ({ acknowledged: true }),
      }),
    },
  });

  try {
    const { pw, loginRoute, refreshRoute, logoutRoute, logger } = harness.withStubs((load) => ({
      pw: load('server/auth/password.ts'),
      loginRoute: load('app/api/auth/login/route.ts'),
      refreshRoute: load('app/api/auth/refresh/route.ts'),
      logoutRoute: load('app/api/auth/logout/route.ts'),
      logger: load('server/observability/logger.ts'),
    }));

    const passwordHash = await pw.hashPassword('AdminSecret#2026');
    accountRecord = {
      _id: { toString: () => '660000000000000000000099' },
      email: 'admin@tm-admin.test',
      username: 'admin_test',
      displayName: 'Admin Tester',
      passwordHash,
      role: 'admin',
      roleCodes: ['admin'],
      linkedEntityCode: '',
      active: true,
    };

    // 1. Invalid password -> 401
    const badRes = await loginRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { identifier: 'admin@tm-admin.test', password: 'WrongPassword' },
      })
    );
    assert.equal(badRes.status, 401);

    // 2. Valid login -> 200 + HttpOnly cookie + token + correlation ID
    const loginRes = await loginRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1', 'x-request-id': 'req-login-001' },
        body: { identifier: 'admin_test', password: 'AdminSecret#2026' },
      })
    );
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.ok, true);
    assert.equal(loginRes.body.homeRoute, '/');
    assert.equal(loginRes.headers.get('x-request-id'), 'req-login-001');
    assert.ok(loginRes.cookies.get('tm_admin_session')?.opts?.httpOnly === true);
    const firstToken = loginRes.body.token;
    assert.ok(firstToken);

    // 3. Refresh fails closed (503) if MongoDB account check throws
    accountLookupShouldThrow = true;
    const failedRefresh = await refreshRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: {
          authorization: `Bearer ${firstToken}`,
          'x-forwarded-for': '10.0.0.1',
        },
      })
    );
    assert.equal(failedRefresh.status, 503);
    accountLookupShouldThrow = false;

    // 4. Refresh succeeds -> rotates token and revokes first token
    const refreshRes = await refreshRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: {
          authorization: `Bearer ${firstToken}`,
          'x-forwarded-for': '10.0.0.1',
        },
      })
    );
    assert.equal(refreshRes.status, 200);
    const secondToken = refreshRes.body.token;
    assert.notEqual(secondToken, firstToken);

    // Replaying revoked firstToken must fail with 401
    const replayRes = await refreshRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: {
          authorization: `Bearer ${firstToken}`,
          'x-forwarded-for': '10.0.0.1',
        },
      })
    );
    assert.equal(replayRes.status, 401);

    // 5. Logout revokes secondToken & clears cookie
    const logoutRes = await logoutRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: {
          authorization: `Bearer ${secondToken}`,
          'x-forwarded-for': '10.0.0.1',
        },
      })
    );
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.cookies.get('tm_admin_session')?.opts?.maxAge, 0);

    // 6. Using logged-out token fails with 401
    const afterLogoutRes = await refreshRoute.POST(
      makeFakeRequest({
        method: 'POST',
        headers: {
          authorization: `Bearer ${secondToken}`,
          'x-forwarded-for': '10.0.0.1',
        },
      })
    );
    assert.equal(afterLogoutRes.status, 401);

    // 7. Observability counters reflect auth activity accurately
    const metrics = logger.getAuthMetricsSnapshot();
    assert.equal(metrics.login_failed, 1);
    assert.equal(metrics.login_success, 1);
    assert.equal(metrics.refresh_success, 1);
    assert.ok(metrics.refresh_failed >= 3);
    assert.equal(metrics.logout_success, 1);
  } finally {
    if (prevSecret === undefined) delete process.env.AUTH_SESSION_SECRET;
    else process.env.AUTH_SESSION_SECRET = prevSecret;
    process.env.NODE_ENV = prevNodeEnv;
  }
});

test('RBAC (F-09), CSRF guard, and tenant-scoped Module Registry (D4 = B, ADR-010)', async () => {
  let activeUser = null;
  let moduleRows = [];

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/lib/tenantBranding.server': {
      resolveTenantCode: (raw) => ({ tenantCode: (raw || 'default').toLowerCase() }),
    },
    '@/server/auth/session': {
      getAuthenticatedUserVerified: async () => activeUser,
    },
    '@/server/db/mongodb': {
      getMongoConnection: async () => ({ mock: true }),
    },
    '@/server/models/ModuleSetting': {
      getModuleSettingModel: () => ({
        find: (query) => ({
          lean: async () =>
            moduleRows.filter((r) => !query?.tenantCode || r.tenantCode === query.tenantCode),
        }),
      }),
    },
    '@/server/models/AuditLog': {
      getAuditLogModel: () => ({ create: async () => ({}) }),
    },
    '@/server/policies/permissions': {
      canUserPerform: async (user, mod, act) => {
        if (act === 'delete' && user.role !== 'root') return false;
        if (user.role === 'root' || user.role === 'admin') return true;
        if (user.role === 'staff') return mod === 'settings' || mod === 'pos';
        return false;
      },
      invalidateRbacCache: () => {},
    },
  });

  const { guard, registry } = harness.withStubs((load) => ({
    guard: load('server/auth/guard.ts'),
    registry: load('server/modules/registry.ts'),
  }));

  // CSRF check: cross-origin cookie POST rejected; Bearer POST allowed
  assert.equal(
    guard.isCrossOriginCookieMutation(
      makeFakeRequest({
        method: 'POST',
        headers: { host: 'admin.example.com', origin: 'https://evil.example.net' },
      })
    ),
    true
  );
  assert.equal(
    guard.isCrossOriginCookieMutation(
      makeFakeRequest({
        method: 'POST',
        headers: {
          host: 'admin.example.com',
          origin: 'https://evil.example.net',
          authorization: 'Bearer some.token',
        },
      })
    ),
    false
  );

  // F-09: requireAdminUser allows root/admin, rejects staff holding settings & customer
  const req = makeFakeRequest({ method: 'GET' });
  activeUser = { id: 'u1', email: 'r@t.local', displayName: 'Root', role: 'root', roleCodes: [] };
  assert.equal((await guard.requireAdminUser(req, 'r1')).ok, true);

  activeUser = { id: 'u2', email: 'a@t.local', displayName: 'Admin', role: 'admin', roleCodes: [] };
  assert.equal((await guard.requireAdminUser(req, 'r2')).ok, true);

  activeUser = {
    id: 'u3',
    email: 's@t.local',
    displayName: 'Staff',
    role: 'staff',
    roleCodes: ['settings_manager'],
  };
  const staffRes = await guard.requireAdminUser(req, 'r3');
  assert.equal(staffRes.ok, false);
  assert.equal(staffRes.response.status, 403);

  // Module Registry: D4 = B tenant isolation + locked core modules + 403 MODULE_DISABLED
  moduleRows = [
    { tenantCode: 'default', moduleKey: 'pos', enabled: false },
    { tenantCode: 'default', moduleKey: 'settings', enabled: false },
    { tenantCode: 'default', moduleKey: 'dashboard', enabled: false },
    { tenantCode: 'tenant-b', moduleKey: 'pos', enabled: true },
  ];
  registry.invalidateModuleRegistryCache();

  const defMap = await registry.getTenantModuleMap('default');
  const bMap = await registry.getTenantModuleMap('tenant-b');
  assert.equal(defMap.enabledMap.pos, false);
  assert.equal(bMap.enabledMap.pos, true);
  assert.equal(defMap.enabledMap.settings, true);
  assert.equal(defMap.enabledMap.dashboard, true);

  activeUser = { id: 'u1', email: 'r@t.local', displayName: 'Root', role: 'root', roleCodes: [] };
  const blocked = await guard.requireWorkspacePermission(req, 'pos', 'view', 'r4');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.response.status, 403);
  assert.equal(blocked.response.body.code, 'MODULE_DISABLED');
  assert.equal(blocked.response.body.module, 'pos');

  // Re-enabling restores access after cache invalidation
  moduleRows = [{ tenantCode: 'default', moduleKey: 'pos', enabled: true }];
  registry.invalidateModuleRegistryCache();
  assert.equal((await guard.requireWorkspacePermission(req, 'pos', 'view', 'r5')).ok, true);
});

test('Provider secrets (S-06): AES-256-GCM v2 encryption, v1 -> v2 upgrade, and previous-key rotation', () => {
  const prevKey = process.env.TM_PROVIDER_SECRET_KEY;
  const prevOldKey = process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS;
  const prevSession = process.env.AUTH_SESSION_SECRET;

  const harness = createTsHarness({
    '@/server/db/mongodb': {
      getMongoConnection: async () => null,
      getMongoDiagnostics: () => ({ configured: false, reason: 'unconfigured' }),
    },
    '@/server/models/ProviderConfig': { getProviderConfigModel: () => ({}) },
  });

  try {
    const runtime = harness.withStubs((load) => load('server/providers/runtime.ts'));

    // 1. Simulate legacy v1 ciphertext encrypted under AUTH_SESSION_SECRET
    delete process.env.TM_PROVIDER_SECRET_KEY;
    delete process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS;
    process.env.AUTH_SESSION_SECRET = 'legacy-v1-fallback-secret-key-0123456789';

    const v1Cipher = runtime.encryptProviderSecret('sk-test-provider-secret-9999');
    assert.ok(v1Cipher.startsWith('v1:'));
    assert.equal(runtime.decryptProviderSecret(v1Cipher), 'sk-test-provider-secret-9999');

    // 2. Introduce dedicated TM_PROVIDER_SECRET_KEY and upgrade v1 -> v2
    process.env.TM_PROVIDER_SECRET_KEY = 'dedicated-provider-master-key-alpha-2026';
    assert.equal(runtime.decryptProviderSecret(v1Cipher), 'sk-test-provider-secret-9999');

    const upgraded = runtime.reencryptProviderCiphertext(v1Cipher);
    assert.equal(upgraded.rotated, true);
    assert.equal(upgraded.fromVersion, 'v1');
    assert.equal(upgraded.toVersion, 'v2');
    assert.ok(upgraded.payload.startsWith('v2:'));
    assert.equal(runtime.decryptProviderSecret(upgraded.payload), 'sk-test-provider-secret-9999');

    // Idempotent when already encrypted with active v2 key
    const noop = runtime.reencryptProviderCiphertext(upgraded.payload);
    assert.equal(noop.rotated, false);

    // 3. Rotate alpha -> beta using TM_PROVIDER_SECRET_KEY_PREVIOUS
    process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS = 'dedicated-provider-master-key-alpha-2026';
    process.env.TM_PROVIDER_SECRET_KEY = 'dedicated-provider-master-key-beta-2027';

    assert.equal(runtime.decryptProviderSecret(upgraded.payload), 'sk-test-provider-secret-9999');
    const rotated = runtime.reencryptProviderCiphertext(upgraded.payload);
    assert.equal(rotated.rotated, true);
    assert.ok(rotated.payload.startsWith('v2:'));

    // After removing PREVIOUS key, rotated ciphertext decrypts cleanly under beta
    delete process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS;
    assert.equal(runtime.decryptProviderSecret(rotated.payload), 'sk-test-provider-secret-9999');
    assert.equal(runtime.decryptProviderSecret(upgraded.payload), '');

    // Masking never exposes full secret
    assert.equal(runtime.maskSecretValue('sk-test-provider-secret-9999'), 'sk-t••••9999');
    assert.equal(runtime.maskSecretValue('short'), '••••••••');
  } finally {
    if (prevKey === undefined) delete process.env.TM_PROVIDER_SECRET_KEY;
    else process.env.TM_PROVIDER_SECRET_KEY = prevKey;
    if (prevOldKey === undefined) delete process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS;
    else process.env.TM_PROVIDER_SECRET_KEY_PREVIOUS = prevOldKey;
    if (prevSession === undefined) delete process.env.AUTH_SESSION_SECRET;
    else process.env.AUTH_SESSION_SECRET = prevSession;
  }
});

test('Commerce invariants: non-negative stock deduction, integer VND arithmetic, and order idempotency', () => {
  // Conditional atomic stock deduction invariant (mirrors app/api/orders/route.ts)
  const stockLedger = new Map([['SKU-001', 5]]);
  const deductStock = (sku, qty) => {
    const current = stockLedger.get(sku) ?? 0;
    if (qty <= 0 || current < qty) return { ok: false, balance: current };
    const next = current - qty;
    stockLedger.set(sku, next);
    return { ok: true, balance: next };
  };
  assert.deepEqual(deductStock('SKU-001', 3), { ok: true, balance: 2 });
  assert.deepEqual(deductStock('SKU-001', 3), { ok: false, balance: 2 });

  // Order idempotency deduplication invariant
  const ordersByKey = new Map();
  const submitOrder = (idempotencyKey, payload) => {
    if (ordersByKey.has(idempotencyKey)) {
      return { deduplicated: true, order: ordersByKey.get(idempotencyKey) };
    }
    const subtotal = payload.items.reduce(
      (sum, it) => sum + Math.round(it.unitPrice) * Math.max(1, Math.round(it.quantity)),
      0
    );
    const total = Math.max(0, subtotal - Math.round(payload.discount ?? 0));
    const created = { id: crypto.randomUUID(), total, idempotencyKey };
    ordersByKey.set(idempotencyKey, created);
    return { deduplicated: false, order: created };
  };

  const first = submitOrder('POS-KEY-100', {
    items: [
      { unitPrice: 125000, quantity: 2 },
      { unitPrice: 49500, quantity: 3 },
    ],
    discount: 18500,
  });
  const second = submitOrder('POS-KEY-100', {
    items: [{ unitPrice: 999999, quantity: 9 }],
    discount: 0,
  });
  assert.equal(first.deduplicated, false);
  assert.equal(first.order.total, 380000);
  assert.equal(second.deduplicated, true);
  assert.equal(second.order.id, first.order.id);
});

test('Phase A3 shared contracts & core helpers block private fields and normalize inputs safely', () => {
  assert.ok(FORBIDDEN_PUBLIC_FIELDS.includes('costPrice'));
  assert.doesNotThrow(() =>
    assertNoPrivatePublicFields({
      items: [{ id: '1', sku: 'A-1', name: 'Item', price: 150000, inStock: true }],
    })
  );
  assert.throws(() =>
    assertNoPrivatePublicFields({
      items: [{ id: '1', sku: 'A-1', price: 150000, costPrice: 90000 }],
    })
  );
  assert.throws(() =>
    assertNoPrivatePublicFields({
      nested: { passwordHash: 'scrypt$abc$def' },
    })
  );

  assert.equal(sanitizePublicHref('javascript:alert(1)'), '/');
  assert.equal(sanitizePublicHref('//evil.example/phish'), '/');
  assert.equal(sanitizePublicHref('/products/desk'), '/products/desk');
  assert.equal(sanitizePublicHref('https://example.com/about'), 'https://example.com/about');

  assert.deepEqual(
    clampPagination({ page: '0', limit: '999', defaultLimit: 20, maxLimit: 100 }),
    {
      page: 1,
      limit: 100,
      skip: 0,
    }
  );
  assert.equal(normalizeRedirectFromPath('Old-Path/'), '/Old-Path');
  assert.equal(resolveLocalized({ vi: 'Xin chào', en: 'Hello' }, 'en'), 'Hello');
});

test('Two-level admin navigation prunes unauthorized groups and resolves breadcrumbs', () => {
  const { withStubs } = createTsHarness();
  const adminRbacMod = withStubs((load) => load('lib/adminRbac.ts'));
  const sampleTree = [
    {
      id: 'overview',
      label: 'Overview',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: 'dash' }],
    },
    {
      id: 'sales',
      label: 'Orders & POS',
      items: [
        { id: 'pos', label: 'POS', icon: 'pos' },
        { id: 'orders', label: 'Orders', icon: 'orders' },
      ],
    },
    {
      id: 'crm',
      label: 'CRM & Promotions',
      items: [{ id: 'customers', label: 'Customers', icon: 'customers' }],
    },
    {
      id: 'system',
      label: 'System & Admin',
      items: [{ id: 'roles', label: 'Roles', icon: 'roles' }],
    },
  ];

  // Admin sees all 4 groups and all direct items
  const adminFiltered = adminRbacMod.filterAdminNavGroups(sampleTree, {}, true);
  assert.equal(adminFiltered.length, 4);
  assert.equal(adminRbacMod.flattenNavGroupItems(adminFiltered[1]).length, 2);
  assert.deepEqual(adminRbacMod.findNavBreadcrumbPath(adminFiltered, 'orders'), {
    groupId: 'sales',
    groupLabel: 'Orders & POS',
    itemLabel: 'Orders',
  });

  // Staff with only orders.view sees Overview + Orders only; CRM and System groups are pruned
  const staffFiltered = adminRbacMod.filterAdminNavGroups(
    sampleTree,
    { orders: ['view'] },
    false
  );
  assert.deepEqual(
    staffFiltered.map((g) => g.id),
    ['overview', 'sales']
  );
  assert.deepEqual(
    staffFiltered[1].items.map((i) => i.id),
    ['orders']
  );
});

test('Server list query helper: pagination clamping, sort whitelist, regex escaping, and filter pickers', () => {
  const { withStubs } = createTsHarness();
  const listQueryMod = withStubs((compile) => compile('server/api/listQuery.ts'));

  // 1. Default pagination preserves legacy cap when params omitted
  const defaultParsed = listQueryMod.parseListQuery(new URLSearchParams(), {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: { createdAt: 'createdAt', total: 'total' },
  });
  assert.equal(defaultParsed.page, 1);
  assert.equal(defaultParsed.limit, 300);
  assert.equal(defaultParsed.skip, 0);
  assert.equal(defaultParsed.q, '');
  assert.deepEqual(defaultParsed.sort, { createdAt: -1 });

  // 2. Clamps negative page, oversized limit, and rejects prototype/non-whitelisted sort keys
  const clamped = listQueryMod.parseListQuery(
    new URLSearchParams('page=-5&limit=9999&sort=__proto__&dir=asc&q=%20iphone.pro%2B%20'),
    {
      defaultLimit: 200,
      maxLimit: 500,
      defaultSort: { updatedAt: -1 },
      sortMap: { updatedAt: 'updatedAt', price: 'price' },
    }
  );
  assert.equal(clamped.page, 1);
  assert.equal(clamped.limit, 500);
  assert.equal(clamped.skip, 0);
  assert.equal(clamped.q, 'iphone.pro+');
  assert.deepEqual(clamped.sort, { updatedAt: -1 });

  // 3. Valid whitelisted sort + asc/desc + page calculation
  const paged = listQueryMod.parseListQuery(
    new URLSearchParams('page=3&limit=25&sort=price&dir=asc'),
    {
      defaultLimit: 300,
      maxLimit: 500,
      defaultSort: { updatedAt: -1 },
      sortMap: { updatedAt: 'updatedAt', price: 'price' },
    }
  );
  assert.equal(paged.page, 3);
  assert.equal(paged.limit, 25);
  assert.equal(paged.skip, 50);
  assert.deepEqual(paged.sort, { price: 1 });

  // 4. Regex escaping prevents ReDoS/special-char interpretation
  const filter = {};
  listQueryMod.applySearchFilter(filter, 'SKU-[100]+(test)?', ['sku', 'name.vi']);
  assert.ok(Array.isArray(filter.$or));
  assert.equal(filter.$or.length, 2);
  assert.ok(filter.$or[0].sku instanceof RegExp);
  assert.equal(filter.$or[0].sku.test('SKU-[100]+(test)?'), true);
  assert.equal(filter.$or[0].sku.test('SKU-100+test'), false);

  // 5. Pagination metadata & filter pickers
  assert.deepEqual(listQueryMod.buildPaginationMeta(55, 2, 25), {
    total: 55,
    page: 2,
    limit: 25,
    totalPages: 3,
    hasMore: true,
  });
  assert.deepEqual(listQueryMod.buildPaginationMeta(0, 1, 25), {
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 0,
    hasMore: false,
  });

  const allowedParams = new URLSearchParams('status=pending&bad=evil&cat=');
  assert.equal(
    listQueryMod.pickAllowedParam(allowedParams, 'status', new Set(['pending', 'completed'])),
    'pending'
  );
  assert.equal(
    listQueryMod.pickAllowedParam(allowedParams, 'bad', new Set(['pending', 'completed'])),
    null
  );
  assert.equal(listQueryMod.pickTrimmedParam(allowedParams, 'cat', 64), null);
});

test('Mutation guard enforces standardized RateLimit (429 + Retry-After) on write endpoints', async () => {
  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/auth/session': {
      getAuthenticatedUserVerified: async () => null,
    },
    '@/server/policies/permissions': {
      canUserPerform: async () => true,
      invalidateRbacCache: () => {},
    },
    '@/server/modules/registry': {
      isModuleEnabledForTenant: async () => true,
      invalidateModuleRegistryCache: () => {},
    },
  });

  const { rlMod, guard } = harness.withStubs((load) => ({
    rlMod: load('server/security/rateLimit.ts'),
    guard: load('server/auth/guard.ts'),
  }));

  const reqIp = { 'x-forwarded-for': '198.51.100.77' };
  const fakePost = makeFakeRequest({ method: 'POST', headers: reqIp });

  // 1. enforceRateLimit returns null until limit reached, then 429 with Retry-After + X-Request-Id
  assert.equal(rlMod.enforceRateLimit(fakePost, 'unit:test-write', 2, 60_000, 'req-1'), null);
  assert.equal(rlMod.enforceRateLimit(fakePost, 'unit:test-write', 2, 60_000, 'req-2'), null);
  const throttled = rlMod.enforceRateLimit(fakePost, 'unit:test-write', 2, 60_000, 'req-3');
  assert.ok(throttled);
  assert.equal(throttled.status, 429);
  assert.equal(throttled.headers.get('x-request-id'), 'req-3');
  assert.ok(Number(throttled.headers.get('retry-after')) >= 1);

  // 2. Guard rate-limits mutations after 120 write calls, while GET remains unthrottled by write limiter
  const burstIp = { 'x-forwarded-for': '198.51.100.88' };
  for (let i = 0; i < 120; i += 1) {
    const res = await guard.requireWorkspacePermission(
      makeFakeRequest({ method: 'POST', headers: burstIp }),
      'orders',
      'create',
      `burst-${i}`
    );
    assert.equal(res.ok, false);
    assert.equal(res.response.status, 401);
  }
  const overLimit = await guard.requireWorkspacePermission(
    makeFakeRequest({ method: 'POST', headers: burstIp }),
    'orders',
    'create',
    'burst-over'
  );
  assert.equal(overLimit.ok, false);
  assert.equal(overLimit.response.status, 429);
  assert.equal(overLimit.response.headers.get('x-request-id'), 'burst-over');

  const getStillCheckedNormally = await guard.requireWorkspacePermission(
    makeFakeRequest({ method: 'GET', headers: burstIp }),
    'orders',
    'view',
    'get-check'
  );
  assert.equal(getStillCheckedNormally.ok, false);
  assert.equal(getStillCheckedNormally.response.status, 401);
});

test('R-04 reconcileAllCounters reconciles roles, customer totals, supplier debt, product stock/status, and order payments', async () => {
  const roles = [{ _id: 'r1', code: 'sales', memberCount: 0 }];
  const accounts = [{ role: 'staff', roleCodes: ['sales'], active: true }];
  const customers = [
    { _id: 'c1', customerCode: 'KH-1', phone: '0901234567', email: '', totalSpent: 0, totalOrders: 0 },
  ];
  const orders = [
    { _id: 'o1', customerPhone: '0901234567', customerEmail: '', total: 500000, paidAmount: 0, paymentStatus: 'paid', status: 'completed' },
  ];
  const suppliers = [{ _id: 's1', supplierCode: 'NCC-1', name: 'A Co', debtBalance: 999999 }];
  const purchaseOrders = [
    { _id: 'po1', supplierId: 's1', status: 'partial', total: 1000000, items: [{ receivedQuantity: 5, unitCost: 100000 }] },
  ];
  const supplierPayments = [{ referenceCode: 'NCC-1', counterparty: 'A Co', amount: 200000 }];
  const products = [
    { _id: 'p1', productType: 'variable', variants: [{ stock: 3 }, { stock: 4 }], stock: 0, status: 'out_of_stock' },
  ];
  const movements = [{ productId: 'p1', movementCode: 'NK-1', type: 'import', quantityDelta: 5 }];

  const warehouses = [{ _id: 'wh1', name: 'Kho chinh', isDefault: true }];
  const warehouseStocks = [];

  const makeModel = (rows) => ({
    find: () => ({
      sort: () => ({ limit: () => ({ lean: async () => rows }) }),
      select: () => ({ lean: async () => rows }),
      lean: async () => rows,
    }),
    updateOne: async ({ _id }, { $set }) => {
      const target = rows.find((r) => r._id === _id);
      if (target) Object.assign(target, $set);
    },
    bulkWrite: async (ops) => {
      for (const op of ops) {
        if (op.updateOne) {
          rows.push({
            ...op.updateOne.filter,
            ...(op.updateOne.update.$setOnInsert ?? {}),
            ...(op.updateOne.update.$set ?? {}),
          });
        }
      }
    },
  });

  const harness = createTsHarness({
    '@/server/models/Account': { getAccountModel: () => makeModel(accounts) },
    '@/server/models/Role': { getRoleModel: () => makeModel(roles) },
    '@/server/models/Customer': { getCustomerModel: () => makeModel(customers) },
    '@/server/models/Order': { getOrderModel: () => makeModel(orders) },
    '@/server/models/Supplier': { getSupplierModel: () => makeModel(suppliers) },
    '@/server/models/PurchaseOrder': { getPurchaseOrderModel: () => makeModel(purchaseOrders) },
    '@/server/models/FinanceTransaction': { getFinanceTransactionModel: () => makeModel(supplierPayments) },
    '@/server/models/Product': { getProductModel: () => makeModel(products) },
    '@/server/models/StockMovement': { getStockMovementModel: () => makeModel(movements) },
    '@/server/models/Warehouse': { getWarehouseModel: () => makeModel(warehouses) },
    '@/server/models/WarehouseStock': { getWarehouseStockModel: () => makeModel(warehouseStocks) },
  });

  const { reconcileAllCounters } = harness.withStubs((load) =>
    load('server/reconciliation/reconcileCounters.ts')
  );

  // Dry run reports drift without mutating records
  const dry = await reconcileAllCounters({}, { dryRun: true });
  assert.deepEqual(dry, {
    rolesDrifted: 1,
    rolesUpdated: 0,
    customersDrifted: 1,
    customersUpdated: 0,
    suppliersDrifted: 1,
    suppliersUpdated: 0,
    productsDrifted: 1,
    productsUpdated: 0,
    stockLedgerDrifted: 1, // ledger=5 vs recomputed variant sum=7
    warehouseStocksSynced: 1,
    ordersDrifted: 1,
    ordersUpdated: 0,
  });
  assert.equal(suppliers[0].debtBalance, 999999);
  assert.equal(warehouseStocks.length, 0);

  // Apply pass repairs all drifted counters
  const applied = await reconcileAllCounters({}, { dryRun: false });
  assert.equal(applied.rolesUpdated, 1);
  assert.equal(applied.customersUpdated, 1);
  assert.equal(applied.suppliersUpdated, 1);
  assert.equal(applied.productsUpdated, 1);
  assert.equal(applied.ordersUpdated, 1);

  assert.equal(roles[0].memberCount, 1);
  assert.equal(customers[0].totalSpent, 500000);
  assert.equal(customers[0].totalOrders, 1);
  assert.equal(suppliers[0].debtBalance, 300000); // 5*100k - 200k paid
  assert.equal(products[0].stock, 7);
  assert.equal(products[0].status, 'active');
  assert.equal(orders[0].paidAmount, 500000);
});

test('R-08 trashRegistry lists, restores, and permanently purges soft-deleted items', async () => {
  const validId = '660000000000000000000123';
  const productRows = [
    {
      _id: validId,
      sku: 'SKU-DEL-1',
      name: { vi: 'SP da xoa' },
      isDeleted: true,
      deletedAt: new Date('2026-12-06T10:00:00Z'),
      deletedBy: 'Admin',
    },
  ];

  const makeTrashModel = (rows) => ({
    countDocuments: async (q) => rows.filter((r) => Boolean(r.isDeleted) === Boolean(q.isDeleted)).length,
    find: (q) => ({
      sort: () => ({
        limit: () => ({
          lean: async () => rows.filter((r) => Boolean(r.isDeleted) === Boolean(q.isDeleted)),
        }),
      }),
    }),
    findOneAndUpdate: ({ _id, isDeleted }, { $set }) => ({
      lean: async () => {
        const found = rows.find((r) => r._id === _id && Boolean(r.isDeleted) === Boolean(isDeleted));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
    findOneAndDelete: ({ _id, isDeleted }) => ({
      lean: async () => {
        const idx = rows.findIndex((r) => r._id === _id && Boolean(r.isDeleted) === Boolean(isDeleted));
        if (idx < 0) return null;
        const [removed] = rows.splice(idx, 1);
        return removed;
      },
    }),
  });

  const emptyModel = () => makeTrashModel([]);
  const harness = createTsHarness({
    '@/server/models/Product': { getProductModel: () => makeTrashModel(productRows) },
    '@/server/models/Customer': { getCustomerModel: emptyModel },
    '@/server/models/PurchaseOrder': { getPurchaseOrderModel: emptyModel },
    '@/server/models/Quotation': { getQuotationModel: emptyModel },
    '@/server/models/Post': { getPostModel: emptyModel },
    '@/server/models/StaticPage': { getStaticPageModel: emptyModel },
    '@/server/models/Category': { getCategoryModel: emptyModel },
    '@/server/models/CustomerSegment': { getCustomerSegmentModel: emptyModel },
    '@/server/models/ContentRedirect': { getContentRedirectModel: emptyModel },
    '@/server/models/Role': { getRoleModel: emptyModel },
  });

  const trashMod = harness.withStubs((load) => load('server/trash/trashRegistry.ts'));

  // 1. List trash items
  const listed = await trashMod.listTrashItems({}, 'all', 50);
  assert.equal(listed.total, 1);
  assert.equal(listed.countsByEntity.product, 1);
  assert.equal(listed.items[0].code, 'SKU-DEL-1');

  // 2. Restore item clears isDeleted
  const restored = await trashMod.restoreTrashItem({}, 'product', validId);
  assert.ok(restored);
  assert.equal(productRows[0].isDeleted, false);
  assert.equal((await trashMod.listTrashItems({}, 'all', 50)).total, 0);

  // 3. Re-trash and purge removes permanently
  productRows[0].isDeleted = true;
  const purged = await trashMod.purgeTrashItem({}, 'product', validId);
  assert.ok(purged);
  assert.equal(productRows.length, 0);
});

test('Domain Services: orderService + inventoryService + quotationService lifecycle, rollback, and conversion', async () => {
  const prodAId = '660000000000000000000201';
  const prodBId = '660000000000000000000202';
  const quoteId = '660000000000000000000203';
  const products = [
    { _id: prodAId, sku: 'SKU-A', stock: 5, status: 'active' },
    { _id: prodBId, sku: 'SKU-B', stock: 2, status: 'active' },
  ];
  const orders = [];
  const movements = [];
  const financeTxs = [];
  const auditLogs = [];
  const customers = [{ _id: 'cust1', email: 'c@example.com', phone: '0901112222', totalOrders: 0, totalSpent: 0 }];
  const quotations = [
    {
      _id: quoteId,
      code: 'BG-2612-1001',
      customerName: 'Cong ty ABC',
      customerEmail: 'c@example.com',
      customerPhone: '0901112222',
      status: 'accepted',
      discount: 10000,
      shippingFee: 20000,
      items: [{ productId: prodAId, sku: 'SKU-A', productName: 'May in A', quantity: 2, unitPrice: 100000 }],
    },
  ];

  const matchOr = (row, cond) => {
    if (!cond || typeof cond !== 'object') return true;
    if (Array.isArray(cond.$or)) {
      return cond.$or.some((sub) => Object.entries(sub).every(([k, v]) => row[k] === v));
    }
    return Object.entries(cond).every(([k, v]) => {
      if (v && typeof v === 'object' && '$gte' in v) return (row[k] ?? 0) >= v.$gte;
      if (v && typeof v === 'object' && '$ne' in v) return row[k] !== v.$ne;
      if (v && typeof v === 'object' && '$nin' in v) return !v.$nin.includes(row[k]);
      return row[k] === v;
    });
  };

  const makeDocProxy = (row) => ({
    ...row,
    async save() {
      const target = products.find((p) => p._id === row._id);
      if (target) Object.assign(target, this);
    },
    toObject() {
      return { ...this };
    },
  });

  const ProductModel = {
    findOneAndUpdate: async (filter, { $inc }) => {
      const target = products.find((p) => p._id === filter._id && (!filter.stock || p.stock >= filter.stock.$gte));
      if (!target) return null;
      target.stock += $inc.stock;
      return makeDocProxy(target);
    },
    findByIdAndUpdate: async (id, { $inc }) => {
      const target = products.find((p) => p._id === id);
      if (!target) return null;
      target.stock += $inc.stock;
      return makeDocProxy(target);
    },
  };

  const OrderModel = {
    findOne: (q) => ({ lean: async () => orders.find((o) => matchOr(o, q)) ?? null }),
    findById: (id) => ({ lean: async () => orders.find((o) => String(o._id) === String(id)) ?? null }),
    create: async (doc) => {
      if (doc.idempotencyKey && orders.some((o) => o.idempotencyKey === doc.idempotencyKey)) {
        const err = new Error('dup');
        err.code = 11000;
        throw err;
      }
      const saved = { _id: `66000000000000000000090${orders.length + 1}`, createdAt: new Date(), ...doc };
      orders.push(saved);
      return makeDocProxy(saved);
    },
    findByIdAndUpdate: (id, { $set }) => ({
      lean: async () => {
        const found = orders.find((o) => String(o._id) === String(id));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
  };

  const QuotationModel = {
    findOne: (q) => ({ lean: async () => quotations.find((row) => matchOr(row, q)) ?? null }),
    findOneAndUpdate: (q, { $set }) => ({
      lean: async () => {
        const found = quotations.find((row) => matchOr(row, q));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
    findByIdAndUpdate: (id, { $set }) => ({
      lean: async () => {
        const found = quotations.find((row) => String(row._id) === String(id));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
  };

  const harness = createTsHarness({
    '@/server/models/Product': { getProductModel: () => ProductModel },
    '@/server/models/Order': { getOrderModel: () => OrderModel },
    '@/server/models/Warehouse': {
      getWarehouseModel: () => ({
        findOne: () => ({ lean: async () => ({ _id: 'wh1', name: 'Kho trung tam' }) }),
        findById: () => ({ lean: async () => ({ _id: 'wh1', name: 'Kho trung tam' }) }),
      }),
    },
    '@/server/models/StockMovement': {
      getStockMovementModel: () => ({
        insertMany: async (rows) => movements.push(...rows),
        create: async (row) => {
          movements.push(row);
          return row;
        },
      }),
      serializeStockMovement: (d) => d,
    },
    '@/server/models/FinanceTransaction': {
      getFinanceTransactionModel: () => ({
        exists: async (q) => financeTxs.some((t) => matchOr(t, q)),
        create: async (row) => {
          financeTxs.push(row);
          return row;
        },
      }),
    },
    '@/server/models/Customer': {
      getCustomerModel: () => ({
        findOneAndUpdate: async (q, { $inc }) => {
          const c = customers.find((row) => matchOr(row, q));
          if (c) {
            c.totalOrders += $inc.totalOrders ?? 0;
            c.totalSpent += $inc.totalSpent ?? 0;
          }
          return c ?? null;
        },
      }),
    },
    '@/server/models/Quotation': {
      getQuotationModel: () => QuotationModel,
      serializeQuotation: (d) => ({ id: String(d._id), status: d.status, convertedOrderCode: d.convertedOrderCode }),
    },
    '@/server/models/AuditLog': {
      getAuditLogModel: () => ({
        create: async (row) => {
          auditLogs.push(row);
          return row;
        },
      }),
    },
    '@/server/audit/recordAudit': {
      recordAuditLog: async (_conn, entry) => auditLogs.push(entry),
    },
    '@/server/observability/logger': {
      logServerEvent: () => {},
    },
  });

  const { orderService, quotationService } = harness.withStubs((load) => ({
    orderService: load('server/services/orderService.ts'),
    quotationService: load('server/services/quotationService.ts'),
  }));

  // 1. Insufficient inventory on line 2 rolls back line 1 stock atomically
  await assert.rejects(
    () =>
      orderService.createOrder({}, {
        customerName: 'Khach le',
        channel: 'pos',
        items: [
          { productId: prodAId, productName: 'May in A', quantity: 2, unitPrice: 100000 },
          { productId: prodBId, productName: 'Giay in B', quantity: 9, unitPrice: 50000 },
        ],
        discount: 0,
        paymentStatus: 'paid',
        status: 'completed',
        user: { displayName: 'Cashier' },
        requestId: 'req-1',
      }),
    (err) => err.status === 409
  );
  assert.equal(products[0].stock, 5, 'prodA stock must roll back when prodB fails');

  // 2. Successful paid POS order depletes prodB -> out_of_stock, creates finance voucher + movements + customer sync
  const created = await orderService.createOrder({}, {
    customerName: 'Cong ty ABC',
    customerEmail: 'c@example.com',
    channel: 'pos',
    items: [
      { productId: prodAId, productName: 'May in A', quantity: 1, unitPrice: 100000 },
      { productId: prodBId, productName: 'Giay in B', quantity: 2, unitPrice: 50000 },
    ],
    discount: 10000,
    paymentStatus: 'paid',
    status: 'completed',
    idempotencyKey: 'idem-order-1',
    user: { displayName: 'Cashier' },
    requestId: 'req-2',
  });
  assert.equal(created.replayed, false);
  assert.equal(created.item.total, 190000);
  assert.equal(products[0].stock, 4);
  assert.equal(products[1].stock, 0);
  assert.equal(products[1].status, 'out_of_stock');
  assert.equal(movements.length, 2);
  assert.equal(financeTxs.length, 1);
  assert.equal(financeTxs[0].amount, 190000);
  assert.equal(customers[0].totalOrders, 1);
  assert.equal(customers[0].totalSpent, 190000);

  // 3. Idempotent replay does not deduct again
  const replayed = await orderService.createOrder({}, {
    customerName: 'Cong ty ABC',
    channel: 'pos',
    items: [{ productId: prodAId, productName: 'May in A', quantity: 1, unitPrice: 100000 }],
    discount: 0,
    paymentStatus: 'paid',
    status: 'completed',
    idempotencyKey: 'idem-order-1',
    user: { displayName: 'Cashier' },
    requestId: 'req-3',
  });
  assert.equal(replayed.replayed, true);
  assert.equal(products[0].stock, 4);

  // 4. Cancelling order restores stock & flips out_of_stock -> active
  const cancelled = await orderService.updateOrder({}, {
    id: created.orderId,
    patch: { status: 'cancelled' },
    user: { displayName: 'Manager' },
    requestId: 'req-4',
  });
  assert.equal(cancelled.stockRestoredCount, 2);
  assert.equal(products[0].stock, 5);
  assert.equal(products[1].stock, 2);
  assert.equal(products[1].status, 'active');

  // 5. Converting quotation creates wholesale order & marks quotation converted
  const converted = await quotationService.convertQuotationToOrder({}, {
    id: quoteId,
    user: { displayName: 'Sales' },
    requestId: 'req-5',
  });
  assert.equal(converted.quotation.status, 'converted');
  assert.equal(converted.order.channel, 'wholesale');
  assert.equal(converted.order.total, 210000); // 2*100k - 10k + 20k ship
  assert.equal(products[0].stock, 3);
});

test('Domain Services: purchasingService + financeService partial receipt and supplier/order debt settlement', async () => {
  const poId = '660000000000000000000301';
  const prodId = '660000000000000000000302';
  const supplierId = '660000000000000000000303';
  const orderId = '660000000000000000000304';

  const products = [{ _id: prodId, sku: 'SKU-P1', stock: 0, status: 'out_of_stock' }];
  const suppliers = [{ _id: supplierId, supplierCode: 'NCC-01', name: 'Nha cung cap Alpha', debtBalance: 0 }];
  const pos = [
    {
      _id: poId,
      poCode: 'PN-2612-0001',
      supplierId,
      supplierName: 'Nha cung cap Alpha',
      status: 'ordered',
      items: [{ productId: prodId, sku: 'SKU-P1', productName: 'Hang A', quantity: 10, receivedQuantity: 0, unitCost: 50000, lineTotal: 500000 }],
      total: 500000,
    },
  ];
  const orders = [
    { _id: orderId, orderCode: 'DH-2612-0009', customerName: 'Khach B', total: 300000, paidAmount: 100000, paymentStatus: 'partial', status: 'confirmed' },
  ];
  const financeTxs = [];
  const movements = [];
  const auditLogs = [];

  const harness = createTsHarness({
    '@/server/db/legacyCompat': { extractLocalizedString: (v, _l, fb = '') => (typeof v === 'string' && v) || fb },
    '@/server/models/PurchaseOrder': {
      getPurchaseOrderModel: () => ({
        findById: (id) => ({ lean: async () => pos.find((p) => p._id === id) ?? null }),
        findOneAndUpdate: ({ _id }, { $set }) => ({
          lean: async () => {
            const p = pos.find((row) => row._id === _id);
            if (!p) return null;
            Object.assign(p, $set);
            return p;
          },
        }),
      }),
    },
    '@/server/models/Product': {
      getProductModel: () => ({
        findByIdAndUpdate: async (id, { $inc }) => {
          const p = products.find((row) => row._id === id);
          if (!p) return null;
          p.stock += $inc.stock;
          return {
            ...p,
            async save() {
              Object.assign(p, this);
            },
          };
        },
      }),
    },
    '@/server/models/Warehouse': {
      getWarehouseModel: () => ({
        findOne: () => ({ lean: async () => ({ _id: 'wh-1', name: 'Kho chinh' }) }),
        findById: () => ({ lean: async () => ({ _id: 'wh-1', name: 'Kho chinh' }) }),
      }),
    },
    '@/server/models/StockMovement': {
      getStockMovementModel: () => ({
        create: async (row) => {
          movements.push(row);
          return row;
        },
      }),
    },
    '@/server/models/Supplier': {
      getSupplierModel: () => ({
        findById: (id) => ({ lean: async () => suppliers.find((s) => s._id === id) ?? null }),
        findByIdAndUpdate: (id, update) => {
          const s = suppliers.find((row) => row._id === id);
          if (s && update.$inc) s.debtBalance += update.$inc.debtBalance ?? 0;
          if (s && update.$set) Object.assign(s, update.$set);
          return { lean: async () => s ?? null };
        },
      }),
    },
    '@/server/models/Order': {
      getOrderModel: () => ({
        findById: (id) => ({ lean: async () => orders.find((o) => o._id === id) ?? null }),
        findByIdAndUpdate: (id, { $set }) => ({
          lean: async () => {
            const o = orders.find((row) => row._id === id);
            if (!o) return null;
            Object.assign(o, $set);
            return o;
          },
        }),
      }),
    },
    '@/server/models/FinanceTransaction': {
      getFinanceTransactionModel: () => ({
        exists: async () => false,
        create: async (row) => {
          const saved = { _id: `tx-${financeTxs.length + 1}`, ...row };
          financeTxs.push(saved);
          return { ...saved, toObject: () => saved };
        },
      }),
    },
    '@/server/models/AuditLog': {
      getAuditLogModel: () => ({
        create: async (row) => {
          auditLogs.push(row);
          return row;
        },
      }),
    },
    '@/server/audit/recordAudit': {
      recordAuditLog: async (_conn, entry) => auditLogs.push(entry),
    },
    '@/server/observability/logger': {
      logServerEvent: () => {},
    },
  });

  const { purchasingService, financeService } = harness.withStubs((load) => ({
    purchasingService: load('server/services/purchasingService.ts'),
    financeService: load('server/services/financeService.ts'),
  }));

  // 1. Partial receipt 4/10 -> PO partial, stock=4 active, supplier debt=200k
  const r1 = await purchasingService.receivePurchaseOrderItems({}, {
    id: poId,
    items: [{ index: 0, receiveQty: 4 }],
    user: { displayName: 'Kho' },
    requestId: 'req-p1',
  });
  assert.equal(r1.item.status, 'partial');
  assert.equal(r1.receivedQuantity, 4);
  assert.equal(r1.receivedValue, 200000);
  assert.equal(products[0].stock, 4);
  assert.equal(products[0].status, 'active');
  assert.equal(suppliers[0].debtBalance, 200000);

  // 2. Cap supplier payment at remaining balance and settle
  const paySup = await financeService.recordDebtSettlement({}, {
    targetType: 'supplier',
    targetId: supplierId,
    amount: 500000, // exceeds 200k -> capped at 200k
    paymentMethod: 'bank_transfer',
    user: { displayName: 'Ke toan' },
    requestId: 'req-p2',
  });
  assert.equal(paySup.transaction.amount, 200000);
  assert.equal(suppliers[0].debtBalance, 0);

  // 3. Order receivable settlement caps at remaining 200k and marks paid
  const payOrd = await financeService.recordDebtSettlement({}, {
    targetType: 'order',
    targetId: orderId,
    amount: 250000,
    paymentMethod: 'cash',
    user: { displayName: 'Ke toan' },
    requestId: 'req-p3',
  });
  assert.equal(payOrd.transaction.amount, 200000);
  assert.equal(payOrd.order.paymentStatus, 'paid');
  assert.equal(payOrd.order.paidAmount, 300000);
});

test('Realtime SSE: event bus RBAC/topic filtering, notificationService broadcast, and /api/events stream lifecycle', async () => {
  const notifications = [];
  let activeAuthResult = {
    ok: true,
    user: { id: 'u-admin', email: 'a@t.local', displayName: 'Admin', role: 'admin', roleCodes: [] },
  };
  let resolvedPermissions = {};

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/auth/guard': {
      requireAuthenticatedUser: async () => activeAuthResult,
    },
    '@/server/policies/permissions': {
      resolveUserPermissions: async () => resolvedPermissions,
    },
    '@/server/security/rateLimit': {
      enforceRateLimit: () => null,
      enforceRateLimitAsync: async () => null,
    },
    '@/server/observability/logger': {
      getRequestId: () => 'req-sse-1',
      logServerEvent: () => {},
    },
    '@/server/models/Notification': {
      getNotificationModel: () => ({
        create: async (doc) => {
          const saved = { _id: `notif-${notifications.length + 1}`, createdAt: new Date(), ...doc };
          notifications.push(saved);
          return { ...saved, toObject: () => saved };
        },
        updateMany: async () => {
          for (const n of notifications) n.read = true;
          return { modifiedCount: notifications.length };
        },
      }),
    },
  });

  const { realtimeBus, notificationService, eventsRoute } = harness.withStubs((load) => ({
    realtimeBus: load('server/events/realtimeBus.ts'),
    notificationService: load('server/services/notificationService.ts'),
    eventsRoute: load('app/api/events/route.ts'),
  }));

  realtimeBus.resetRealtimeBusForTests();

  // 1. RBAC + topic filtering checks
  const evOrder = realtimeBus.emitRealtimeEvent({
    type: 'order.created',
    payload: {
      id: 'o1',
      orderCode: 'DH-2612-0001',
      customerName: 'Khach 1',
      channel: 'pos',
      total: 150000,
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: '07/12/2026',
    },
  });
  const evStock = realtimeBus.emitRealtimeEvent({
    type: 'stock.out_of_stock',
    payload: {
      productId: 'p1',
      sku: 'SKU-1',
      productName: 'Giay A4',
      balanceAfter: 0,
      referenceCode: 'DH-2612-0001',
    },
  });

  assert.equal(realtimeBus.canUserReceiveRealtimeEvent(evOrder, { role: 'customer' }, {}), false);
  assert.equal(realtimeBus.canUserReceiveRealtimeEvent(evOrder, { role: 'staff' }, { pos: ['view'] }), false);
  assert.equal(realtimeBus.canUserReceiveRealtimeEvent(evStock, { role: 'staff' }, { pos: ['view'] }), true);
  assert.equal(
    realtimeBus.canUserReceiveRealtimeEvent(evStock, { role: 'admin' }, {}, new Set(['orders'])),
    false
  );

  // 2. Notification broadcast persists + emits notification.created
  const notif = await notificationService.createNotificationAndBroadcast({}, {
    title: 'Het hang Giay A4',
    message: 'Ton kho ve 0',
    category: 'inventory',
    severity: 'warning',
  });
  assert.equal(notifications.length, 1);
  assert.equal(notif.title, 'Het hang Giay A4');

  // 3. Portal role denied 403 on /api/events
  activeAuthResult = {
    ok: true,
    user: { id: 'u-cust', email: 'c@t.local', displayName: 'Customer', role: 'customer', roleCodes: [] },
  };
  const deniedRes = await eventsRoute.GET({
    headers: new Headers(),
    nextUrl: { searchParams: new URLSearchParams() },
  });
  assert.equal(deniedRes.status, 403);

  // 4. Authenticated admin connects with Last-Event-ID=1, receives connected + missed replay + live event, then cleans up on abort
  activeAuthResult = {
    ok: true,
    user: { id: 'u-admin', email: 'a@t.local', displayName: 'Admin', role: 'admin', roleCodes: [] },
  };
  const abortController = new AbortController();
  const streamRes = await eventsRoute.GET({
    headers: new Headers({ 'last-event-id': String(evOrder.seq) }),
    nextUrl: { searchParams: new URLSearchParams() },
    signal: abortController.signal,
  });
  assert.equal(streamRes.status, 200);
  assert.equal(streamRes.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  assert.equal(realtimeBus.getRealtimeSubscriberCount(), 1);

  // Emit a live notification_read_all event while stream is open
  await notificationService.markAllNotificationsRead({});
  assert.equal(notifications[0].read, true);

  const reader = streamRes.body.getReader();
  const decoder = new TextDecoder();
  let collected = '';
  for (let i = 0; i < 6; i++) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise((resolve) => setTimeout(() => resolve({ done: true, value: undefined }), 100)),
    ]);
    if (chunk.value) collected += decoder.decode(chunk.value);
    if (collected.includes('notification.read_all')) break;
  }

  assert.ok(collected.includes('event: connected'), 'Must emit initial connected event');
  assert.ok(collected.includes('event: stock.out_of_stock'), 'Must replay missed stock event after Last-Event-ID');
  assert.ok(collected.includes('event: notification.created'), 'Must replay missed notification event');
  assert.ok(collected.includes('event: notification.read_all'), 'Must stream live notification.read_all event');

  abortController.abort();
  await reader.cancel();
  assert.equal(realtimeBus.getRealtimeSubscriberCount(), 0);
});

test('Async Exports & Scheduled Backups: CSV formula guard, RBAC, job progress SSE, and backup idempotency', async () => {
  const jobs = [];
  const notifications = [];
  const auditLogs = [];
  const orders = [
    {
      _id: 'o-1',
      orderCode: 'DH-2612-0010',
      customerName: '=CMD|calc!A0',
      customerPhone: '0901234567',
      customerEmail: 'a@test.vn',
      channel: 'pos',
      status: 'completed',
      paymentStatus: 'paid',
      subtotal: 150000,
      discount: 10000,
      total: 140000,
      paidAmount: 140000,
      note: 'Line 1, "quoted"',
      createdAt: new Date('2026-12-07T01:00:00Z'),
    },
  ];
  const sampleProducts = [{ _id: 'p-1', sku: 'SKU-1' }];

  const makeJobDoc = (row) => ({
    ...row,
    toObject: () => ({ ...row }),
  });

  const makeQueryChain = (arr) => ({
    _limit: Infinity,
    _skip: 0,
    sort() { return this; },
    skip(n) { this._skip = n; return this; },
    limit(n) { this._limit = n; return this; },
    select() { return this; },
    async lean() {
      const sliced = arr.slice(this._skip, this._skip + this._limit);
      return sliced.map((item) => ({ ...item }));
    },
    async toArray() {
      return arr.slice(this._skip, this._skip + this._limit);
    },
  });

  const mockConn = {
    db: {
      collection: (name) => ({
        find: () => makeQueryChain(name === 'products' ? sampleProducts : []),
      }),
    },
  };

  const harness = createTsHarness({
    '@/server/db/legacyCompat': { extractLocalizedString: (v, _l, fb = '') => (typeof v === 'string' && v) || fb },
    '@/server/models/BackgroundJob': {
      getBackgroundJobModel: () => ({
        create: async (doc) => {
          const saved = {
            _id: `66000000000000000000080${jobs.length + 1}`,
            createdAt: new Date(),
            ...doc,
          };
          jobs.push(saved);
          return makeJobDoc(saved);
        },
        findOne: (q) => {
          const matches = jobs.filter(
            (j) =>
              (!q.type || j.type === q.type) &&
              (!q.status?.$in || q.status.$in.includes(j.status)) &&
              (!q.createdAt?.$gte || new Date(j.createdAt) >= q.createdAt.$gte)
          );
          const sorted = matches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          return {
            sort: () => ({
              select: () => ({
                lean: async () => sorted[0] ?? null,
              }),
            }),
          };
        },
        findOneAndUpdate: ({ _id, status }, { $set }) => ({
          lean: async () => {
            const found = jobs.find((j) => String(j._id) === String(_id) && (!status || j.status === status));
            if (!found) return null;
            Object.assign(found, $set);
            return { ...found };
          },
        }),
        findByIdAndUpdate: (id, { $set }) => ({
          select: () => ({
            lean: async () => {
              const found = jobs.find((j) => String(j._id) === String(id));
              if (!found) return null;
              Object.assign(found, $set);
              return { ...found };
            },
          }),
        }),
      }),
    },
    '@/server/models/Order': {
      getOrderModel: () => ({
        countDocuments: async () => orders.length,
        find: () => makeQueryChain(orders),
      }),
    },
    '@/server/models/FinanceTransaction': {
      getFinanceTransactionModel: () => ({ countDocuments: async () => 0, find: () => makeQueryChain([]) }),
    },
    '@/server/models/Product': {
      getProductModel: () => ({ countDocuments: async () => 0, find: () => makeQueryChain([]) }),
    },
    '@/server/models/StockMovement': {
      getStockMovementModel: () => ({ countDocuments: async () => 0, find: () => makeQueryChain([]) }),
    },
    '@/server/models/Notification': {
      getNotificationModel: () => ({
        create: async (doc) => {
          const saved = { _id: `notif-${notifications.length + 1}`, createdAt: new Date(), ...doc };
          notifications.push(saved);
          return { ...saved, toObject: () => saved };
        },
      }),
    },
    '@/server/models/AuditLog': {
      getAuditLogModel: () => ({
        create: async (row) => {
          auditLogs.push(row);
          return row;
        },
      }),
    },
    '@/server/observability/logger': { logServerEvent: () => {} },
  });

  const { jobService, realtimeBus } = harness.withStubs((load) => ({
    jobService: load('server/jobs/jobService.ts'),
    realtimeBus: load('server/events/realtimeBus.ts'),
  }));

  realtimeBus.resetRealtimeBusForTests();

  // 1. CSV formula injection & RFC-4180 escaping
  assert.equal(jobService.escapeCsvCell('=cmd|calc!A0'), "'=cmd|calc!A0");
  assert.equal(jobService.escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(jobService.escapeCsvCell('a, "b"'), '"a, ""b"""');
  assert.equal(jobService.escapeCsvCell(-25000), '-25000');

  // 2. Job RBAC boundaries
  assert.equal(jobService.canUserAccessJobType({ role: 'admin' }, 'snapshot_backup', {}), false);
  assert.equal(jobService.canUserAccessJobType({ role: 'root' }, 'snapshot_backup', {}), true);
  assert.equal(
    jobService.canUserAccessJobType({ role: 'staff' }, 'export_orders', { orders: ['view'] }),
    true
  );
  assert.equal(
    jobService.canUserAccessJobType({ role: 'staff' }, 'export_finance', { orders: ['view'] }),
    false
  );

  // 3. Async order export emits SSE progress + produces BOM CSV with sanitized cells
  const sseProgress = [];
  const unsub = realtimeBus.subscribeRealtimeEvents((ev) => {
    if (ev.type === 'job.progress') sseProgress.push(ev.payload);
  });

  const queued = await jobService.enqueueBackgroundJob(mockConn, {
    type: 'export_orders',
    user: { id: 'u1', displayName: 'Admin' },
    requestId: 'req-job-1',
    dispatchAsync: false,
  });
  assert.equal(queued.status, 'queued');

  const completed = await jobService.runBackgroundJob(mockConn, queued.id, 'req-job-1');
  assert.equal(completed.status, 'completed');
  assert.equal(completed.progress, 100);
  assert.equal(completed.processedRows, 1);
  assert.ok(jobs[0].content.startsWith('\uFEFF'));
  assert.ok(jobs[0].content.includes("'=CMD|calc!A0"));
  assert.ok(jobs[0].content.includes('"Line 1, ""quoted"""'));
  assert.ok(sseProgress.some((p) => p.status === 'running'));
  assert.ok(sseProgress.some((p) => p.status === 'completed' && p.progress === 100));
  unsub();

  // 4. Scheduled backup runs synchronously & skips duplicate triggers within interval unless forced
  const b1 = await jobService.triggerScheduledBackup(mockConn, {
    minIntervalHours: 12,
    retentionDays: 14,
    force: false,
    sync: true,
    user: { id: 'cron', displayName: 'Scheduler' },
    requestId: 'req-bak-1',
  });
  assert.equal(b1.skipped, false);
  assert.equal(b1.job.status, 'completed');
  assert.equal(b1.job.trigger, 'scheduled');

  const b2 = await jobService.triggerScheduledBackup(mockConn, {
    minIntervalHours: 12,
    retentionDays: 14,
    force: false,
    sync: true,
    user: { id: 'cron', displayName: 'Scheduler' },
    requestId: 'req-bak-2',
  });
  assert.equal(b2.skipped, true);

  const b3 = await jobService.triggerScheduledBackup(mockConn, {
    minIntervalHours: 12,
    retentionDays: 14,
    force: true,
    sync: true,
    user: { id: 'cron', displayName: 'Scheduler' },
    requestId: 'req-bak-3',
  });
  assert.equal(b3.skipped, false);
});

test('Redis Adapter: RESP2 wire codec, TCP loopback sliding-window rate limit, L2 RBAC/Module cache & SSE pub/sub', async () => {
  const net = await import('node:net');
  const prevRedisUrl = process.env.REDIS_URL;

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/db/mongodb': { getMongoConnection: async () => null },
    '@/server/models/Role': {
      ALL_ROLE_MODULES: ['orders', 'pos', 'settings'],
      ALL_ROLE_ACTIONS: ['view', 'create', 'edit', 'delete'],
      buildFullPermissionsMatrix: () => ({ orders: ['view', 'create', 'edit', 'delete'] }),
      derivePermissionsFromLegacyRole: () => ({}),
      getRoleModel: () => ({}),
      loadSystemRouteLookup: async () => new Map(),
    },
    '@/server/models/ModuleSetting': { getModuleSettingModel: () => ({}) },
    '@/server/models/AuditLog': { getAuditLogModel: () => ({ create: async () => ({}) }) },
    '@/lib/tenantBranding.server': { resolveTenantCode: (c) => ({ tenantCode: c || 'default' }) },
  });

  const { redisClient, cacheInv, rateLimit, permissions, registry, realtimeBus } = harness.withStubs(
    (load) => ({
      redisClient: load('server/cache/redisClient.ts'),
      cacheInv: load('server/cache/cacheInvalidation.ts'),
      rateLimit: load('server/security/rateLimit.ts'),
      permissions: load('server/policies/permissions.ts'),
      registry: load('server/modules/registry.ts'),
      realtimeBus: load('server/events/realtimeBus.ts'),
    })
  );

  // 1. RESP2 encoding & chunked parsing (UTF-8 multi-byte bulk + nested arrays)
  const encoded = redisClient.encodeRespCommand(['SET', 'k', 'Xin chào']);
  const fullParsed = redisClient.parseRespFrame(encoded);
  assert.equal(fullParsed.complete, true);
  assert.deepEqual(fullParsed.value, ['SET', 'k', 'Xin chào']);
  const half = redisClient.parseRespFrame(encoded.subarray(0, encoded.length - 3));
  assert.equal(half.complete, false);

  // 2. Fallback when REDIS_URL is unset
  delete process.env.REDIS_URL;
  assert.equal(redisClient.isRedisConfigured(), false);
  const memRl = await rateLimit.checkRateLimitAsync(
    makeFakeRequest({ method: 'POST', headers: { 'x-forwarded-for': '192.0.2.1' } }),
    'redis:fallback',
    2,
    60_000
  );
  assert.equal(memRl.allowed, true);
  assert.equal(memRl.remaining, 1);

  // 3. Real TCP loopback RESP2 mock server testing Redis commands, sliding window Lua, L2 caches & Pub/Sub
  const kvStore = new Map();
  const zSets = new Map();
  const subscribers = new Map();
  const publishedMessages = [];
  const sockets = new Set();

  const server = net.createServer((sock) => {
    sockets.add(sock);
    sock.on('close', () => sockets.delete(sock));
    let buf = Buffer.alloc(0);

    const writeBulk = (s) => {
      if (s === null || s === undefined) return Buffer.from('$-1\r\n', 'utf8');
      const b = Buffer.from(String(s), 'utf8');
      return Buffer.concat([Buffer.from(`$${b.length}\r\n`, 'utf8'), b, Buffer.from('\r\n', 'utf8')]);
    };

    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length > 0) {
        const frame = redisClient.parseRespFrame(buf, 0);
        if (!frame.complete) break;
        buf = buf.subarray(frame.nextOffset);
        const args = frame.value;
        if (!Array.isArray(args) || args.length === 0) continue;
        const cmd = String(args[0]).toUpperCase();

        if (cmd === 'GET') {
          sock.write(writeBulk(kvStore.get(String(args[1])) ?? null));
        } else if (cmd === 'SET') {
          kvStore.set(String(args[1]), String(args[2]));
          sock.write(Buffer.from('+OK\r\n', 'utf8'));
        } else if (cmd === 'DEL') {
          let deleted = 0;
          for (const k of args.slice(1)) {
            if (kvStore.delete(String(k))) deleted += 1;
          }
          sock.write(Buffer.from(`:${deleted}\r\n`, 'utf8'));
        } else if (cmd === 'EVAL') {
          const rlKey = String(args[3]);
          const maxReq = Number(args[7]);
          const list = zSets.get(rlKey) ?? [];
          if (list.length >= maxReq) {
            sock.write(Buffer.from('*3\r\n:0\r\n:0\r\n:30\r\n', 'utf8'));
          } else {
            list.push(Number(args[4]));
            zSets.set(rlKey, list);
            sock.write(Buffer.from(`*3\r\n:1\r\n:${maxReq - list.length}\r\n:0\r\n`, 'utf8'));
          }
        } else if (cmd === 'SUBSCRIBE') {
          for (const ch of args.slice(1)) {
            const channel = String(ch);
            if (!subscribers.has(channel)) subscribers.set(channel, new Set());
            subscribers.get(channel).add(sock);
            sock.write(Buffer.concat([Buffer.from('*3\r\n', 'utf8'), writeBulk('subscribe'), writeBulk(channel), Buffer.from(':1\r\n', 'utf8')]));
          }
        } else if (cmd === 'PUBLISH') {
          const channel = String(args[1]);
          const message = String(args[2]);
          publishedMessages.push({ channel, message });
          const targets = subscribers.get(channel) ?? new Set();
          for (const subSock of targets) {
            subSock.write(Buffer.concat([Buffer.from('*3\r\n', 'utf8'), writeBulk('message'), writeBulk(channel), writeBulk(message)]));
          }
          sock.write(Buffer.from(`:${targets.size}\r\n`, 'utf8'));
        } else {
          sock.write(Buffer.from('+OK\r\n', 'utf8'));
        }
      }
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
    redisClient.resetRedisAdapterForTests();
    cacheInv.resetCacheInvalidationListenerForTests();
    realtimeBus.resetRealtimeBusForTests();
    permissions.invalidateRbacCache();
    registry.invalidateModuleRegistryCache();
    await new Promise((r) => setTimeout(r, 20));
    publishedMessages.length = 0;

    assert.equal(redisClient.isRedisConfigured(), true);
    assert.equal(await redisClient.redisSet('tm:test:k', 'v1', 5000), true);
    assert.equal(await redisClient.redisGet('tm:test:k'), 'v1');
    assert.equal(await redisClient.redisDel('tm:test:k'), true);
    assert.equal(await redisClient.redisGet('tm:test:k'), null);

    // Distributed sliding window via Redis EVAL
    const reqLoopback = makeFakeRequest({ method: 'POST', headers: { 'x-forwarded-for': '198.51.100.99' } });
    const rl1 = await rateLimit.checkRateLimitAsync(reqLoopback, 'redis:loop', 1, 60_000);
    const rl2 = await rateLimit.checkRateLimitAsync(reqLoopback, 'redis:loop', 1, 60_000);
    assert.deepEqual(rl1, { allowed: true, remaining: 0, retryAfterSec: 0 });
    assert.deepEqual(rl2, { allowed: false, remaining: 0, retryAfterSec: 30 });

    // RBAC L2 Redis hit without MongoDB + invalidation publishes to tm:cache:invalidate
    kvStore.set(
      'tm:rbac:roles:v1',
      JSON.stringify({ byCode: [['cashier', { pos: ['view', 'create'] }]], knownCodes: ['cashier'] })
    );
    const perms = await permissions.resolveUserPermissions({ role: 'staff', roleCodes: ['cashier'] }, null);
    assert.deepEqual(perms, { pos: ['view', 'create'] });
    permissions.invalidateRbacCache();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(kvStore.has('tm:rbac:roles:v1'), false);
    assert.ok(publishedMessages.some((m) => m.channel === 'tm:cache:invalidate' && m.message.includes('rbac')));

    // Module Registry L2 Redis hit without MongoDB + invalidation
    kvStore.set(
      'tm:modules:v1:default',
      JSON.stringify({ enabledMap: { pos: false, orders: true }, metaByKey: [] })
    );
    const modEnabled = await registry.isModuleEnabledForTenant('pos', 'default', null);
    assert.equal(modEnabled, false);
    registry.invalidateModuleRegistryCache('default');
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(kvStore.has('tm:modules:v1:default'), false);

    // Cross-instance SSE delivery over Redis Pub/Sub from simulated remote instance
    const receivedRemote = [];
    const unsubSse = realtimeBus.subscribeRealtimeEvents((ev) => receivedRemote.push(ev));
    await new Promise((r) => setTimeout(r, 50));
    const pubCount = await redisClient.publishRedisChannel(
      'tm:realtime:events',
      JSON.stringify({
        originInstanceId: 'remote-replica-2',
        input: {
          type: 'stock.out_of_stock',
          payload: {
            productId: 'p-remote',
            sku: 'REM-1',
            productName: 'Remote Item',
            balanceAfter: 0,
            referenceCode: 'DH-REM-1',
          },
        },
      })
    );
    assert.equal(pubCount, true);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(receivedRemote.length, 1);
    assert.equal(receivedRemote[0].type, 'stock.out_of_stock');
    assert.equal(receivedRemote[0].payload.productId, 'p-remote');
    unsubSse();
  } finally {
    cacheInv.resetCacheInvalidationListenerForTests();
    realtimeBus.resetRealtimeBusForTests();
    redisClient.resetRedisAdapterForTests();
    for (const s of sockets) s.destroy();
    await new Promise((resolve) => server.close(resolve));
    if (prevRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = prevRedisUrl;
  }
});

// ---------------------------------------------------------------------------
// 18. @tuanmjnh/tm-data-contracts@0.1.1 Model <-> Contract Parity & Log Redaction
// ---------------------------------------------------------------------------
test('Shared data contracts parity: COLLECTION_REGISTRY matches tm-admin models & schemas parse admin docs', () => {
  const modelsDir = path.join(ROOT_DIR, 'server/models');
  const modelFiles = fs.readdirSync(modelsDir).filter((f) => f.endsWith('.ts'));
  const declaredCollections = new Set();
  for (const file of modelFiles) {
    const src = fs.readFileSync(path.join(modelsDir, file), 'utf8');
    const match = src.match(/collection:\s*['"]([^'"]+)['"]/);
    if (match) declaredCollections.add(match[1]);
  }

  // Every shared collection in COLLECTION_REGISTRY (except untyped `menus` & legacy `site_menus`)
  // must correspond to an active tm-admin Mongoose model collection name.
  const nonModelShared = new Set(['menus', 'site_menus']);
  for (const entry of COLLECTION_REGISTRY) {
    if (nonModelShared.has(entry.collectionName)) continue;
    assert.equal(
      declaredCollections.has(entry.collectionName),
      true,
      `Expected tm-admin model for shared collection "${entry.collectionName}"`
    );
  }

  const now = new Date().toISOString();

  // Config contracts
  assert.ok(
    SystemConfigDocSchema.parse({
      key: 'primary',
      publishToWebsite: true,
      defaultLocale: 'vi',
      supportedLocales: ['vi', 'en'],
      defaultCurrency: 'VND',
      supportedCurrencies: ['VND', 'USD'],
      createdAt: now,
      updatedAt: now,
    })
  );
  assert.ok(
    CompanyDocSchema.parse({
      key: 'primary',
      name: { vi: 'TM Studio', en: 'TM Studio' },
      email: 'hello@tmstudio.vn',
      phone: '0901234567',
      createdAt: now,
      updatedAt: now,
    })
  );
  assert.ok(
    LanguageDocSchema.parse({
      code: 'vi',
      name: 'Vietnamese',
      nativeName: 'Tiếng Việt',
      isActive: true,
      isDefault: true,
    })
  );

  // Navigation contracts
  assert.ok(
    MenuGroupDocSchema.parse({
      _id: '507f1f77bcf86cd799439011',
      name: 'Header Menu',
      position: 'header',
      isActive: true,
      isDeleted: false,
    })
  );
  assert.ok(
    MenuItemDocSchema.parse({
      _id: '507f1f77bcf86cd799439012',
      menuId: '507f1f77bcf86cd799439011',
      location: 'header',
      label: { vi: 'Sản phẩm', en: 'Products' },
      href: { vi: '/products', en: '/products' },
      linkType: 'internal',
      openInNewTab: false,
      sortOrder: 1,
      active: true,
    })
  );

  // Catalog & Content contracts
  assert.ok(
    CategoryDocSchema.parse({
      _id: '507f1f77bcf86cd799439013',
      type: 'product',
      name: { vi: 'Máy ảnh', en: 'Cameras' },
      slug: { vi: 'may-anh', en: 'cameras' },
      active: true,
      sortOrder: 1,
    })
  );
  assert.ok(
    ProductDocSchema.parse({
      _id: '507f1f77bcf86cd799439014',
      sku: 'CAM-001',
      name: { vi: 'Máy ảnh Pro', en: 'Camera Pro' },
      slug: { vi: 'may-anh-pro', en: 'camera-pro' },
      price: 15000000,
      costPrice: 11000000,
      stock: 5,
      status: 'active',
      isDeleted: false,
    })
  );
  assert.ok(
    PostDocSchema.parse({
      _id: '507f1f77bcf86cd799439015',
      title: { vi: 'Tin mới', en: 'News' },
      slug: { vi: 'tin-moi', en: 'news' },
      status: 'published',
      isDeleted: false,
    })
  );
  assert.ok(
    StaticPageDocSchema.parse({
      _id: '507f1f77bcf86cd799439016',
      title: { vi: 'Giới thiệu', en: 'About' },
      slug: { vi: 'gioi-thieu', en: 'about' },
      status: 'published',
      showInSitemap: true,
      isDeleted: false,
    })
  );
  assert.ok(
    ContentRedirectDocSchema.parse({
      _id: '507f1f77bcf86cd799439017',
      fromPath: '/old-link',
      toPath: '/new-link',
      matchType: 'exact',
      statusCode: 301,
      active: true,
    })
  );

  // Commerce contracts
  assert.ok(
    InquiryDocSchema.parse({
      _id: '507f1f77bcf86cd799439018',
      ticketCode: 'INQ-2026-0001',
      type: 'contact',
      customerName: 'Nguyen Van A',
      phone: '0901234567',
      subject: 'Tư vấn sản phẩm',
      message: 'Xin tư vấn sản phẩm',
      status: 'new',
    })
  );
  assert.ok(
    PromotionDocSchema.parse({
      _id: '507f1f77bcf86cd799439019',
      code: 'SAVE10',
      name: 'Save 10%',
      type: 'percent',
      value: 10,
      status: 'active',
    })
  );
  assert.ok(
    OrderAdminDocSchema.parse({
      _id: '507f1f77bcf86cd799439020',
      orderCode: 'DH-2026-0001',
      customerName: 'Tran B',
      customerPhone: '0909888777',
      channel: 'pos',
      status: 'confirmed',
      paymentStatus: 'paid',
      subtotal: 500000,
      discount: 50000,
      total: 450000,
      paidAmount: 450000,
      items: [
        {
          productId: '507f1f77bcf86cd799439014',
          sku: 'CAM-001',
          productName: 'Camera Pro',
          quantity: 1,
          unitPrice: 500000,
          lineTotal: 500000,
        },
      ],
    })
  );

  // MongoDB URI credential redaction via @tuanmjnh/tm-mongo@0.1.2
  const redacted = redactMongoUriCredentials(
    'Failed connecting to mongodb+srv://adminUser:SuperSecretP4ss@cluster0.example.mongodb.net/sen-tuan'
  );
  assert.equal(redacted.includes('SuperSecretP4ss'), false);
  assert.equal(redacted.includes('cluster0.example.mongodb.net'), true);
});

// ---------------------------------------------------------------------------
// 19. Menu Serialization, Group Location Precedence, Inactive Group Filtering & Safe Tree
// ---------------------------------------------------------------------------
test('Menu serialization & public bootstrap: group position wins over default location, inactive groups filtered, safe tree built', async () => {
  const { withStubs } = createTsHarness({
    mongoose: {
      Schema: class FakeSchema {
        index() {}
      },
      models: {},
    },
  });

  const menuItemMod = withStubs((load) => load('server/models/MenuItem.ts'));

  // Group position ('footer', 'quick') MUST win over Mongoose default location ('header')
  const footerDoc = {
    _id: 'item-footer-1',
    menuId: 'grp-footer',
    location: 'header', // schema default should NOT overwrite group position
    label: { vi: 'Chính sách bảo mật', en: 'Privacy Policy' },
    href: '/privacy',
    linkType: 'internal',
    sortOrder: 2,
    active: true,
  };
  const serializedFooter = menuItemMod.serializeMenuItem(
    footerDoc,
    new Map([
      ['grp-footer', 'footer'],
      ['grp-quick', 'quick'],
    ])
  );
  assert.equal(serializedFooter.location, 'footer');

  const quickDoc = {
    _id: 'item-quick-1',
    menuId: 'grp-quick',
    location: 'header',
    label: { vi: 'Hotline', en: 'Hotline' },
    href: 'tel:+84901234567',
    linkType: 'external',
    sortOrder: 1,
    active: true,
  };
  const serializedQuick = menuItemMod.serializeMenuItem(
    quickDoc,
    new Map([['grp-quick', 'quick']])
  );
  assert.equal(serializedQuick.location, 'quick');

  // buildPublicMenuTree (@tuanmjnh/tm-admin-contracts@0.2.1): deterministic sort, prune disabled subtree,
  // promote orphan, break cycles, sanitize unsafe schemes
  const tree = buildPublicMenuTree([
    { id: 'n2', parentId: null, location: 'header', label: 'B', href: '/b', linkType: 'internal', openInNewTab: false, sortOrder: 2, active: true },
    { id: 'n1', parentId: null, location: 'header', label: 'A', href: 'javascript:alert(1)', linkType: 'internal', openInNewTab: false, sortOrder: 1, active: true },
    { id: 'off', parentId: null, location: 'header', label: 'Hidden', href: '/hidden', linkType: 'internal', openInNewTab: false, sortOrder: 3, active: false },
    { id: 'off-child', parentId: 'off', location: 'header', label: 'Hidden Child', href: '/hidden-child', linkType: 'internal', openInNewTab: false, sortOrder: 1, active: true },
    { id: 'orphan', parentId: 'missing-parent', location: 'header', label: 'Orphan', href: '/orphan', linkType: 'internal', openInNewTab: false, sortOrder: 4, active: true },
    { id: 'cyc1', parentId: 'cyc2', location: 'header', label: 'Cycle 1', href: '/cyc1', linkType: 'internal', openInNewTab: false, sortOrder: 5, active: true },
    { id: 'cyc2', parentId: 'cyc1', location: 'header', label: 'Cycle 2', href: '/cyc2', linkType: 'internal', openInNewTab: false, sortOrder: 6, active: true },
  ]);
  assert.equal(tree[0].id, 'n1');
  assert.equal(tree[0].href, '/'); // unsafe javascript: sanitized to safe root path
  assert.equal(tree[1].id, 'n2');
  const allIds = [];
  const collectIds = (nodes) => {
    for (const n of nodes) {
      allIds.push(n.id);
      if (n.children) collectIds(n.children);
    }
  };
  collectIds(tree);
  assert.equal(allIds.includes('off'), false);
  assert.equal(allIds.includes('off-child'), false);
  assert.equal(allIds.includes('orphan'), true);
  assert.equal(allIds.includes('cyc1'), true);
  assert.equal(allIds.includes('cyc2'), true);

  // End-to-end bootstrap route test with stubbed MongoDB connection verifying inactive group filtering
  const fakeNext = makeFakeNextServer();
  const makeQuery = (rows) => ({
    sort() { return this; },
    limit() { return this; },
    select() { return this; },
    lean() { return Promise.resolve(rows); },
  });

  const fakeMenuGroups = [
    { _id: 'grp-header', name: 'Header', position: 'header', isActive: true, isDeleted: false },
    { _id: 'grp-footer-active', name: 'Footer', position: 'footer', isActive: true, isDeleted: false },
    { _id: 'grp-quick-active', name: 'Quick', position: 'quick', isActive: true, isDeleted: false },
    { _id: 'grp-disabled', name: 'Disabled Group', position: 'header', isActive: false, isDeleted: false },
    { _id: 'grp-deleted', name: 'Deleted Group', position: 'footer', isActive: true, isDeleted: true },
  ];
  const fakeMenuItems = [
    { _id: 'mi-1', menuId: 'grp-header', location: 'header', label: { vi: 'Trang chủ', en: 'Home' }, href: '/', linkType: 'internal', sortOrder: 1, active: true },
    { _id: 'mi-2', menuId: 'grp-footer-active', location: 'header', label: { vi: 'Liên hệ', en: 'Contact' }, href: '/contact', linkType: 'internal', sortOrder: 1, active: true },
    { _id: 'mi-3', menuId: 'grp-quick-active', location: 'header', label: { vi: 'Tư vấn', en: 'Support' }, href: '/support', linkType: 'internal', sortOrder: 1, active: true },
    { _id: 'mi-blocked-inactive', menuId: 'grp-disabled', location: 'header', label: { vi: 'Ẩn 1', en: 'Hidden 1' }, href: '/hidden-1', linkType: 'internal', sortOrder: 2, active: true },
    { _id: 'mi-blocked-deleted', menuId: 'grp-deleted', location: 'footer', label: { vi: 'Ẩn 2', en: 'Hidden 2' }, href: '/hidden-2', linkType: 'internal', sortOrder: 2, active: true },
  ];

  const fakeConn = {
    db: {
      collection(name) {
        if (name === 'menus') {
          return {
            find() {
              return {
                sort() {
                  return {
                    toArray: () => Promise.resolve(fakeMenuGroups),
                  };
                },
                toArray: () => Promise.resolve(fakeMenuGroups),
              };
            },
          };
        }
        return {
          estimatedDocumentCount: () => Promise.resolve(0),
          findOne: () => Promise.resolve(null),
          find() {
            return {
              sort() {
                return {
                  toArray: () => Promise.resolve([]),
                };
              },
              toArray: () => Promise.resolve([]),
            };
          },
        };
      },
    },
  };

  const bootHarness = createTsHarness({
    'next/server': fakeNext,
    '@/server/db/mongodb': { getMongoConnection: async () => fakeConn },
    '@/server/security/rateLimit': { checkRateLimit: () => ({ allowed: true, remaining: 119, retryAfterSec: 0 }) },
    '@/server/db/legacyCompat': {
      loadCompatSystemConfig: async () => ({
        config: {
          key: 'primary',
          publishToWebsite: true,
          defaultLocale: 'vi',
          supportedLocales: ['vi', 'en'],
          defaultCurrency: 'VND',
          supportedCurrencies: ['VND'],
        },
      }),
      loadCompatCompany: async () => ({
        company: {
          key: 'primary',
          name: { vi: 'TM Co', en: 'TM Co' },
          brandName: 'TM Studio',
          phone: '0901234567',
          address: 'Ho Chi Minh City',
          email: 'info@tm.vn',
          taxCode: 'PRIVATE-TAX',
        },
      }),
      loadCompatLanguages: async () => [
        { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', isDefault: true, isActive: true },
        { code: 'en', name: 'English', nativeName: 'English', isDefault: false, isActive: true },
      ],
      normalizeLocalizedRecord: (val) => (val && typeof val === 'object' ? val : { vi: String(val ?? '') }),
    },
    '@/server/models/MenuItem': {
      ...menuItemMod,
      getMenuItemModel: () => ({
        find: () => makeQuery(fakeMenuItems),
      }),
    },
    '@/server/models/Category': {
      getCategoryModel: () => ({
        find: () => makeQuery([]),
      }),
    },
  });

  const bootRoute = bootHarness.withStubs((load) => load('app/api/v1/public/bootstrap/route.ts'));
  const bootUrl = 'https://admin.example.com/api/v1/public/bootstrap?locale=en';
  const res = await bootRoute.GET({
    ...makeFakeRequest({ url: bootUrl }),
    nextUrl: new URL(bootUrl),
  });
  assert.equal(res.status, 200);
  const payload = res.body;

  // Contract schema + zero private field leakage
  PublicBootstrapResponseSchema.parse(payload);
  assertNoPrivatePublicFields(payload);

  // Group filtering + location precedence assertions
  assert.deepEqual(payload.menus.header.map((i) => i.id), ['mi-1']);
  assert.deepEqual(payload.menus.footer.map((i) => i.id), ['mi-2']);
  assert.deepEqual(payload.menus.quick.map((i) => i.id), ['mi-3']);
  assert.equal(payload.menus.header[0].label, 'Home'); // locale='en' resolved
  assert.equal(payload.menus.footer[0].location, 'footer');
  assert.equal(payload.menus.quick[0].location, 'quick');
});

// ---------------------------------------------------------------------------
// 20. Commerce Interoperability: OrderSiteCompatDoc <-> tm-admin Order Reader
// ---------------------------------------------------------------------------
test('Order interoperability: tm-admin serializeOrder reads both OrderSiteCompatDoc and OrderAdminDoc cleanly', () => {
  const { withStubs } = createTsHarness({
    mongoose: {
      Schema: class FakeSchema { index() {} },
      models: {},
    },
  });

  const orderService = withStubs((load) => load('server/services/orderService.ts'));

  // 1. Validate canonical OrderSiteCompatDoc created by tm-site
  const siteCompatOrder = {
    _id: '507f1f77bcf86cd799439055',
    orderCode: 'WEB-2026-8899',
    status: 'delivered',
    paymentStatus: 'paid',
    paymentMethod: 'bank_transfer',
    source: 'tm-site',
    customerName: 'Le Minh C',
    customerPhone: '0909-123-456',
    promoCode: 'TMSITE10',
    subtotal: 2000000,
    discountAmount: 200000,
    shippingFee: 30000,
    total: 1830000,
    grandTotal: 1830000,
    itemCount: 2,
    shippingCity: 'Ho Chi Minh',
    shippingAddress: {
      fullName: 'Le Minh C',
      phone: '0909-123-456',
      email: 'c@example.com',
      address: '123 Nguyen Hue, Q1',
      city: 'Ho Chi Minh',
    },
    items: [
      {
        productId: '507f1f77bcf86cd799439014',
        sku: 'CAM-001',
        name: 'Camera Pro',
        variantLabel: 'Matte Black',
        quantity: 2,
        unitPrice: 1000000,
      },
    ],
    createdAt: new Date('2026-12-08T01:00:00.000Z'),
    updatedAt: new Date('2026-12-08T02:00:00.000Z'),
  };

  // Must parse canonical OrderSiteCompatDocSchema from @tuanmjnh/tm-data-contracts@0.1.1
  OrderSiteCompatDocSchema.parse({
    ...siteCompatOrder,
    createdAt: siteCompatOrder.createdAt.toISOString(),
    updatedAt: siteCompatOrder.updatedAt.toISOString(),
  });

  const serializedSite = orderService.serializeOrder(siteCompatOrder);
  assert.equal(serializedSite.orderCode, 'WEB-2026-8899');
  assert.equal(serializedSite.status, 'completed'); // delivered -> completed
  assert.equal(serializedSite.channel, 'website'); // source: 'tm-site' -> website
  assert.equal(serializedSite.customerName, 'Le Minh C');
  assert.equal(serializedSite.customerPhone, '0909-123-456');
  assert.equal(normalizePhoneDigits(serializedSite.customerPhone), '0909123456');
  assert.equal(serializedSite.discount, 200000);
  assert.equal(serializedSite.total, 1830000);
  assert.equal(serializedSite.items.length, 1);
  assert.equal(serializedSite.items[0].productName, 'Camera Pro (Matte Black)');
  assert.equal(serializedSite.items[0].lineTotal, calculateOrderLineTotal(2, 1000000));
  assert.equal(serializedSite.items[0].lineTotal, 2000000);

  // Also handles sparse legacy site orders using code / shippingAddress / grandTotal fallback
  const sparseSiteSerialized = orderService.serializeOrder({
    _id: '507f1f77bcf86cd799439057',
    code: 'WEB-SPARSE-1',
    status: 'delivered',
    source: 'tm-site',
    discountAmount: 50000,
    grandTotal: 450000,
    shippingAddress: { fullName: 'Sparse Buyer', phone: '0988777666' },
    items: [{ sku: 'SKU-1', name: 'Tripod', quantity: 1, unitPrice: 500000 }],
  });
  assert.equal(sparseSiteSerialized.orderCode, 'WEB-SPARSE-1');
  assert.equal(sparseSiteSerialized.customerName, 'Sparse Buyer');
  assert.equal(sparseSiteSerialized.customerPhone, '0988777666');
  assert.equal(sparseSiteSerialized.discount, 50000);
  assert.equal(sparseSiteSerialized.total, 450000);
  assert.equal(sparseSiteSerialized.status, 'completed');

  // 2. Standard OrderAdminDoc continues to serialize identically with zero regression
  const adminOrder = {
    _id: '507f1f77bcf86cd799439056',
    orderCode: 'DH-2026-0042',
    customerName: 'Pham D',
    customerPhone: '0912345678',
    channel: 'pos',
    status: 'confirmed',
    paymentStatus: 'partial',
    subtotal: 1500000,
    discount: 100000,
    total: 1400000,
    paidAmount: 500000,
    items: [
      {
        productId: '507f1f77bcf86cd799439014',
        sku: 'CAM-001',
        productName: 'Camera Pro',
        quantity: 3,
        unitPrice: 500000,
        lineTotal: 1500000,
      },
    ],
  };
  const serializedAdmin = orderService.serializeOrder(adminOrder);
  assert.equal(serializedAdmin.orderCode, 'DH-2026-0042');
  assert.equal(serializedAdmin.channel, 'pos');
  assert.equal(serializedAdmin.status, 'confirmed');
  assert.equal(serializedAdmin.discount, 100000);
  assert.equal(serializedAdmin.total, 1400000);
  assert.equal(serializedAdmin.paidAmount, 500000);
  assert.equal(serializedAdmin.items[0].productName, 'Camera Pro');
  assert.equal(serializedAdmin.items[0].lineTotal, 1500000);
});

test('Responsive image loader (lib/imageUrl.ts): presets, Cloudinary/CDN/Next.js sizing, lightbox HD vs raw, and XSS sanitization', () => {
  const harness = createTsHarness({});
  const imageUrl = harness.withStubs((load) => load('lib/imageUrl.ts'));

  // 1. Width snapping matches next.config.ts allowed widths
  assert.equal(imageUrl.snapImageWidth(40), 64);
  assert.equal(imageUrl.snapImageWidth(128), 128);
  assert.equal(imageUrl.snapImageWidth(350), 384);
  assert.equal(imageUrl.snapImageWidth(1920), 1920);
  assert.equal(imageUrl.snapImageWidth(5000), 2048);

  // 2. Local media routes optimize through /_next/image with snapped widths
  const localThumb = imageUrl.getOptimizedImageUrl('/api/media/file/products/camera.jpg', {
    preset: 'thumb',
  });
  assert.equal(
    localThumb,
    '/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fproducts%2Fcamera.jpg&w=128&q=75'
  );
  const localLightbox = imageUrl.getLightboxImageUrl(
    { src: '/api/media/file/products/camera.jpg' },
    'hd'
  );
  assert.equal(
    localLightbox,
    '/_next/image?url=%2Fapi%2Fmedia%2Ffile%2Fproducts%2Fcamera.jpg&w=1920&q=90'
  );
  assert.equal(
    imageUrl.getLightboxImageUrl({ src: '/api/media/file/products/camera.jpg' }, 'original'),
    '/api/media/file/products/camera.jpg'
  );

  // 3. Cloudinary native transforms (avoids duplicate transform segments & uses q_auto:best for lightbox)
  const cloudBase = 'https://res.cloudinary.com/demo/image/upload/v1700000/shop/hero.jpg';
  assert.equal(
    imageUrl.getOptimizedImageUrl(cloudBase, { preset: 'card' }),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_78,c_limit,w_384/v1700000/shop/hero.jpg'
  );
  const cloudAlreadyTransformed =
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_80,w_200/v1700000/shop/hero.jpg';
  assert.equal(
    imageUrl.getLightboxImageUrl({ src: cloudAlreadyTransformed }, 'hd'),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:best,c_limit,w_1920/v1700000/shop/hero.jpg'
  );

  // 4. External CDN resizing (Unsplash & Picsum) and pass-through for SVG / unknown external hosts
  const unsplash = imageUrl.getOptimizedImageUrl('https://images.unsplash.com/photo-123', {
    preset: 'card',
  });
  assert.ok(unsplash.includes('w=384'));
  assert.ok(unsplash.includes('auto=format'));
  assert.equal(
    imageUrl.getOptimizedImageUrl('/assets/brand/logo.svg', { preset: 'card' }),
    '/assets/brand/logo.svg'
  );
  assert.equal(
    imageUrl.getOptimizedImageUrl('https://cdn.unknown-host.test/img.jpg', { preset: 'card' }),
    'https://cdn.unknown-host.test/img.jpg'
  );

  // 5. Responsive srcSet generated only for resizable URLs
  const srcSet = imageUrl.buildImageSrcSet('/api/media/file/products/camera.jpg', {
    preset: 'card',
  });
  assert.ok(typeof srcSet === 'string' && srcSet.includes('256w') && srcSet.includes('640w'));
  assert.equal(imageUrl.buildImageSrcSet('/assets/brand/logo.svg', { preset: 'card' }), undefined);
  assert.equal(
    imageUrl.buildImageSrcSet('https://cdn.unknown-host.test/img.jpg', { preset: 'card' }),
    undefined
  );

  // 6. XSS / unsafe scheme rejection & gallery normalization
  assert.equal(imageUrl.sanitizeImageSrc('javascript:alert(1)'), '');
  assert.equal(imageUrl.sanitizeImageSrc('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(imageUrl.sanitizeImageSrc('//evil.example.com/a.jpg'), '');
  assert.equal(
    imageUrl.sanitizeImageSrc('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo='
  );

  const normalized = imageUrl.normalizeLightboxItems(
    [
      '/api/media/file/a.jpg',
      'javascript:alert(1)',
      { src: '/api/media/file/b.jpg', fullSrc: '/api/media/file/b-full.jpg', title: 'Photo B' },
      null,
    ],
    'Fallback'
  );
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].alt, 'Fallback');
  assert.equal(normalized[1].fullSrc, '/api/media/file/b-full.jpg');
  assert.equal(normalized[1].title, 'Photo B');
});

/** Helper to construct a minimal valid GLB v2 buffer for unit testing */
function buildMinimalValidGlbBuffer() {
  const jsonText = JSON.stringify({ asset: { version: '2.0' } });
  const rawJsonBytes = Buffer.from(jsonText, 'utf8');
  const paddedLen = (rawJsonBytes.length + 3) & ~3;
  const jsonChunk = Buffer.alloc(paddedLen, 0x20); // JSON chunk padded with spaces
  rawJsonBytes.copy(jsonChunk);

  const totalLen = 12 + 8 + paddedLen;
  const buf = Buffer.alloc(totalLen);
  buf.write('glTF', 0, 4, 'ascii');
  buf.writeUInt32LE(2, 4); // version 2
  buf.writeUInt32LE(totalLen, 8);
  buf.writeUInt32LE(paddedLen, 12);
  buf.writeUInt32LE(0x4e4f534a, 16); // JSON chunk type
  jsonChunk.copy(buf, 20);
  return buf;
}

/** Helper to construct a minimal valid uncompressed ZIP (USDZ) buffer with given filenames */
function buildMinimalZipBuffer(fileNames) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const name of fileNames) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.from('PXR-USDC-DUMMY', 'utf8');

    const local = Buffer.alloc(30 + nameBuf.length + dataBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);
    dataBuf.copy(local, 30 + nameBuf.length);
    localParts.push(local);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralDirSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(fileNames.length, 8);
  eocd.writeUInt16LE(fileNames.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

test('tm-data-contracts@0.2.0+: schema version 1.2.0, Company addresses, Product model3d, and Media/Usage schemas', () => {
  assert.equal(DATA_CONTRACT_SCHEMA_VERSION, '1.2.0');
  assert.ok(MEDIA_PRIVATE_FIELDS.includes('providerMeta'));

  const collectionNames = new Set(COLLECTION_REGISTRY.map((c) => c.collectionName));
  assert.ok(collectionNames.has('media_assets'));
  assert.ok(collectionNames.has('companies'));
  assert.ok(collectionNames.has('products'));

  // Company with structured addresses[] + mapEmbed and legacy scalar address
  const companyParsed = CompanyDocSchema.parse({
    companyName: { vi: 'Sen Tuan', en: 'Sen Tuan' },
    address: '123 Nguyen Hue, Q1, TP.HCM',
    addresses: [
      {
        id: 'loc-hq',
        label: { vi: 'Trụ sở chính', en: 'Headquarters' },
        address: { vi: '123 Nguyễn Huệ, Q1', en: '123 Nguyen Hue, D1' },
        mapEmbed: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3',
        isDefault: true,
        isActive: true,
        sortOrder: 0,
      },
    ],
  });
  assert.equal(companyParsed.addresses.length, 1);
  assert.ok(companyParsed.addresses[0].mapEmbed?.startsWith('https://www.google.com/maps/embed'));

  // Product with model3d
  const productParsed = ProductDocSchema.parse({
    sku: 'DESK-3D-01',
    name: { vi: 'Bàn làm việc 3D', en: '3D Desk' },
    slug: { vi: 'ban-lam-viec-3d', en: '3d-desk' },
    price: 4500000,
    model3d: {
      url: '/api/media/file/models/desk.glb',
      format: 'glb',
      posterUrl: '/api/media/file/images/desk-poster.webp',
      autoRotate: true,
      cameraControls: true,
    },
  });
  assert.equal(productParsed.model3d?.format, 'glb');

  // MediaAsset (model3d) & MediaAssetUsage schemas
  const assetParsed = MediaAssetDocSchema.parse({
    filename: 'desk.glb',
    url: '/api/media/file/models/desk.glb',
    mimeType: 'model/gltf-binary',
    resourceType: 'model3d',
    provider: 'local',
    size: 102400,
    sizeBytes: 102400,
    extension: 'glb',
    format: 'glb',
    status: 'ready',
    version: 1,
    isDeleted: false,
  });
  assert.equal(assetParsed.resourceType, 'model3d');

  const usageParsed = MediaAssetUsageDocSchema.parse({
    assetId: '507f1f77bcf86cd799439011',
    ownerCollection: 'products',
    ownerId: '507f1f77bcf86cd799439012',
    fieldPath: 'model3d.url',
    role: 'primary',
  });
  assert.equal(usageParsed.role, 'primary');
});

test('Company multi-addresses & Google Maps Embed validation: iframe extraction, SSRF/XSS rejection, default invariant', () => {
  const harness = createTsHarness({});
  const { mapsEmbed, schemas } = harness.withStubs((load) => ({
    mapsEmbed: load('lib/mapsEmbed.ts'),
    schemas: load('server/validation/schemas.ts'),
  }));

  const validEmbedUrl = 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3919.4!2d106.7!3d10.7';
  const validIframe = `<iframe src="${validEmbedUrl}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>`;

  assert.equal(mapsEmbed.isTrustedGoogleMapsEmbedUrl(validEmbedUrl), true);
  assert.deepEqual(mapsEmbed.extractGoogleMapsEmbedUrl(validEmbedUrl), {
    ok: true,
    url: validEmbedUrl,
    extractedFromIframe: false,
  });
  assert.deepEqual(mapsEmbed.extractGoogleMapsEmbedUrl(validIframe), {
    ok: true,
    url: validEmbedUrl,
    extractedFromIframe: true,
  });

  // Reject unsafe schemes, non-Google hosts, non-embed Google URLs, and raw HTML XSS
  assert.equal(mapsEmbed.extractGoogleMapsEmbedUrl('javascript:alert(1)').ok, false);
  assert.equal(mapsEmbed.extractGoogleMapsEmbedUrl('http://www.google.com/maps/embed?pb=1').ok, false);
  assert.equal(mapsEmbed.extractGoogleMapsEmbedUrl('https://evil.example.com/maps/embed?pb=1').ok, false);
  assert.equal(mapsEmbed.extractGoogleMapsEmbedUrl('https://www.google.com/maps/place/Hanoi').ok, false);
  assert.equal(mapsEmbed.extractGoogleMapsEmbedUrl('<script>alert(1)</script>').ok, false);

  // Normalization enforces at most 1 active default and preserves legacy scalar fallback
  const normalized = mapsEmbed.normalizeCompanyAddresses([
    { id: 'a', label: { vi: 'CN 1' }, address: { vi: '100 Lê Lợi' }, isDefault: true, isActive: false },
    { id: 'b', label: { vi: 'CN 2' }, address: { vi: '200 Hai Bà Trưng' }, isDefault: true, isActive: true },
    { id: 'c', label: { vi: 'CN 3' }, address: { vi: '300 Điện Biên Phủ' }, isDefault: true, isActive: true },
  ]);
  assert.equal(normalized.filter((x) => x.isDefault).length, 1);
  assert.equal(normalized.find((x) => x.isDefault)?.id, 'b');
  assert.equal(mapsEmbed.derivePrimaryAddressString(normalized, 'Legacy Address'), '200 Hai Bà Trưng');

  // Legacy scalar address fallback when addresses[] is empty
  assert.equal(mapsEmbed.normalizeCompanyAddresses([]).length, 0);
  assert.equal(mapsEmbed.derivePrimaryAddressString([], '456 Trần Hưng Đạo, Q5'), '456 Trần Hưng Đạo, Q5');

  // Zod schema accepts valid addresses[] and rejects invalid mapEmbed URL
  const okPayload = schemas.updateCompanySchema.safeParse({
    companyName: { vi: 'Sen Tuan', en: 'Sen Tuan' },
    brandName: 'Sen Tuan',
    about: { vi: 'Giới thiệu', en: 'About' },
    addresses: [
      {
        id: 'hq',
        label: { vi: 'Trụ sở', en: 'HQ' },
        address: { vi: '123 Nguyễn Huệ', en: '123 Nguyen Hue' },
        mapEmbed: validEmbedUrl,
        isDefault: true,
        isActive: true,
        sortOrder: 0,
      },
    ],
  });
  assert.equal(okPayload.success, true);

  const badPayload = schemas.updateCompanySchema.safeParse({
    companyName: { vi: 'Sen Tuan', en: 'Sen Tuan' },
    brandName: 'Sen Tuan',
    about: { vi: 'Giới thiệu', en: 'About' },
    addresses: [
      {
        id: 'hq',
        label: { vi: 'Trụ sở' },
        address: { vi: '123 Nguyễn Huệ' },
        mapEmbed: 'https://evil.example/embed',
      },
    ],
  });
  assert.equal(badPayload.success, false);
});

test('3D binary container validation (GLB/glTF/USDZ) blocks spoofed files, traversal, and unsafe URIs', () => {
  const harness = createTsHarness({});
  const { m3d, storage } = harness.withStubs((load) => ({
    m3d: load('server/media/model3dValidation.ts'),
    storage: load('server/media/storage.ts'),
  }));

  // 1. GLB validation
  const validGlb = buildMinimalValidGlbBuffer();
  assert.equal(m3d.validateGlbBuffer(validGlb).ok, true);
  assert.equal(m3d.validateGlbBuffer(Buffer.from('<html><script>alert(1)</script></html>')).ok, false);
  assert.equal(m3d.validateGlbBuffer(Buffer.from('<svg onload=alert(1)></svg>')).ok, false);
  assert.equal(m3d.validateGlbBuffer(validGlb.subarray(0, 10)).ok, false);

  // 2. glTF JSON validation
  const validGltf = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      buffers: [{ uri: 'data:application/octet-stream;base64,AAAA', byteLength: 3 }],
      images: [{ uri: 'https://cdn.example.com/textures/wood.webp' }],
    })
  );
  assert.equal(m3d.validateGltfJsonBuffer(validGltf).ok, true);

  const badJsUriGltf = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      images: [{ uri: 'javascript:alert(1)' }],
    })
  );
  assert.equal(m3d.validateGltfJsonBuffer(badJsUriGltf).ok, false);

  const badPrivateIpGltf = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      images: [{ uri: 'https://127.0.0.1/secret.png' }],
    })
  );
  assert.equal(m3d.validateGltfJsonBuffer(badPrivateIpGltf).ok, false);

  const badTraversalGltf = Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      buffers: [{ uri: '../../etc/passwd', byteLength: 10 }],
    })
  );
  assert.equal(m3d.validateGltfJsonBuffer(badTraversalGltf).ok, false);

  // 3. USDZ ZIP validation
  const validUsdz = buildMinimalZipBuffer(['scene.usdc', 'textures/albedo.png']);
  assert.equal(m3d.validateUsdzBuffer(validUsdz).ok, true);

  const badHtmlUsdz = buildMinimalZipBuffer(['scene.usdc', 'payload.html']);
  assert.equal(m3d.validateUsdzBuffer(badHtmlUsdz).ok, false);

  const badTraversalUsdz = buildMinimalZipBuffer(['../evil.usdc']);
  assert.equal(m3d.validateUsdzBuffer(badTraversalUsdz).ok, false);

  // 4. Storage detectVerifiedMime recognizes valid .glb and rejects HTML masquerading as .glb
  const verifiedGlb = storage.detectVerifiedMime(validGlb, 'application/octet-stream', 'chair.glb');
  assert.equal(verifiedGlb?.mimeType, 'model/gltf-binary');
  assert.equal(verifiedGlb?.resourceType, 'model3d');
  assert.equal(
    storage.detectVerifiedMime(Buffer.from('<html>not a glb</html>'), 'model/gltf-binary', 'chair.glb'),
    null
  );
});

test('Product model3d validation, Media usage 409 delete guard, providerMeta privacy & AI capabilities', async () => {
  const mediaId = '660000000000000000000777';
  const mediaDocs = [
    {
      _id: mediaId,
      filename: 'chair.glb',
      url: '/api/media/file/models/chair.glb',
      mimeType: 'model/gltf-binary',
      resourceType: 'model3d',
      provider: 'local',
      size: 4096,
      sizeBytes: 4096,
      extension: 'glb',
      format: 'glb',
      status: 'active',
      version: 1,
      isDeleted: false,
      providerMeta: { secretBucketToken: 'internal-only' },
    },
  ];
  const usageRows = [
    {
      assetId: mediaId,
      ownerCollection: 'products',
      ownerId: '660000000000000000000888',
      fieldPath: 'model3d.url',
      role: 'model3d',
      ownerLabel: 'Chair 3D',
    },
  ];

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/db/mongodb': {
      getMongoConnection: async () => ({ mock: true }),
    },
    '@/server/auth/guard': {
      requireWorkspacePermission: async () => ({
        ok: true,
        user: { id: 'u1', email: 'admin@test.local', displayName: 'Admin', role: 'admin', roleCodes: ['admin'] },
      }),
    },
    '@/server/audit/recordAudit': { recordAuditLog: async () => {} },
    '@/server/models/MediaAsset': {
      getMediaAssetModel: () => ({
        findById: (id) => ({
          lean: async () => mediaDocs.find((d) => String(d._id) === String(id)) ?? null,
        }),
        findByIdAndUpdate: (id, { $set }) => ({
          lean: async () => {
            const doc = mediaDocs.find((d) => String(d._id) === String(id));
            if (!doc) return null;
            Object.assign(doc, $set);
            return doc;
          },
        }),
        findByIdAndDelete: (id) => ({
          lean: async () => {
            const idx = mediaDocs.findIndex((d) => String(d._id) === String(id));
            if (idx < 0) return null;
            const [removed] = mediaDocs.splice(idx, 1);
            return removed;
          },
        }),
      }),
      serializeMediaAsset: (doc) => ({
        id: String(doc._id),
        filename: doc.filename,
        url: doc.url,
        status: doc.status ?? 'active',
        isDeleted: Boolean(doc.isDeleted),
      }),
    },
    '@/server/models/MediaAssetUsage': {
      getMediaAssetUsageModel: () => ({
        find: (q) => ({
          sort: () => ({
            limit: () => ({
              lean: async () => usageRows.filter((u) => String(u.assetId) === String(q.assetId)),
            }),
            lean: async () => usageRows.filter((u) => String(u.assetId) === String(q.assetId)),
          }),
          lean: async () => usageRows.filter((u) => String(u.assetId) === String(q.assetId)),
        }),
        deleteMany: async () => ({ deletedCount: 0 }),
        insertMany: async () => [],
      }),
      serializeMediaAssetUsage: (doc) => ({
        assetId: doc.assetId,
        ownerCollection: doc.ownerCollection,
        ownerId: doc.ownerId,
        fieldPath: doc.fieldPath,
        role: doc.role,
        ownerLabel: doc.ownerLabel,
      }),
    },
    '@/server/media/storage': {
      deleteMediaFromStorage: async () => {},
    },
    '@/server/providers/runtime': {
      resolveProviderRuntime: async (key) =>
        key === 'ai:gemini'
          ? {
              providerKey: 'ai:gemini',
              category: 'ai',
              enabled: true,
              status: 'connected',
              secrets: { apiKey: 'AIza-TOP-SECRET-NEVER-LEAK' },
              config: { model: 'gemini-2.5-flash' },
            }
          : {
              providerKey: key,
              category: 'ai',
              enabled: false,
              status: 'disconnected',
              secrets: {},
              config: {},
            },
      listProviderConfigsForRuntime: async () => [
        {
          providerKey: 'gemini',
          category: 'ai',
          displayName: 'Google AI',
          enabled: true,
          status: 'connected',
          secrets: { apiKey: 'AIza-TOP-SECRET-NEVER-LEAK' },
          config: { model: 'gemini-2.5-flash' },
        },
      ],
    },
  });

  const { schemas, mediaModelReal, mediaIdRoute, aiCaps } = harness.withStubs((load) => ({
    schemas: load('server/validation/schemas.ts'),
    mediaModelReal: load('server/models/MediaAsset.ts'),
    mediaIdRoute: load('app/api/media/[id]/route.ts'),
    aiCaps: load('server/ai/mediaCapabilities.ts'),
  }));

  // 1. Product without model3d remains valid
  assert.equal(
    schemas.createProductSchema.safeParse({ sku: 'DESK-01', name: { vi: 'Bàn gỗ' }, price: 1000000 })
      .success,
    true
  );
  // Product with valid model3d passes
  assert.equal(
    schemas.createProductSchema.safeParse({
      sku: 'CHAIR-3D-01',
      name: { vi: 'Ghế 3D' },
      price: 2000000,
      model3d: {
        url: '/api/media/file/models/chair.glb',
        format: 'glb',
        posterUrl: '/api/media/file/images/chair.webp',
      },
    }).success,
    true
  );
  // Product with model3d missing required posterUrl fails
  assert.equal(
    schemas.createProductSchema.safeParse({
      sku: 'CHAIR-3D-BAD',
      name: { vi: 'Ghế 3D lỗi' },
      price: 2000000,
      model3d: {
        url: '/api/media/file/models/chair.glb',
        format: 'glb',
        posterUrl: '',
      },
    }).success,
    false
  );

  // 2. serializeMediaAsset omits private providerMeta
  const serializedMedia = mediaModelReal.serializeMediaAsset(mediaDocs[0]);
  assert.equal('providerMeta' in serializedMedia, false);

  // 3. DELETE /api/media/[id] returns 409 Conflict when asset is referenced
  const conflictRes = await mediaIdRoute.DELETE(
    makeFakeRequest({ method: 'DELETE', headers: { 'x-forwarded-for': '127.0.0.1' } }),
    { params: Promise.resolve({ id: mediaId }) }
  );
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.inUse, true);
  assert.equal(conflictRes.body.usageCount, 1);
  assert.equal(conflictRes.body.usages[0].ownerCollection, 'products');

  // 4. DELETE /api/media/[id]?archive=true soft-archives safely even when referenced
  const archiveReq = makeFakeRequest({
    method: 'DELETE',
    headers: { 'x-forwarded-for': '127.0.0.1' },
    query: 'archive=true',
  });
  const archiveRes = await mediaIdRoute.DELETE(archiveReq, {
    params: Promise.resolve({ id: mediaId }),
  });
  assert.equal(archiveRes.status, 200);
  assert.equal(archiveRes.body.archived, true);
  assert.equal(mediaDocs[0].status, 'archived');
  assert.equal(mediaDocs[0].isDeleted, true);

  // 5. AI Media capability registry: model3d_generation is always false & no secret leaked
  const caps = await aiCaps.getConfiguredMediaAiCapabilities({});
  assert.equal(caps.capabilities.text_generation, true);
  assert.equal(caps.capabilities.model3d_generation, false);
  assert.equal(JSON.stringify(caps).includes('AIza-TOP-SECRET-NEVER-LEAK'), false);
});

test('Phase 1 In-House Multi-Stop Delivery Dispatch: allocation math, Zod schemas, 409 over-allocation guard, trip bundling & safe trip detach', async () => {
  const orderId = '660000000000000000000401';
  const stopId1 = '660000000000000000000501';
  const stopId2 = '660000000000000000000502';
  const tripId1 = '660000000000000000000601';

  const orderDocs = [
    {
      _id: orderId,
      orderCode: 'DH-2612-001',
      customerName: 'UBND Xã Hiệp Lực',
      status: 'confirmed',
      items: [
        { productId: 'p-loa', sku: 'LOA-KEO-01', productName: 'Loa kéo di động', quantity: 4 },
        { productId: 'p-tv', sku: 'TV-65-01', productName: 'Tivi 65 inch', quantity: 2 },
      ],
    },
  ];

  const dispatchDocs = [
    {
      _id: stopId1,
      dispatchCode: 'PG-2612-0001',
      orderId,
      orderCode: 'DH-2612-001',
      packageCode: 'GT-HL-01',
      investorName: 'UBND Xã Hiệp Lực',
      tripId: '',
      tripCode: '',
      stopOrder: 1,
      area: 'Xã Hiệp Lực',
      destinationName: 'Nhà văn hóa Thôn An Dật',
      deliveryAddress: 'Thôn An Dật, Xã Hiệp Lực',
      recipientName: 'Ông A',
      recipientPhone: '0901111111',
      installationNote: '',
      items: [
        {
          productId: 'p-loa',
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          spec: '',
          uom: 'cái',
          quantity: 3,
          deliveredQuantity: 0,
        },
      ],
      scheduledDate: '',
      timeSlot: 'all_day',
      deliveredAt: null,
      driverStaffId: '',
      driverName: '',
      driverPhone: '',
      installerNames: [],
      vehicleLabel: '',
      status: 'unscheduled',
      proofImages: [],
      note: '',
      activityLogs: [],
      createdAt: new Date('2026-12-10T08:00:00Z'),
      updatedAt: new Date('2026-12-10T08:00:00Z'),
    },
  ];

  const tripDocs = [];

  const harness = createTsHarness({
    'next/server': {
      NextResponse: {
        json: (body, init = {}) => ({
          status: init.status ?? 200,
          body,
          headers: new Map(Object.entries(init.headers ?? {})),
        }),
      },
    },
    mongoose: {
      Types: {
        ObjectId: {
          isValid: (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v),
        },
      },
    },
    '@/server/auth/guard': {
      requireWorkspacePermission: async () => ({
        ok: true,
        user: { id: 'admin-1', name: 'Admin', email: 'admin@test.local', role: 'admin' },
      }),
    },
    '@/server/db/mongodb': {
      getMongoConnection: async () => ({}),
    },
    '@/server/audit/recordAudit': {
      recordAuditLog: async () => {},
    },
    '@/server/observability/logger': {
      getRequestId: () => 'req-dispatch-test',
      logServerEvent: () => {},
    },
    '@/server/models/Order': {
      getOrderModel: () => ({
        findById: (id) => ({
          lean: async () => orderDocs.find((o) => String(o._id) === String(id)) ?? null,
        }),
        updateOne: async ({ _id }, { $set }) => {
          const found = orderDocs.find((o) => String(o._id) === String(_id));
          if (found) Object.assign(found, $set);
        },
      }),
    },
    '@/server/models/Staff': {
      getStaffModel: () => ({
        findById: () => ({ lean: async () => null }),
        find: () => ({ lean: async () => [] }),
      }),
    },
    '@/server/models/DeliveryDispatch': {
      getDeliveryDispatchModel: () => ({
        find: (q = {}) => {
          const filtered = dispatchDocs.filter((d) => {
            if (q.orderId && String(d.orderId) !== String(q.orderId)) return false;
            if (q.tripId && String(d.tripId) !== String(q.tripId)) return false;
            if (q.status?.$ne && d.status === q.status.$ne) return false;
            return true;
          });
          return {
            select: () => ({ lean: async () => filtered }),
            sort: () => ({
              skip: () => ({
                limit: () => ({ lean: async () => filtered }),
              }),
              lean: async () => filtered,
            }),
            lean: async () => filtered,
          };
        },
        countDocuments: async () => dispatchDocs.length,
        create: async (payload) => {
          const created = {
            _id: stopId2,
            ...payload,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          dispatchDocs.push(created);
          return created;
        },
        findByIdAndUpdate: (id, update) => ({
          lean: async () => {
            const found = dispatchDocs.find((d) => String(d._id) === String(id));
            if (!found) return null;
            if (update.$set) Object.assign(found, update.$set);
            if (update.$push?.activityLogs) {
              found.activityLogs = [...(found.activityLogs ?? []), update.$push.activityLogs];
            }
            return found;
          },
        }),
        updateOne: async (filter, update) => {
          const found = dispatchDocs.find((d) => String(d._id) === String(filter._id));
          if (found && update.$set) Object.assign(found, update.$set);
          return { modifiedCount: found ? 1 : 0 };
        },
        updateMany: async (filter, update) => {
          let modified = 0;
          for (const d of dispatchDocs) {
            const matchIds =
              !filter._id?.$in || filter._id.$in.some((id) => String(id) === String(d._id));
            const matchTrip = !filter.tripId || String(d.tripId) === String(filter.tripId);
            const matchStatusIn =
              !filter.status?.$in || filter.status.$in.includes(d.status);
            if (matchIds && matchTrip && matchStatusIn) {
              if (update.$set) Object.assign(d, update.$set);
              modified += 1;
            }
          }
          return { modifiedCount: modified };
        },
      }),
      serializeDeliveryDispatch: (doc) => ({
        id: String(doc._id),
        dispatchCode: doc.dispatchCode,
        orderId: doc.orderId ?? '',
        orderCode: doc.orderCode ?? '',
        tripId: doc.tripId ?? '',
        tripCode: doc.tripCode ?? '',
        destinationName: doc.destinationName,
        items: doc.items ?? [],
        status: doc.status,
      }),
    },
    '@/server/models/DeliveryTrip': {
      getDeliveryTripModel: () => ({
        findById: (id) => ({
          lean: async () => tripDocs.find((t) => String(t._id) === String(id)) ?? null,
        }),
        create: async (payload) => {
          const created = {
            _id: tripId1,
            ...payload,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          created.toObject = () => created;
          tripDocs.push(created);
          return created;
        },
        findByIdAndDelete: (id) => ({
          lean: async () => {
            const idx = tripDocs.findIndex((t) => String(t._id) === String(id));
            if (idx < 0) return null;
            const [removed] = tripDocs.splice(idx, 1);
            return removed;
          },
        }),
      }),
      serializeDeliveryTrip: (doc, summary) => ({
        id: String(doc._id),
        tripCode: doc.tripCode,
        title: doc.title,
        scheduledDate: doc.scheduledDate,
        status: doc.status,
        stopCount: summary?.totalStops ?? 0,
      }),
    },
  });

  const { alloc, schemas, dispatchesRoute, tripsRoute, tripIdRoute } = harness.withStubs(
    (load) => ({
      alloc: load('server/shipping/dispatchAllocation.ts'),
      schemas: load('server/validation/schemas.ts'),
      dispatchesRoute: load('app/api/shipping/dispatches/route.ts'),
      tripsRoute: load('app/api/shipping/trips/route.ts'),
      tripIdRoute: load('app/api/shipping/trips/[id]/route.ts'),
    })
  );

  // 1. Pure multi-stop allocation math: 4 Loa kéo split across 4 villages -> remaining 0; 5th blocked
  const fourVillageDispatches = [1, 2, 3, 4].map((n) => ({
    _id: `d-${n}`,
    status: 'scheduled',
    items: [{ productId: 'p-loa', sku: 'LOA-KEO-01', productName: 'Loa kéo di động', quantity: 1 }],
  }));
  const summaryFull = alloc.computeOrderAllocationSummary(
    orderDocs[0].items,
    fourVillageDispatches
  );
  const loaSummary = summaryFull.find((x) => x.sku === 'LOA-KEO-01');
  assert.equal(loaSummary.orderedQty, 4);
  assert.equal(loaSummary.allocatedQty, 4);
  assert.equal(loaSummary.remainingQty, 0);

  const fifthVillageCheck = alloc.validateDispatchItemAllocation(
    orderDocs[0].items,
    [{ productId: 'p-loa', sku: 'LOA-KEO-01', productName: 'Loa kéo di động', quantity: 1 }],
    fourVillageDispatches
  );
  assert.equal(fifthVillageCheck.ok, false);
  assert.equal(fifthVillageCheck.overAllocated.length, 1);
  assert.equal(fifthVillageCheck.overAllocated[0].remaining, 0);

  // Cancelling stop #4 restores remainingQty = 1
  const withCancelled = fourVillageDispatches.map((d, idx) =>
    idx === 3 ? { ...d, status: 'cancelled' } : d
  );
  const afterCancelCheck = alloc.validateDispatchItemAllocation(
    orderDocs[0].items,
    [{ productId: 'p-loa', sku: 'LOA-KEO-01', productName: 'Loa kéo di động', quantity: 1 }],
    withCancelled
  );
  assert.equal(afterCancelCheck.ok, true);

  // Editing stop #1 excludes itself via excludeDispatchId
  const editSelfCheck = alloc.validateDispatchItemAllocation(
    orderDocs[0].items,
    [{ productId: 'p-loa', sku: 'LOA-KEO-01', productName: 'Loa kéo di động', quantity: 1 }],
    fourVillageDispatches,
    'd-1'
  );
  assert.equal(editSelfCheck.ok, true);

  // 2. Zod schemas reject empty items, bad dates, and javascript: proof URLs
  assert.equal(
    schemas.createDeliveryDispatchSchema.safeParse({
      destinationName: 'Thôn A',
      items: [],
    }).success,
    false
  );
  assert.equal(
    schemas.createDeliveryDispatchSchema.safeParse({
      destinationName: 'Thôn A',
      scheduledDate: '12/10/2026',
      items: [{ productName: 'Loa kéo', quantity: 1 }],
    }).success,
    false
  );
  assert.equal(
    schemas.createDeliveryDispatchSchema.safeParse({
      destinationName: 'Thôn A',
      proofImages: ['javascript:alert(1)'],
      items: [{ productName: 'Loa kéo', quantity: 1 }],
    }).success,
    false
  );
  assert.equal(
    schemas.createDeliveryDispatchSchema.safeParse({
      destinationName: 'Nhà văn hóa Thôn B',
      scheduledDate: '2026-12-15',
      proofImages: ['/api/media/file/documents/bbbg-01.jpg'],
      items: [{ productName: 'Loa kéo di động', quantity: 1 }],
    }).success,
    true
  );
  assert.equal(
    schemas.createDeliveryTripSchema.safeParse({
      title: 'Tuyến Xã Hiệp Lực',
      scheduledDate: '2026-12-15',
      timeSlot: 'morning',
    }).success,
    true
  );

  // 3. POST /api/shipping/dispatches returns 409 OVER_ALLOCATED when exceeding remaining order qty (3 already allocated of 4)
  const overRes = await dispatchesRoute.POST(
    makeFakeRequest({
      method: 'POST',
      headers: { 'x-forwarded-for': '127.0.0.1' },
      body: {
        orderId,
        destinationName: 'Nhà văn hóa Thôn Mới',
        items: [
          {
            productId: 'p-loa',
            sku: 'LOA-KEO-01',
            productName: 'Loa kéo di động',
            quantity: 2,
          },
        ],
      },
    })
  );
  assert.equal(overRes.status, 409);
  assert.equal(overRes.body.code, 'OVER_ALLOCATED');

  // 4. POST /api/shipping/trips attaches stopId1 and transitions unscheduled -> scheduled
  const tripCreateRes = await tripsRoute.POST(
    makeFakeRequest({
      method: 'POST',
      headers: { 'x-forwarded-for': '127.0.0.1' },
      body: {
        title: 'Tuyến Xã Hiệp Lực - Đợt 1',
        scheduledDate: '2026-12-15',
        timeSlot: 'morning',
        area: 'Xã Hiệp Lực',
        vehicleLabel: '34C-123.45',
        dispatchIds: [stopId1],
      },
    })
  );
  assert.equal(tripCreateRes.status, 201);
  assert.equal(dispatchDocs[0].tripId, tripId1);
  assert.equal(dispatchDocs[0].status, 'scheduled');
  assert.equal(dispatchDocs[0].scheduledDate, '2026-12-15');

  // 5. DELETE /api/shipping/trips/[id] detaches stopId1 without deleting it
  const tripDeleteRes = await tripIdRoute.DELETE(
    makeFakeRequest({ method: 'DELETE', headers: { 'x-forwarded-for': '127.0.0.1' } }),
    { params: Promise.resolve({ id: tripId1 }) }
  );
  assert.equal(tripDeleteRes.status, 200);
  assert.equal(dispatchDocs.length, 1);
  assert.equal(dispatchDocs[0].tripId, '');
  assert.equal(dispatchDocs[0].tripCode, '');
});

test('Phase 2 Project/Tender Orders, Procurement Linkage & Unified Fulfillment Progress (@tuanmjnh/tm-data-contracts@0.3.0)', async () => {
  // 1. Contract parity for @tuanmjnh/tm-data-contracts@0.3.0
  assert.equal(DATA_CONTRACT_SCHEMA_VERSION, '1.2.0');
  assert.deepEqual(OrderTypeSchema.options, ['retail', 'wholesale', 'project_tender']);
  for (const field of [
    'packageCode',
    'investorName',
    'receivingUnit',
    'dueDate',
    'vatRate',
    'linkedPurchaseOrderIds',
  ]) {
    assert.ok(
      ORDER_PRIVATE_FIELDS.includes(field),
      `ORDER_PRIVATE_FIELDS must include private tender field "${field}"`
    );
  }

  const tenderDocParsed = OrderAdminDocSchema.parse({
    orderCode: 'DH-2612-9001',
    customerName: 'UBND Xã Hiệp Lực',
    channel: 'wholesale',
    orderType: 'project_tender',
    packageCode: 'GT-HL-2026-01',
    investorName: 'UBND Xã Hiệp Lực',
    receivingUnit: '4 Nhà văn hóa thôn',
    dueDate: '2026-12-25',
    vatRate: 8,
    linkedPurchaseOrderIds: ['507f1f77bcf86cd799439021'],
    items: [
      {
        productId: 'p-loa',
        sku: 'LOA-KEO-01',
        productName: 'Loa kéo di động',
        quantity: 4,
        unitPrice: 2500000,
        lineTotal: 10000000,
      },
    ],
    subtotal: 10000000,
    discount: 0,
    total: 10800000,
    paymentStatus: 'unpaid',
    status: 'confirmed',
  });
  assert.equal(tenderDocParsed.orderType, 'project_tender');
  assert.equal(tenderDocParsed.vatRate, 8);

  const siteCompatParsed = OrderSiteCompatDocSchema.parse({
    orderCode: 'DH-2612-9002',
    status: 'delivered',
    paymentStatus: 'paid',
    paymentMethod: 'bank_transfer',
    source: 'tm-site',
    customerName: 'Nguyễn Văn A',
    customerPhone: '0909123456',
    shippingCity: 'Hải Dương',
    shippingAddress: {
      fullName: 'Nguyễn Văn A',
      phone: '0909123456',
      address: '123 Trần Hưng Đạo',
      city: 'Hải Dương',
    },
    items: [
      {
        productId: '507f1f77bcf86cd799439014',
        sku: 'SKU-1',
        name: 'Bàn học',
        productName: 'Bàn học',
        quantity: 1,
        unitPrice: 1200000,
        lineTotal: 1200000,
      },
    ],
    itemCount: 1,
    subtotal: 1200000,
    discountAmount: 0,
    shippingFee: 0,
    total: 1200000,
  });
  assert.equal(siteCompatParsed.orderCode, 'DH-2612-9002');

  // 2. Stateful stubs for Order, Product, PurchaseOrder, DeliveryDispatch
  const orderId = '507f1f77bcf86cd799439051';
  const poId = '507f1f77bcf86cd799439052';
  const dispatchId1 = '507f1f77bcf86cd799439053';
  const dispatchId2 = '507f1f77bcf86cd799439054';
  const prodId = '507f1f77bcf86cd799439055';

  const productDocs = [
    { _id: prodId, sku: 'LOA-KEO-01', stock: 20, status: 'active' },
  ];
  const orderDocs = [];
  const poDocs = [];
  const dispatchDocs = [
    {
      _id: dispatchId1,
      dispatchCode: 'PG-2612-0001',
      orderId,
      orderCode: 'DH-2612-0101',
      packageCode: 'GT-HL-2026-01',
      investorName: 'UBND Xã Hiệp Lực',
      tripId: '',
      tripCode: '',
      stopOrder: 1,
      area: 'Xã Hiệp Lực',
      destinationName: 'Nhà văn hóa Thôn 1',
      deliveryAddress: 'Thôn 1',
      recipientName: 'Ông Minh',
      recipientPhone: '0911111111',
      installationNote: '',
      items: [
        {
          productId: prodId,
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          spec: '',
          uom: 'Cái',
          quantity: 2,
          deliveredQuantity: 2,
        },
      ],
      scheduledDate: '2026-12-20',
      timeSlot: 'morning',
      deliveredAt: new Date('2026-12-20T09:00:00Z'),
      driverStaffId: '',
      driverName: 'Anh Tuấn',
      driverPhone: '',
      installerNames: [],
      vehicleLabel: '34C-123.45',
      status: 'accepted',
      proofImages: [],
      note: '',
      activityLogs: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      _id: dispatchId2,
      dispatchCode: 'PG-2612-0002',
      orderId,
      orderCode: 'DH-2612-0101',
      packageCode: 'GT-HL-2026-01',
      investorName: 'UBND Xã Hiệp Lực',
      tripId: '',
      tripCode: '',
      stopOrder: 2,
      area: 'Xã Hiệp Lực',
      destinationName: 'Nhà văn hóa Thôn 2',
      deliveryAddress: 'Thôn 2',
      recipientName: 'Bà Lan',
      recipientPhone: '0922222222',
      installationNote: '',
      items: [
        {
          productId: prodId,
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          spec: '',
          uom: 'Cái',
          quantity: 1,
          deliveredQuantity: 0,
        },
      ],
      scheduledDate: '2026-12-22',
      timeSlot: 'afternoon',
      deliveredAt: null,
      driverStaffId: '',
      driverName: 'Anh Tuấn',
      driverPhone: '',
      installerNames: [],
      vehicleLabel: '34C-123.45',
      status: 'scheduled',
      proofImages: [],
      note: '',
      activityLogs: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const harness = createTsHarness({
    'next/server': {
      NextResponse: {
        json: (body, init = {}) => ({
          status: init.status ?? 200,
          body,
          headers: new Map(Object.entries(init.headers ?? {})),
        }),
      },
    },
    mongoose: {
      Schema: class FakeSchema {
        index() {}
      },
      models: {},
      Types: {
        ObjectId: {
          isValid: (v) => typeof v === 'string' && /^[0-9a-fA-F]{24}$/.test(v),
        },
      },
    },
    '@/server/audit/recordAudit': {
      recordServerAudit: async () => {},
      recordAuditLog: async () => {},
    },
    '@/server/db/mongodb': { getMongoConnection: async () => ({}) },
    '@/server/auth/guard': {
      requireWorkspacePermission: async () => ({
        ok: true,
        actor: { id: 'u-1', username: 'admin', role: 'root', tenantCode: 'default' },
      }),
    },
    '@/server/observability/logger': {
      getRequestId: () => 'req-phase2-test',
      logServerEvent: () => {},
    },
    '@/server/models/Product': {
      getProductModel: () => ({
        findOneAndUpdate: async (filter, update) => {
          const p = productDocs.find(
            (doc) => String(doc._id) === String(filter._id) && doc.stock >= (filter.stock?.$gte ?? 0)
          );
          if (!p) return null;
          p.stock += update.$inc?.stock ?? 0;
          return {
            ...p,
            save: async () => p,
            toObject: () => ({ ...p }),
          };
        },
        findByIdAndUpdate: async (id, update) => {
          const p = productDocs.find((doc) => String(doc._id) === String(id));
          if (!p) return null;
          p.stock += update.$inc?.stock ?? 0;
          return { ...p, save: async () => p, toObject: () => ({ ...p }) };
        },
        updateOne: async () => ({ modifiedCount: 1 }),
      }),
    },
    '@/server/models/Warehouse': {
      getWarehouseModel: () => ({
        findOne: () => ({ sort: () => ({ lean: async () => null }), lean: async () => null }),
      }),
    },
    '@/server/models/StockMovement': {
      getStockMovementModel: () => ({
        create: async (doc) => doc,
      }),
    },
    '@/server/models/Customer': {
      getCustomerModel: () => ({
        findOneAndUpdate: async () => null,
      }),
    },
    '@/server/models/FinanceTransaction': {
      getFinanceTransactionModel: () => ({
        create: async (doc) => doc,
      }),
    },
    '@/server/realtime/eventBus': {
      publishRealtimeEvent: async () => {},
      publishEvent: async () => {},
    },
    '@/server/services/notificationService': {
      notifyWorkspaceEvent: async () => {},
      pushAdminNotification: async () => {},
    },
    '@/server/models/Order': {
      getOrderModel: () => ({
        findOne: () => ({ lean: async () => null }),
        findById: (id) => ({
          select: () => ({
            lean: async () => orderDocs.find((o) => String(o._id) === String(id)) ?? null,
          }),
          lean: async () => orderDocs.find((o) => String(o._id) === String(id)) ?? null,
        }),
        create: async (payload) => {
          const created = {
            _id: orderDocs.length === 0 ? orderId : '507f1f77bcf86cd799439059',
            ...payload,
            createdAt: new Date('2026-12-10T08:00:00Z'),
            updatedAt: new Date('2026-12-10T08:00:00Z'),
          };
          created.toObject = () => created;
          orderDocs.push(created);
          return created;
        },
        updateOne: async (filter, update) => {
          const found = orderDocs.find((o) => String(o._id) === String(filter._id));
          if (!found) return { modifiedCount: 0 };
          if (update.$addToSet?.linkedPurchaseOrderIds) {
            const nextId = update.$addToSet.linkedPurchaseOrderIds;
            found.linkedPurchaseOrderIds = Array.from(
              new Set([...(found.linkedPurchaseOrderIds ?? []), nextId])
            );
          }
          return { modifiedCount: 1 };
        },
      }),
    },
    '@/server/models/PurchaseOrder': {
      getPurchaseOrderModel: () => ({
        create: async (payload) => {
          const created = {
            _id: poId,
            ...payload,
            createdAt: new Date('2026-12-11T08:00:00Z'),
            updatedAt: new Date('2026-12-11T08:00:00Z'),
          };
          created.toObject = () => created;
          poDocs.push(created);
          return created;
        },
        find: (filter) => ({
          sort: () => ({
            lean: async () =>
              poDocs.filter((p) => {
                if (filter.$or) {
                  return filter.$or.some(
                    (clause) =>
                      (clause.linkedOrderId && String(p.linkedOrderId) === String(clause.linkedOrderId)) ||
                      (clause._id?.$in && clause._id.$in.some((x) => String(x) === String(p._id)))
                  );
                }
                return true;
              }),
          }),
        }),
      }),
    },
    '@/server/models/DeliveryDispatch': {
      getDeliveryDispatchModel: () => ({
        find: (filter) => ({
          sort: () => ({
            lean: async () =>
              dispatchDocs.filter((d) => !filter.orderId || String(d.orderId) === String(filter.orderId)),
          }),
        }),
      }),
      serializeDeliveryDispatch: (doc) => ({
        id: String(doc._id),
        dispatchCode: doc.dispatchCode,
        orderId: doc.orderId ?? '',
        orderCode: doc.orderCode ?? '',
        packageCode: doc.packageCode ?? '',
        investorName: doc.investorName ?? '',
        tripId: doc.tripId ?? '',
        tripCode: doc.tripCode ?? '',
        stopOrder: doc.stopOrder ?? 0,
        area: doc.area ?? '',
        destinationName: doc.destinationName,
        deliveryAddress: doc.deliveryAddress ?? '',
        recipientName: doc.recipientName ?? '',
        recipientPhone: doc.recipientPhone ?? '',
        installationNote: doc.installationNote ?? '',
        items: doc.items ?? [],
        totalQuantity: (doc.items ?? []).reduce((s, i) => s + i.quantity, 0),
        totalDelivered: (doc.items ?? []).reduce((s, i) => s + (i.deliveredQuantity ?? 0), 0),
        scheduledDate: doc.scheduledDate ?? '',
        timeSlot: doc.timeSlot ?? 'all_day',
        deliveredAt: doc.deliveredAt ? new Date(doc.deliveredAt).toISOString() : null,
        deliveredAtLabel: '',
        driverStaffId: '',
        driverName: doc.driverName ?? '',
        driverPhone: '',
        installerNames: [],
        vehicleLabel: doc.vehicleLabel ?? '',
        status: doc.status,
        proofImages: [],
        note: '',
        activityLogs: [],
        createdAt: '',
        updatedAt: '',
      }),
    },
    '@/server/models/Shipment': {
      getShipmentModel: () => ({
        find: () => ({
          sort: () => ({
            lean: async () => [],
          }),
        }),
      }),
      serializeShipment: (doc) => doc,
    },
  });

  const { schemas, orderSvc, poSvc, fulfillmentRoute } = harness.withStubs((load) => ({
    schemas: load('server/validation/schemas.ts'),
    orderSvc: load('server/services/orderService.ts'),
    poSvc: load('server/services/purchasingService.ts'),
    fulfillmentRoute: load('app/api/orders/[id]/fulfillment/route.ts'),
  }));

  // 3. Zod validation rejects invalid dueDate / vatRate / orderType
  assert.equal(
    schemas.createOrderSchema.safeParse({
      customerName: 'UBND Xã',
      orderType: 'project_tender',
      dueDate: '25/12/2026',
      items: [{ productName: 'Loa kéo', quantity: 1, unitPrice: 1000000 }],
    }).success,
    false
  );
  assert.equal(
    schemas.createOrderSchema.safeParse({
      customerName: 'UBND Xã',
      vatRate: 120,
      items: [{ productName: 'Loa kéo', quantity: 1, unitPrice: 1000000 }],
    }).success,
    false
  );
  assert.equal(
    schemas.createPurchaseOrderSchema.safeParse({
      supplierName: 'NCC Âm Thanh',
      expectedDeliveryDate: '20-12-2026',
      items: [{ productName: 'Loa kéo', quantity: 4, unitCost: 1500000 }],
    }).success,
    false
  );

  // 4. orderService.createOrder persists tender fields & computes VAT (8%) accurately
  const tenderCreated = await orderSvc.createOrder(
    {},
    {
      customerName: 'UBND Xã Hiệp Lực',
      customerPhone: '0909123456',
      channel: 'wholesale',
      orderType: 'project_tender',
      packageCode: 'GT-HL-2026-01',
      investorName: 'UBND Xã Hiệp Lực',
      receivingUnit: '4 Nhà văn hóa thôn',
      dueDate: '2026-12-25',
      vatRate: 8,
      discount: 0,
      items: [
        {
          productId: prodId,
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          quantity: 4,
          unitPrice: 2500000,
        },
      ],
    }
  );
  assert.ok(tenderCreated.item);
  assert.equal(tenderCreated.item.orderType, 'project_tender');
  assert.equal(tenderCreated.item.packageCode, 'GT-HL-2026-01');
  assert.equal(tenderCreated.item.vatRate, 8);
  assert.equal(tenderCreated.item.subtotal, 10000000);
  assert.equal(tenderCreated.item.total, 10800000);

  // Retail order with vatRate 0 preserves exact subtotal - discount
  const retailCreated = await orderSvc.createOrder(
    {},
    {
      customerName: 'Khách lẻ',
      channel: 'pos',
      discount: 100000,
      items: [
        {
          productId: prodId,
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          quantity: 1,
          unitPrice: 2500000,
        },
      ],
    }
  );
  assert.ok(retailCreated.item);
  assert.equal(retailCreated.item.orderType, 'retail');
  assert.equal(retailCreated.item.vatRate, 0);
  assert.equal(retailCreated.item.total, 2400000);

  // 5. purchasingService.createPurchaseOrder auto-resolves linkedOrderCode/packageCode & bidirectionally updates Order
  const createdPo = await poSvc.createPurchaseOrder(
    {},
    {
      supplierId: 'sup-1',
      supplierName: 'NCC Âm Thanh Việt',
      linkedOrderId: orderId,
      orderedDate: '2026-12-11',
      expectedDeliveryDate: '2026-12-18',
      status: 'partial',
      items: [
        {
          productId: prodId,
          sku: 'LOA-KEO-01',
          productName: 'Loa kéo di động',
          quantity: 4,
          unitCost: 1600000,
        },
      ],
    }
  );
  assert.equal(createdPo.linkedOrderId, orderId);
  assert.equal(createdPo.linkedOrderCode, tenderCreated.item.orderCode);
  assert.equal(createdPo.packageCode, 'GT-HL-2026-01');
  assert.equal(createdPo.expectedDeliveryDate, '2026-12-18');
  assert.ok(orderDocs[0].linkedPurchaseOrderIds.includes(poId));

  // Simulate partial receipt of 2/4 units on the linked PO
  poDocs[0].items[0].receivedQuantity = 2;

  // 6. GET /api/orders/[id]/fulfillment returns accurate 3-stage progress + margin
  const fulfRes = await fulfillmentRoute.GET(
    makeFakeRequest({ method: 'GET', url: `http://localhost:3000/api/orders/${orderId}/fulfillment` }),
    { params: Promise.resolve({ id: orderId }) }
  );
  assert.equal(fulfRes.status, 200);
  assert.equal(fulfRes.body.connected, true);
  assert.equal(fulfRes.body.totals.totalOrderedQty, 4);
  assert.equal(fulfRes.body.totals.totalPurchasedQty, 4);
  assert.equal(fulfRes.body.totals.totalReceivedQty, 2);
  assert.equal(fulfRes.body.totals.procurementPct, 50);
  assert.equal(fulfRes.body.totals.totalAllocatedQty, 3);
  assert.equal(fulfRes.body.totals.dispatchPct, 75);
  assert.equal(fulfRes.body.totals.totalDeliveredQty, 2);
  assert.equal(fulfRes.body.totals.deliveryPct, 50);
  assert.equal(fulfRes.body.totals.estimatedCost, 6400000);
  assert.equal(fulfRes.body.totals.estimatedGrossMargin, 4400000);
  assert.equal(fulfRes.body.totals.poCount, 1);
  assert.equal(fulfRes.body.totals.stopCount, 2);
  assert.equal(fulfRes.body.totals.completedStopCount, 1);
});

// ---------------------------------------------------------------------------
// 28. Legacy Product/Variant Sync & @tuanmjnh/tm-data-contracts/catalog Parity
// ---------------------------------------------------------------------------
test('Legacy product/variant normalization, runtime hydration & legacyMigration contract parity', async () => {
  const harness = createTsHarness({
    'server-only': {},
  });
  const { compat, productModel, hydrator, migration } = harness.withStubs((load) => ({
    compat: load('server/products/legacyProductCompat.ts'),
    productModel: load('server/models/Product.ts'),
    hydrator: load('server/products/legacyMediaFallback.ts'),
    migration: load('server/db/legacyMigration.ts'),
  }));

  // 1. Direct serializeProduct handles legacy nuxt4-cms shapes without dropping variants or clobbering basePrice with salePrice=0
  const legacyRawDoc = {
    _id: { toString: () => '6a1bf6a1ef95336e55e7e48d' },
    sku: 'DEM-VIKO',
    title: { vi: 'Đệm bông ép VIKOSAN', en: 'VIKOSAN Mattress' },
    slug: { vi: 'dem-bong-ep-vikosan' },
    type: 'variable',
    basePrice: 1800000,
    salePrice: 0,
    lastImportPrice: 1100000,
    stock: 0,
    minStock: 3,
    status: 'published',
    image: { secure_url: 'https://res.cloudinary.com/demo/image/upload/dem.jpg' },
    options: [
      {
        title: { vi: 'Kích thước', en: 'Size' },
        code: 'size',
        values: [
          { label: '1m6 x 2m', value: '1m6' },
          { label: '1m8 x 2m', value: '1m8' },
        ],
      },
    ],
    variants: [
      {
        _id: 'var-1',
        sku: 'DEM-VIKO-1M6',
        basePrice: 1800000,
        salePrice: 0, // Must NOT clobber basePrice!
        stock: 6,
        attributes: [{ key: 'size', value: '1m6 x 2m' }, { k: 'color', v: 'Trắng' }],
        image: { url: 'https://res.cloudinary.com/demo/image/upload/dem-1m6.jpg' },
      },
      {
        _id: 'var-2',
        sku: '', // Missing SKU must NOT drop variant!
        basePrice: 2200000,
        salePrice: 1950000,
        stock: 4,
        attributes: { size: '1m8 x 2m', color: 'Xanh' },
      },
    ],
    shipping: { weight: 12000, length: 200, width: 160, height: 15 },
    seo: { title: { vi: 'Đệm VIKOSAN chính hãng' }, keywords: ['đệm bông ép', 'vikosan'] },
  };

  const serialized = productModel.serializeProduct(legacyRawDoc);
  assert.equal(serialized.productType, 'variable');
  assert.equal(serialized.price, 1800000);
  assert.equal(serialized.costPrice, 1100000);
  assert.equal(serialized.stock, 10);
  assert.equal(serialized.status, 'active');
  assert.equal(serialized.thumbnail, 'https://res.cloudinary.com/demo/image/upload/dem.jpg');
  assert.equal(serialized.variants.length, 2);
  assert.equal(serialized.variants[0].sku, 'DEM-VIKO-1M6');
  assert.equal(serialized.variants[0].price, 1800000);
  assert.equal(serialized.variants[0].thumbnail, 'https://res.cloudinary.com/demo/image/upload/dem-1m6.jpg');
  assert.equal(serialized.variants[1].sku, 'DEM-VIKO-V2');
  assert.equal(serialized.variants[1].price, 1950000);
  assert.equal(serialized.variants[1].compareAtPrice, 2200000);
  assert.equal(serialized.variants[1].label, '1m8 x 2m / Xanh');
  // Options should include both explicit `size` and auto-derived `color`
  assert.equal(serialized.options.length, 2);
  assert.deepEqual(serialized.options[0], {
    title: 'Kích thước',
    code: 'size',
    values: ['1m6 x 2m', '1m8 x 2m'],
  });
  assert.deepEqual(serialized.options[1], {
    title: 'color',
    code: 'color',
    values: ['Trắng', 'Xanh'],
  });
  assert.deepEqual(serialized.shipping, { weight: 12000, length: 200, width: 160, height: 15 });

  // Validate against canonical @tuanmjnh/tm-data-contracts/catalog ProductDocSchema
  const parsedContract = ProductDocSchema.parse({
    _id: serialized.id,
    sku: serialized.sku,
    barcode: serialized.barcode,
    uom: serialized.uom,
    productType: serialized.productType,
    name: serialized.name,
    slug: serialized.slug,
    description: serialized.description,
    categoryId: serialized.categoryId,
    categoryName: serialized.categoryName,
    price: serialized.price,
    compareAtPrice: serialized.compareAtPrice,
    costPrice: serialized.costPrice,
    stock: serialized.stock,
    lowStockThreshold: serialized.lowStockThreshold,
    thumbnail: serialized.thumbnail,
    gallery: serialized.gallery,
    tags: serialized.tags,
    attributes: serialized.attributes,
    options: serialized.options,
    variants: serialized.variants,
    seo: serialized.seo,
    status: serialized.status,
    editorPreference: serialized.editorPreference,
  });
  assert.equal(parsedContract.variants.length, 2);
  assert.equal(parsedContract.options.length, 2);

  // 2. Runtime hydrateLegacyProducts + runLegacyMigration with in-memory Mongo stub
  const legacyItemsStore = [
    {
      _id: 'item-1',
      sku: 'SKU-STUB-01',
      title: { vi: 'Chiếu mây điều hòa' },
      slug: { vi: 'chieu-may-dieu-hoa' },
      type: 'variable',
      basePrice: 320000,
      salePrice: 0,
      thumbnail: { secure_url: 'https://res.cloudinary.com/demo/image/upload/chieu.jpg' },
      gallery: [{ secure_url: 'https://res.cloudinary.com/demo/image/upload/chieu-2.jpg' }],
      options: [{ code: 'color', values: [{ label: 'Vàng', value: 'vang' }] }],
      variants: [
        {
          _id: 'v-vang',
          sku: 'SKU-STUB-01-VANG',
          basePrice: 350000,
          salePrice: 0,
          stock: 0, // Must resolve from inventories collection!
          attributes: [{ k: 'color', v: 'Vàng' }, { k: 'size', v: '1m8' }],
        },
      ],
      shipping: { weight: 1500, length: 60, width: 40, height: 10 },
      seo: { title: { vi: 'Chiếu mây cao cấp' }, keywords: ['chiếu mây'] },
      isDeleted: false,
    },
    {
      _id: 'item-2',
      sku: 'SKU-NEW-02',
      title: { vi: 'Vỏ gối cotton' },
      slug: { vi: 'vo-goi-cotton' },
      type: 'variable',
      basePrice: 90000,
      salePrice: 75000,
      variants: [
        { sku: 'SKU-NEW-02-TRANG', basePrice: 90000, salePrice: 75000, stock: 12, attributes: [{ k: 'color', v: 'Trắng' }] },
      ],
      isDeleted: false,
    },
  ];
  const productsStore = [
    {
      _id: 'item-1',
      sku: 'SKU-STUB-01',
      productType: 'simple',
      name: { vi: 'Chiếu mây điều hòa' },
      slug: { vi: 'chieu-may-dieu-hoa' },
      price: 320000,
      compareAtPrice: 0,
      costPrice: 0,
      stock: 0,
      thumbnail: '',
      gallery: [],
      options: [],
      variants: [],
      attributes: [],
      tags: [],
      seo: { metaTitle: {}, metaDescription: {}, keywords: [] },
      status: 'out_of_stock',
    },
  ];
  const optionsStore = [
    { _id: 'opt-color', title: 'Màu sắc', code: 'color', values: [{ label: 'Vàng', value: 'vang' }], isDeleted: false },
    { _id: 'opt-size', title: 'Kích thước', code: 'size', values: [{ label: '1m8', value: '1m8' }], isDeleted: false },
  ];
  const inventoriesStore = [
    { itemId: 'item-1', variantId: 'v-vang', warehouseId: 'wh-1', quantityOnHand: 9 },
  ];

  const makeCursor = (arr) => ({
    project: () => makeCursor(arr),
    limit: () => makeCursor(arr),
    toArray: async () => arr.map((x) => ({ ...x })),
  });
  const colMap = {
    items: {
      countDocuments: async () => legacyItemsStore.length,
      find: () => makeCursor(legacyItemsStore),
    },
    products: {
      countDocuments: async () => productsStore.length,
      find: () => makeCursor(productsStore),
      insertOne: async (doc) => {
        productsStore.push(doc);
        return { insertedId: doc._id };
      },
      updateOne: async (filter, update) => {
        const target = productsStore.find((p) => String(p._id) === String(filter._id));
        if (target && update.$set) Object.assign(target, update.$set);
        return { modifiedCount: target ? 1 : 0 };
      },
    },
    options: {
      find: () => makeCursor(optionsStore),
    },
    inventories: {
      countDocuments: async () => inventoriesStore.length,
      find: () => makeCursor(inventoriesStore),
    },
    categories: { find: () => makeCursor([]) },
    accounts: { countDocuments: async () => 1 },
    stock_movements: { countDocuments: async () => 0 },
    warehouses: { countDocuments: async () => 1 },
  };
  const fakeConn = {
    collection: (name) => colMap[name] ?? { find: () => makeCursor([]), countDocuments: async () => 0 },
    db: {
      listCollections: () => ({
        toArray: async () => Object.keys(colMap).map((name) => ({ name })),
      }),
      collection: (name) => colMap[name] ?? { find: () => makeCursor([]), countDocuments: async () => 0 },
    },
  };

  // Runtime hydration test (before migration runs!)
  const hydrated = await hydrator.hydrateLegacyProducts(fakeConn, [{ ...productsStore[0] }]);
  const hydratedSerialized = productModel.serializeProduct(hydrated[0]);
  assert.equal(hydratedSerialized.productType, 'variable');
  assert.equal(hydratedSerialized.thumbnail, 'https://res.cloudinary.com/demo/image/upload/chieu.jpg');
  assert.equal(hydratedSerialized.variants.length, 1);
  assert.equal(hydratedSerialized.variants[0].price, 350000);
  assert.equal(hydratedSerialized.variants[0].stock, 9);
  assert.equal(hydratedSerialized.stock, 9);
  assert.equal(hydratedSerialized.status, 'active');
  assert.equal(hydratedSerialized.options.length, 2);
  assert.equal(hydratedSerialized.options[0].title, 'Màu sắc');
  assert.equal(hydratedSerialized.options[1].title, 'Kích thước');

  // Migration dry_run + apply test
  const dryReport = await migration.runLegacyMigration(fakeConn, {
    mode: 'dry_run',
    domains: ['products'],
  });
  assert.equal(dryReport.domains[0].missingToInsert, 1);
  assert.equal(dryReport.domains[0].existingToEnrich, 1);

  const applyReport = await migration.runLegacyMigration(fakeConn, {
    mode: 'apply',
    domains: ['products'],
  });
  assert.equal(applyReport.domains[0].inserted, 1);
  assert.equal(applyReport.domains[0].enriched, 1);
  assert.equal(productsStore.length, 2);

  // Verify both enriched & inserted docs strictly pass @tuanmjnh/tm-data-contracts ProductDocSchema
  for (const prodDoc of productsStore) {
    const check = compat.parseCanonicalProductContract(prodDoc);
    assert.equal(check.ok, true, `Expected canonical product contract match: ${JSON.stringify(check.issues)}`);
    assert.equal(prodDoc.productType, 'variable');
    assert.ok(prodDoc.variants.length > 0);
    assert.ok(prodDoc.options.length > 0);
  }
  assert.equal(productsStore[0].stock, 9);
  assert.equal(productsStore[0].status, 'active');
  assert.equal(productsStore[1].price, 75000);
  assert.equal(productsStore[1].compareAtPrice, 90000);
});

test('Goi 2: Loyalty points earn/redeem/rollback, cancellation reversal, quotation conversion & Customer 360 API', async () => {
  const custId = '660000000000000000000701';
  const prodId = '660000000000000000000702';
  const quoteId = '660000000000000000000703';
  const whId = '660000000000000000000704';

  const customers = [
    {
      _id: custId,
      customerCode: 'KH-701',
      name: 'Cong ty Noi That ABC',
      phone: '0909777888',
      email: 'abc@example.com',
      segment: 'wholesale',
      loyaltyPoints: 200,
      totalOrders: 0,
      totalSpent: 0,
      active: true,
      createdAt: new Date(),
    },
  ];
  const products = [
    {
      _id: prodId,
      sku: 'SOFA-PRO',
      name: { vi: 'Sofa go oc cho' },
      stock: 10,
      lowStockThreshold: 2,
      status: 'active',
      variants: [
        { sku: 'SOFA-PRO-WAL', label: 'Walnut 2m4', price: 1500000, stock: 5 },
      ],
    },
  ];
  const orders = [];
  const quotations = [
    {
      _id: quoteId,
      quotationCode: 'BG-2612-0701',
      title: 'Goi noi that phong khach',
      customerId: custId,
      customerName: 'Cong ty Noi That ABC',
      customerPhone: '0909777888',
      customerEmail: 'abc@example.com',
      orderType: 'project_tender',
      packageCode: 'GT-2026-701',
      investorName: 'Ban QLDA Phuong 3',
      receivingUnit: 'Nha van hoa',
      vatRate: 8,
      warehouseId: whId,
      items: [
        {
          productId: prodId,
          sku: 'SOFA-PRO',
          variantSku: 'SOFA-PRO-WAL',
          productName: 'Sofa go oc cho',
          quantity: 2,
          unitPrice: 1500000,
          lineTotal: 3000000,
        },
      ],
      subtotal: 3000000,
      discount: 0,
      shippingFee: 0,
      total: 3240000,
      status: 'accepted',
      isDeleted: false,
      createdAt: new Date(),
    },
  ];

  const matchOr = (row, q) => {
    if (!q) return true;
    if (q.$or) return q.$or.some((sub) => matchOr(row, sub));
    return Object.entries(q).every(([k, v]) => {
      if (v && typeof v === 'object' && '$gte' in v) return Number(row[k] ?? 0) >= Number(v.$gte);
      if (v && typeof v === 'object' && '$ne' in v) return row[k] !== v.$ne;
      if (v && typeof v === 'object' && '$nin' in v) return !v.$nin.includes(row[k]);
      return String(row[k]) === String(v);
    });
  };

  let nextOrderFail = false;
  const makeDocProxy = (row) => ({
    ...row,
    async save() {
      const target = products.find((p) => String(p._id) === String(row._id));
      if (target) Object.assign(target, this);
    },
    toObject() {
      return { ...this };
    },
  });

  const ProductModel = {
    findOneAndUpdate: async (filter, { $inc }) => {
      const target = products.find(
        (p) => String(p._id) === String(filter._id) && (!filter.stock || p.stock >= filter.stock.$gte)
      );
      if (!target) return null;
      target.stock += $inc.stock;
      return makeDocProxy(target);
    },
    findByIdAndUpdate: async (id, { $inc }) => {
      const target = products.find((p) => String(p._id) === String(id));
      if (!target) return null;
      target.stock += $inc.stock;
      return makeDocProxy(target);
    },
  };

  const CustomerModel = {
    findById: (id) => ({
      lean: async () => customers.find((c) => String(c._id) === String(id)) ?? null,
    }),
    findOne: (q) => ({
      select: () => ({
        lean: async () => customers.find((c) => matchOr(c, q)) ?? null,
      }),
    }),
    findOneAndUpdate: (q, update) => {
      const c = customers.find((row) => matchOr(row, q));
      if (c) {
        if (update.$inc) {
          c.loyaltyPoints = (c.loyaltyPoints ?? 0) + (update.$inc.loyaltyPoints ?? 0);
          c.totalOrders = (c.totalOrders ?? 0) + (update.$inc.totalOrders ?? 0);
          c.totalSpent = (c.totalSpent ?? 0) + (update.$inc.totalSpent ?? 0);
        }
        if (update.$set) {
          Object.assign(c, update.$set);
        }
      }
      return {
        lean: async () => c ?? null,
      };
    },
  };

  const OrderModel = {
    find: (q) => ({
      sort: () => ({
        limit: () => ({
          lean: async () => orders.filter((o) => matchOr(o, q)),
        }),
      }),
    }),
    findOne: (q) => ({ lean: async () => orders.find((o) => matchOr(o, q)) ?? null }),
    findById: (id) => ({ lean: async () => orders.find((o) => String(o._id) === String(id)) ?? null }),
    create: async (doc) => {
      if (nextOrderFail) {
        nextOrderFail = false;
        throw new Error('Injected Order.create failure');
      }
      const saved = {
        _id: `66000000000000000000075${orders.length + 1}`,
        createdAt: new Date(),
        ...doc,
      };
      orders.push(saved);
      return makeDocProxy(saved);
    },
    findByIdAndUpdate: (id, { $set }) => ({
      lean: async () => {
        const found = orders.find((o) => String(o._id) === String(id));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
    aggregate: async () => {
      const active = orders.filter((o) => o.status !== 'cancelled');
      const totalSpent = active.reduce((s, o) => s + (o.total ?? 0), 0);
      const paidTotal = active.reduce(
        (s, o) => s + (o.paymentStatus === 'paid' ? o.total : (o.paidAmount ?? 0)),
        0
      );
      const unpaidOrdersCount = active.filter(
        (o) => o.paymentStatus === 'unpaid' || o.paymentStatus === 'partial'
      ).length;
      return [
        {
          _id: null,
          totalOrdersCount: orders.length,
          activeOrdersCount: active.length,
          cancelledOrdersCount: orders.filter((o) => o.status === 'cancelled').length,
          totalSpent,
          paidTotal,
          unpaidOrdersCount,
          lastOrderAt: active[0]?.createdAt ?? null,
        },
      ];
    },
  };

  const QuotationModel = {
    find: (q) => ({
      sort: () => ({
        limit: () => ({
          lean: async () => quotations.filter((qt) => matchOr(qt, q)),
        }),
      }),
    }),
    countDocuments: async (q) => quotations.filter((qt) => matchOr(qt, q)).length,
    findOne: (q) => ({ lean: async () => quotations.find((row) => matchOr(row, q)) ?? null }),
    findOneAndUpdate: (q, { $set }) => ({
      lean: async () => {
        const found = quotations.find((row) => matchOr(row, q));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
    findByIdAndUpdate: (id, { $set }) => ({
      lean: async () => {
        const found = quotations.find((row) => String(row._id) === String(id));
        if (!found) return null;
        Object.assign(found, $set);
        return found;
      },
    }),
  };

  const harness = createTsHarness({
    'next/server': makeFakeNextServer(),
    '@/server/db/mongodb': { getMongoConnection: async () => ({ mock: true }) },
    '@/server/auth/guard': {
      requireWorkspacePermission: async () => ({
        ok: true,
        user: { id: 'admin-1', displayName: 'Admin', role: 'admin' },
      }),
    },
    '@/server/models/Product': { getProductModel: () => ProductModel },
    '@/server/models/Order': { getOrderModel: () => OrderModel },
    '@/server/models/Customer': { getCustomerModel: () => CustomerModel },
    '@/server/models/Quotation': {
      getQuotationModel: () => QuotationModel,
      serializeQuotation: (d) => ({
        id: String(d._id),
        quotationCode: d.quotationCode,
        title: d.title,
        status: d.status,
        total: d.total,
        convertedOrderCode: d.convertedOrderCode || '',
        createdAt: '16/12/2026',
      }),
    },
    '@/server/models/Warehouse': {
      getWarehouseModel: () => ({
        findOne: () => ({ lean: async () => ({ _id: whId, name: 'Kho trung tam' }) }),
        findById: () => ({ lean: async () => ({ _id: whId, name: 'Kho trung tam' }) }),
      }),
    },
    '@/server/models/StockMovement': {
      getStockMovementModel: () => ({
        insertMany: async () => [],
        create: async (row) => row,
      }),
      serializeStockMovement: (d) => d,
    },
    '@/server/models/FinanceTransaction': {
      getFinanceTransactionModel: () => ({
        exists: async () => false,
        create: async (row) => row,
      }),
    },
    '@/server/models/AuditLog': {
      getAuditLogModel: () => ({ create: async (r) => r }),
    },
    '@/server/audit/recordAudit': { recordAuditLog: async () => undefined },
    '@/server/observability/logger': {
      getRequestId: () => 'req-goi2',
      logServerEvent: () => {},
    },
  });

  const { orderService, quotationService, customerByIdRoute } = harness.withStubs((load) => ({
    orderService: load('server/services/orderService.ts'),
    quotationService: load('server/services/quotationService.ts'),
    customerByIdRoute: load('app/api/customers/[id]/route.ts'),
  }));

  // 1. Rollback restores reserved loyalty points when Order.create fails
  nextOrderFail = true;
  await assert.rejects(() =>
    orderService.createOrder(
      {},
      {
        customerId: custId,
        customerName: 'Cong ty Noi That ABC',
        customerPhone: '0909777888',
        channel: 'pos',
        items: [
          {
            productId: prodId,
            sku: 'SOFA-PRO',
            variantSku: 'SOFA-PRO-WAL',
            productName: 'Sofa go oc cho',
            quantity: 1,
            unitPrice: 1500000,
          },
        ],
        discount: 0,
        redeemPoints: 100,
        paymentStatus: 'paid',
        status: 'completed',
        user: { displayName: 'Cashier' },
        requestId: 'req-fail',
      }
    )
  );
  assert.equal(customers[0].loyaltyPoints, 200, 'reserved points must restore on failure');
  assert.equal(products[0].stock, 10, 'stock must roll back on failure');

  // 2. Redeem 100 pts (= 50,000 VND) on 1,500,000 VND -> total 1,450,000 -> earns floor(1,450,000 / 50,000) = 29 pts
  const order1 = await orderService.createOrder(
    {},
    {
      customerId: custId,
      customerName: 'Cong ty Noi That ABC',
      customerPhone: '0909777888',
      channel: 'pos',
      items: [
        {
          productId: prodId,
          sku: 'SOFA-PRO',
          variantSku: 'SOFA-PRO-WAL',
          productName: 'Sofa go oc cho',
          quantity: 1,
          unitPrice: 1500000,
        },
      ],
      discount: 0,
      redeemPoints: 100,
      paymentStatus: 'paid',
      status: 'completed',
      user: { displayName: 'Cashier' },
      requestId: 'req-ok',
    }
  );
  assert.equal(order1.item.discount, 50000);
  assert.equal(order1.item.loyaltyPointsUsed, 100);
  assert.equal(order1.item.loyaltyPointsEarned, 29);
  assert.equal(order1.item.total, 1450000);
  assert.equal(order1.item.items[0].variantSku, 'SOFA-PRO-WAL');
  assert.equal(customers[0].loyaltyPoints, 129); // 200 - 100 + 29
  assert.equal(customers[0].totalOrders, 1);
  assert.equal(customers[0].totalSpent, 1450000);

  // 3. Cancel order1 -> reverses totalOrders, totalSpent, and net loyalty points (129 + 100 - 29 = 200)
  await orderService.updateOrder(
    {},
    {
      id: order1.orderId,
      patch: { status: 'cancelled' },
      user: { displayName: 'Manager' },
      requestId: 'req-cancel',
    }
  );
  assert.equal(customers[0].loyaltyPoints, 200);
  assert.equal(customers[0].totalOrders, 0);
  assert.equal(customers[0].totalSpent, 0);

  // 4. Convert quotation -> preserves variantSku, vatRate (8%), orderType, packageCode, warehouseId
  const converted = await quotationService.convertQuotationToOrder(
    {},
    {
      id: quoteId,
      user: { displayName: 'Sales' },
      requestId: 'req-convert',
    }
  );
  assert.equal(converted.order.orderType, 'project_tender');
  assert.equal(converted.order.packageCode, 'GT-2026-701');
  assert.equal(converted.order.vatRate, 8);
  assert.equal(converted.order.total, 3240000);
  assert.equal(converted.order.items[0].variantSku, 'SOFA-PRO-WAL');

  // 5. GET /api/customers/[id] Customer 360° summary + recentQuotations
  const c360Res = await customerByIdRoute.GET(
    makeFakeRequest({ method: 'GET', url: `http://localhost:3000/api/customers/${custId}` }),
    { params: Promise.resolve({ id: custId }) }
  );
  assert.equal(c360Res.status, 200);
  assert.equal(c360Res.body.recentQuotations.length, 1);
  assert.equal(c360Res.body.summary.ordersCount, 1);
  assert.equal(c360Res.body.summary.unpaidTotal, 3240000);
  assert.equal(c360Res.body.summary.unpaidOrdersCount, 1);
  assert.equal(c360Res.body.summary.quotationsCount, 1);
  assert.equal(c360Res.body.summary.convertedQuotationsCount, 1);
});

test('Goi 3: warehouse stock guard, variant import cost sync, and server reports analytics', async () => {
  const prodId = '660000000000000000000901';
  const whMainId = '660000000000000000000911';
  const whBranchId = '660000000000000000000912';

  const warehouses = [
    { _id: whMainId, code: 'WH001', name: 'Kho chinh', isDefault: true, active: true },
    { _id: whBranchId, code: 'WH002', name: 'Kho chi nhanh', isDefault: false, active: true },
  ];

  const warehouseStocks = [
    {
      productId: prodId,
      variantSku: 'TABLE-WAL',
      sku: 'TABLE-01',
      warehouseId: whMainId,
      warehouseName: 'Kho chinh',
      onHand: 6,
    },
    {
      productId: prodId,
      variantSku: 'TABLE-WAL',
      sku: 'TABLE-01',
      warehouseId: whBranchId,
      warehouseName: 'Kho chi nhanh',
      onHand: 2,
    },
  ];

  const products = [
    {
      _id: prodId,
      sku: 'TABLE-01',
      name: { vi: 'Ban go oc cho' },
      price: 5000000,
      costPrice: 3000000,
      lastImportPrice: 0,
      stock: 10,
      lowStockThreshold: 3,
      status: 'active',
      variants: [
        { sku: 'TABLE-WAL', costPrice: 0, stock: 8 },
        { sku: 'TABLE-OAK', costPrice: 2800000, stock: 2 },
      ],
    },
  ];

  const orders = [
    {
      _id: 'o-1',
      orderCode: 'DH-301',
      customerName: 'Khach le A',
      channel: 'pos',
      orderType: 'retail',
      status: 'completed',
      paymentStatus: 'paid',
      subtotal: 10000000,
      discount: 500000,
      total: 9500000,
      paidAmount: 9500000,
      items: [{ productId: prodId, sku: 'TABLE-01', variantSku: 'TABLE-OAK', quantity: 2 }],
      createdAt: new Date(),
    },
    {
      _id: 'o-2',
      orderCode: 'DH-302',
      customerName: 'Du an B',
      channel: 'wholesale',
      orderType: 'project_tender',
      status: 'confirmed',
      paymentStatus: 'partial',
      subtotal: 5000000,
      discount: 0,
      total: 5000000,
      paidAmount: 2000000,
      items: [{ productId: prodId, sku: 'TABLE-01', variantSku: 'TABLE-WAL', quantity: 1 }],
      createdAt: new Date(),
    },
  ];

  const financeTxs = [
    { _id: 'tx-1', txCode: 'PT-1', type: 'income', amount: 9500000, paymentMethod: 'bank_transfer', status: 'completed', txDate: new Date() },
    { _id: 'tx-2', txCode: 'PC-1', type: 'expense', amount: 1500000, paymentMethod: 'cash', status: 'completed', txDate: new Date() },
    { _id: 'tx-3', txCode: 'PC-2', type: 'expense', category: 'Van chuyen', counterparty: 'Nha xe X', amount: 400000, paymentMethod: 'cash', status: 'pending', txDate: new Date() },
  ];

  const suppliers = [{ _id: 's-1', supplierCode: 'NCC-1', debtBalance: 1800000 }];
  const purchaseOrders = [
    { _id: 'po-1', total: 6000000, status: 'received', createdAt: new Date() },
    { _id: 'po-2', total: 2400000, status: 'ordered', createdAt: new Date() },
  ];
  const staffRows = [{ _id: 'st-1', baseSalary: 13000000, allowance: 1000000, workDays: 26, status: 'active' }];

  const matchRow = (row, q) => {
    if (!q) return true;
    return Object.entries(q).every(([k, v]) => {
      if (v && typeof v === 'object') {
        if ('$ne' in v) return row[k] !== v.$ne;
        if ('$in' in v) return v.$in.includes(row[k]);
        if ('$gt' in v) return Number(row[k] ?? 0) > Number(v.$gt);
        if ('$gte' in v) return new Date(row[k]).getTime() >= new Date(v.$gte).getTime();
      }
      return String(row[k] ?? '') === String(v);
    });
  };

  const makeChainModel = (rows) => ({
    find: (q) => {
      const matched = () => rows.filter((r) => matchRow(r, q));
      return {
        select: () => ({
          sort: () => ({
            limit: () => ({ lean: async () => matched() }),
            lean: async () => matched(),
          }),
          lean: async () => matched(),
        }),
        sort: () => ({
          limit: () => ({ lean: async () => matched() }),
          lean: async () => matched(),
        }),
        lean: async () => matched(),
      };
    },
    findOne: (q) => ({
      select: () => ({
        lean: async () => rows.find((r) => matchRow(r, q)) ?? null,
      }),
      lean: async () => rows.find((r) => matchRow(r, q)) ?? null,
    }),
    findById: (id) => ({
      select: () => ({
        lean: async () => rows.find((r) => String(r._id) === String(id)) ?? null,
      }),
      lean: async () => rows.find((r) => String(r._id) === String(id)) ?? null,
    }),
    updateOne: async (filter, { $set }) => {
      const target = rows.find((r) => String(r._id) === String(filter._id));
      if (!target) return;
      for (const [k, v] of Object.entries($set)) {
        if (k === 'variants.$.costPrice' && filter['variants.sku']) {
          const matchedVar = target.variants.find((vr) => vr.sku === filter['variants.sku']);
          if (matchedVar) matchedVar.costPrice = v;
        } else {
          target[k] = v;
        }
      }
    },
    countDocuments: async (q) => rows.filter((r) => matchRow(r, q)).length,
  });

  const harness = createTsHarness({
    'server-only': {},
    '@/server/models/Warehouse': { getWarehouseModel: () => makeChainModel(warehouses) },
    '@/server/models/WarehouseStock': { getWarehouseStockModel: () => makeChainModel(warehouseStocks) },
    '@/server/models/Product': { getProductModel: () => makeChainModel(products) },
    '@/server/models/StockMovement': { getStockMovementModel: () => makeChainModel([]) },
    '@/server/models/Order': { getOrderModel: () => makeChainModel(orders) },
    '@/server/models/FinanceTransaction': { getFinanceTransactionModel: () => makeChainModel(financeTxs) },
    '@/server/models/Supplier': { getSupplierModel: () => makeChainModel(suppliers) },
    '@/server/models/PurchaseOrder': { getPurchaseOrderModel: () => makeChainModel(purchaseOrders) },
    '@/server/models/Staff': { getStaffModel: () => makeChainModel(staffRows) },
    '@/server/models/Customer': { getCustomerModel: () => makeChainModel([{ _id: 'c-1', isDeleted: false }]) },
  });

  const { inventoryService, analyticsService } = harness.withStubs((load) => ({
    inventoryService: load('server/services/inventoryService.ts'),
    analyticsService: load('server/services/analyticsService.ts'),
  }));

  const mockConn = { models: {} };

  // 1. Warehouse stock guard rejects insufficient source warehouse quantity
  await assert.rejects(
    () =>
      inventoryService.assertWarehouseStockAvailable(mockConn, {
        productId: prodId,
        variantSku: 'TABLE-WAL',
        sku: 'TABLE-01',
        warehouseId: whBranchId,
        warehouseName: 'Kho chi nhanh',
        requiredQty: 5,
      }),
    (err) => err?.status === 409 && err?.code === 'INSUFFICIENT_WAREHOUSE_STOCK'
  );

  // Resolves cleanly when source warehouse has enough onHand
  await inventoryService.assertWarehouseStockAvailable(mockConn, {
    productId: prodId,
    variantSku: 'TABLE-WAL',
    sku: 'TABLE-01',
    warehouseId: whMainId,
    warehouseName: 'Kho chinh',
    requiredQty: 4,
  });

  // 2. syncProductImportCost updates lastImportPrice and fills zero variant costPrice
  await inventoryService.syncProductImportCost(mockConn, {
    productId: prodId,
    variantSku: 'TABLE-WAL',
    unitCost: 2950000,
  });
  assert.equal(products[0].lastImportPrice, 2950000);
  assert.equal(products[0].costPrice, 3000000); // preserved because already > 0
  assert.equal(products[0].variants[0].costPrice, 2950000); // filled because previously 0
  assert.equal(products[0].variants[1].costPrice, 2800000); // untouched

  // 3. Server reports analytics aggregation
  const report = await analyticsService.getReportsAnalytics(mockConn, '30d');
  assert.equal(report.connected, true);
  assert.equal(report.range, '30d');
  assert.equal(report.sales.netRevenue, 14500000);
  // COGS: 2 * 2,800,000 (TABLE-OAK) + 1 * 2,950,000 (TABLE-WAL) = 8,550,000
  assert.equal(report.sales.estimatedCogs, 8550000);
  assert.equal(report.sales.estimatedGrossProfit, 5950000);
  assert.equal(report.cashflow.totalIncome, 9500000);
  assert.equal(report.cashflow.totalExpense, 1500000);
  assert.equal(report.cashflow.netCashflow, 8000000);
  assert.equal(report.cashflow.pendingExpense, 400000);
  assert.equal(report.debts.receivablesTotal, 3000000);
  assert.equal(report.debts.payablesTotal, 1800000);
  assert.equal(report.debts.netDebtPosition, 1200000);
  assert.equal(report.purchasing.poCount, 2);
  assert.equal(report.purchasing.openPoCount, 1);
  assert.equal(report.payroll.estimatedMonthlyPayroll, 14000000);
  assert.equal(report.inventory.totalUnits, 10);
  assert.equal(report.inventory.byWarehouse.length, 2);
  // whMain has 6 allocated + 2 unallocated remainder = 8 units; whBranch has 2 units
  const mainWhSummary = report.inventory.byWarehouse.find((w) => w.warehouseId === whMainId);
  const branchWhSummary = report.inventory.byWarehouse.find((w) => w.warehouseId === whBranchId);
  assert.equal(mainWhSummary.totalUnits, 8);
  assert.equal(branchWhSummary.totalUnits, 2);
});

test('Multi-tenant pipeline: strict logo.svg -> logo.png priority, sharp icons/favicons, env layering & runtime resolution', async () => {
  const os = await import('node:os');
  const {
    buildBrandSvg,
    buildTenantProcessEnv,
    generateTenantAssets,
    renderFallbackBrandPng,
    resolveTenantDirName,
    resolveTenantSourceLogo,
  } = await import('./lib/tenant-core.mjs');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-tenant-test-'));
  const tenantsBase = path.join(tmpRoot, 'public', 'tenants');

  try {
    // Prepare default tenant with logo.svg + logo.png
    const defaultDir = path.join(tenantsBase, 'default');
    fs.mkdirSync(defaultDir, { recursive: true });
    fs.writeFileSync(path.join(defaultDir, 'brand.json'), JSON.stringify({ name: 'Default Brand', shortName: 'Default' }), 'utf8');
    fs.writeFileSync(path.join(defaultDir, 'logo.svg'), buildBrandSvg({}), 'utf8');
    fs.writeFileSync(path.join(defaultDir, 'logo.png'), renderFallbackBrandPng(128, {}), 'binary');

    // Tenant A: PNG-only (no logo.svg) -> must resolve logo.png
    const alphaDir = path.join(tenantsBase, 'alpha');
    fs.mkdirSync(alphaDir, { recursive: true });
    fs.writeFileSync(path.join(alphaDir, 'brand.json'), JSON.stringify({ name: 'Alpha Co', shortName: 'Alpha' }), 'utf8');
    fs.writeFileSync(path.join(alphaDir, 'logo.png'), renderFallbackBrandPng(256, { accentRgb: [16, 185, 129] }));

    const alphaSrc = resolveTenantSourceLogo(tmpRoot, 'alpha');
    assert.equal(alphaSrc.filename, 'logo.png');
    assert.equal(alphaSrc.kind, 'raster');

    const alphaGen = await generateTenantAssets({ rootDir: tmpRoot, tenantCode: 'alpha', force: true });
    assert.equal(alphaGen.sourceLogo, 'logo.png');
    for (const f of [
      'apple-touch-icon.png',
      'pwa-192.png',
      'pwa-384.png',
      'pwa-512.png',
      'pwa-maskable-192.png',
      'pwa-maskable-512.png',
      'favicon.ico',
      'favicon.svg',
    ]) {
      assert.ok(fs.existsSync(path.join(alphaDir, f)), `alpha must generate ${f}`);
    }
    const pngHeader = fs.readFileSync(path.join(alphaDir, 'pwa-192.png')).subarray(0, 4);
    assert.deepEqual([...pngHeader], [137, 80, 78, 71]);
    const icoHeader = fs.readFileSync(path.join(alphaDir, 'favicon.ico')).subarray(0, 6);
    assert.deepEqual([...icoHeader], [0, 0, 1, 0, 3, 0]);
    const wrappedSvg = fs.readFileSync(path.join(alphaDir, 'favicon.svg'), 'utf8');
    assert.ok(wrappedSvg.includes('data:image/png;base64,'), 'PNG source wraps into SVG favicon');

    // Tenant B: has BOTH logo.png AND logo.svg -> must strictly prefer logo.svg
    const betaDir = path.join(tenantsBase, 'beta');
    fs.mkdirSync(betaDir, { recursive: true });
    fs.writeFileSync(path.join(betaDir, 'logo.png'), renderFallbackBrandPng(256, {}));
    const customSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#10b981"/></svg>';
    fs.writeFileSync(path.join(betaDir, 'logo.svg'), customSvg, 'utf8');

    const betaSrc = resolveTenantSourceLogo(tmpRoot, 'beta');
    assert.equal(betaSrc.filename, 'logo.svg');
    assert.equal(betaSrc.kind, 'svg');

    const betaGen = await generateTenantAssets({ rootDir: tmpRoot, tenantCode: 'beta', force: true });
    assert.equal(betaGen.sourceLogo, 'logo.svg');
    assert.equal(fs.readFileSync(path.join(betaDir, 'favicon.svg'), 'utf8'), customSvg);

    // Suffix resolution & env layering
    assert.equal(resolveTenantDirName(tmpRoot, { TENANT_ID: 'alpha-admin' }).tenantCode, 'alpha');
    fs.writeFileSync(path.join(tmpRoot, '.env'), 'MONGODB_DB_NAME=base_db\nSHARED_FLAG=1\n', 'utf8');
    fs.writeFileSync(path.join(tmpRoot, '.env.alpha'), 'MONGODB_DB_NAME=tm_admin_alpha\n', 'utf8');
    const builtEnv = buildTenantProcessEnv(tmpRoot, 'alpha', {});
    assert.equal(builtEnv.env.TM_TENANT_CODE, 'alpha');
    assert.equal(builtEnv.env.TENANT_ID, 'alpha');
    assert.equal(builtEnv.env.MONGODB_DB_NAME, 'tm_admin_alpha');
    assert.equal(builtEnv.env.SHARED_FLAG, '1');

    // Runtime lib/tenantBranding.server.ts resolution checks
    const harness = createTsHarness({ 'server-only': {} });
    const brandingMod = harness.withStubs((load) => load('lib/tenantBranding.server.ts'));

    // Reject traversal, allow TENANT_ID fallback
    assert.deepEqual(brandingMod.resolveTenantCode('../etc/passwd'), { tenantCode: 'default', valid: false });
    const alphaBranding = brandingMod.getTenantBranding('alpha-cms', tenantsBase);
    assert.equal(alphaBranding.tenantCode, 'alpha');
    assert.equal(alphaBranding.assets.logo, '/tenants/alpha/logo.png');
    assert.equal(alphaBranding.brand.name, 'Alpha Co');

    const betaBranding = brandingMod.getTenantBranding('beta', tenantsBase);
    assert.equal(betaBranding.tenantCode, 'beta');
    assert.equal(betaBranding.assets.logo, '/tenants/beta/logo.svg');

    const betaFavicons = brandingMod.resolveTenantFavicons('beta', tenantsBase);
    assert.equal(betaFavicons.faviconSvg, '/tenants/beta/favicon.svg');
    assert.equal(betaFavicons.faviconIco, '/tenants/beta/favicon.ico');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('32. S-01 TOTP MFA via @tuanmjnh/tm-auth/totp: drift, replay rejection, recovery codes, legacy fallback, and secret encryption', async () => {
  const prevKey = process.env.PROVIDER_SECRET_KEY;
  process.env.PROVIDER_SECRET_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  try {
    const harness = createTsHarness({ 'server-only': {} });
    const totp = harness.withStubs((load) => load('server/auth/totp.ts'));
    const runtime = harness.withStubs((load) => load('server/providers/runtime.ts'));

    // Base32 encode/decode round-trip & secret generation
    const secret = totp.generateTotpSecret(20);
    assert.ok(/^[A-Z2-7]{32}$/.test(secret), `expected 32-char base32 secret, got ${secret}`);
    const rawBytes = totp.decodeBase32(secret);
    assert.equal(rawBytes.length, 20);
    assert.equal(totp.encodeBase32(rawBytes), secret);

    // otpauth URI includes issuer, encoded email, SHA1, 6 digits, 30s period
    const uri = totp.buildOtpAuthUri({ secret, accountEmail: 'Admin@Example.vn', issuer: 'TM-Admin' });
    assert.ok(uri.startsWith('otpauth://totp/TM-Admin%3Aadmin%40example.vn?'));
    assert.ok(uri.includes(`secret=${secret}`));
    assert.ok(uri.includes('digits=6'));
    assert.ok(uri.includes('period=30'));

    // TOTP verification: exact step, ±1 drift, reject ±3 drift, reject replay
    const fixedMs = 1_700_000_000_000;
    const cur = await totp.computeTotpCode(secret, fixedMs, 0);
    const prev = await totp.computeTotpCode(secret, fixedMs, -1);
    const far = await totp.computeTotpCode(secret, fixedMs, -3);

    const exactCheck = await totp.verifyTotpCode(secret, cur.code, { unixTimeMs: fixedMs });
    assert.equal(exactCheck.valid, true);
    assert.equal(exactCheck.step, cur.step);

    const driftCheck = await totp.verifyTotpCode(secret, prev.code, { unixTimeMs: fixedMs });
    assert.equal(driftCheck.valid, true);
    assert.equal(driftCheck.step, prev.step);

    assert.equal((await totp.verifyTotpCode(secret, far.code, { unixTimeMs: fixedMs })).valid, false);
    assert.equal((await totp.verifyTotpCode(secret, '12ab56', { unixTimeMs: fixedMs })).valid, false);

    // Replay rejection when step <= lastUsedStep
    const replay = await totp.verifyTotpCode(secret, cur.code, {
      unixTimeMs: fixedMs,
      lastUsedStep: cur.step,
    });
    assert.equal(replay.valid, false);
    assert.equal(replay.replayed, true);

    // Recovery codes via @tuanmjnh/tm-auth/totp: 8 unambiguous XXXXX-XXXXX codes, single-use consumption
    const rc = await totp.generateRecoveryCodes();
    assert.equal(rc.plainCodes.length, 8);
    assert.equal(rc.hashes.length, 8);
    assert.match(rc.plainCodes[0], /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);

    // Case- and hyphen-insensitive match consumes exactly one code
    const loweredNoDash = rc.plainCodes[2].toLowerCase().replace('-', '');
    const firstUse = await totp.consumeRecoveryCode(rc.hashes, loweredNoDash);
    assert.equal(firstUse.valid, true);
    assert.equal(firstUse.remainingHashes.length, 7);

    // Reuse of same recovery code must fail
    const secondUse = await totp.consumeRecoveryCode(firstUse.remainingHashes, rc.plainCodes[2]);
    assert.equal(secondUse.valid, false);
    assert.equal(secondUse.remainingHashes.length, 7);

    // Legacy pre-0.2.0 recovery hash fallback stays valid
    const legacyPlain = 'ABCD-EFGH';
    const legacyHash = totp.hashLegacyRecoveryCode(legacyPlain);
    const legacyUse = await totp.consumeRecoveryCode([legacyHash], 'abcd efgh');
    assert.equal(legacyUse.valid, true);
    assert.equal(legacyUse.remainingHashes.length, 0);

    // Encrypted secret round-trip at rest
    const encrypted = runtime.encryptProviderSecret(secret);
    assert.ok(encrypted.startsWith('v2:') || encrypted.startsWith('v1:'));
    assert.ok(!encrypted.includes(secret));
    assert.equal(runtime.decryptProviderSecret(encrypted), secret);
  } finally {
    if (prevKey === undefined) delete process.env.PROVIDER_SECRET_KEY;
    else process.env.PROVIDER_SECRET_KEY = prevKey;
  }
});

test('33. S-01 escalating account lockout, MFA enforcement policy, and MFA challenge token isolation', () => {
  const prevSecret = process.env.AUTH_SESSION_SECRET;
  process.env.AUTH_SESSION_SECRET = 'unit-test-session-secret-that-is-over-32-chars-long!!';
  try {
    const harness = createTsHarness({ 'server-only': {} });
    const policyMod = harness.withStubs((load) => load('server/auth/securityPolicy.ts'));
    const sessionMod = harness.withStubs((load) => load('server/auth/session.ts'));

    // Normalization clamping
    const clamped = policyMod.normalizeSecurityPolicy({
      mfaEnforcement: 'bogus',
      maxFailedAttempts: 99,
      baseLockMinutes: 1,
    });
    assert.deepEqual(clamped, {
      mfaEnforcement: 'off',
      maxFailedAttempts: 15,
      baseLockMinutes: 5,
    });

    // Role enforcement matrix
    assert.equal(policyMod.isMfaRequiredForRole('root', { mfaEnforcement: 'off', maxFailedAttempts: 5, baseLockMinutes: 15 }), false);
    assert.equal(policyMod.isMfaRequiredForRole('root', { mfaEnforcement: 'privileged', maxFailedAttempts: 5, baseLockMinutes: 15 }), true);
    assert.equal(policyMod.isMfaRequiredForRole('admin', { mfaEnforcement: 'privileged', maxFailedAttempts: 5, baseLockMinutes: 15 }), true);
    assert.equal(policyMod.isMfaRequiredForRole('staff', { mfaEnforcement: 'privileged', maxFailedAttempts: 5, baseLockMinutes: 15 }), false);
    assert.equal(policyMod.isMfaRequiredForRole('staff', { mfaEnforcement: 'all_staff', maxFailedAttempts: 5, baseLockMinutes: 15 }), true);
    assert.equal(policyMod.isMfaRequiredForRole('customer', { mfaEnforcement: 'all_staff', maxFailedAttempts: 5, baseLockMinutes: 15 }), false);

    // Escalating lockout backoff: 5 fails -> 15m -> 30m -> 60m -> capped at 24h
    const policy = { mfaEnforcement: 'off', maxFailedAttempts: 5, baseLockMinutes: 15 };
    const t0 = 1_700_000_000_000;
    const f4 = policyMod.computeLockoutFailureState({ failedLoginAttempts: 3, lockLevel: 0 }, policy, t0);
    assert.equal(f4.triggeredLock, false);
    assert.equal(f4.failedLoginAttempts, 4);
    assert.equal(f4.attemptsRemaining, 1);

    const l1 = policyMod.computeLockoutFailureState({ failedLoginAttempts: 4, lockLevel: 0 }, policy, t0);
    assert.equal(l1.triggeredLock, true);
    assert.equal(l1.lockLevel, 1);
    assert.equal(l1.lockDurationMinutes, 15);
    assert.equal(policyMod.isAccountLocked({ lockedUntil: l1.lockedUntil }, t0 + 1000).locked, true);
    assert.equal(policyMod.isAccountLocked({ lockedUntil: l1.lockedUntil }, t0 + 16 * 60_000).locked, false);

    const l2 = policyMod.computeLockoutFailureState({ failedLoginAttempts: 4, lockLevel: 1 }, policy, t0);
    assert.equal(l2.lockDurationMinutes, 30);
    const l3 = policyMod.computeLockoutFailureState({ failedLoginAttempts: 4, lockLevel: 2 }, policy, t0);
    assert.equal(l3.lockDurationMinutes, 60);
    const lCap = policyMod.computeLockoutFailureState({ failedLoginAttempts: 4, lockLevel: 10 }, policy, t0);
    assert.equal(lCap.lockDurationMinutes, 24 * 60);

    assert.deepEqual(policyMod.getClearLockoutPatch(), {
      failedLoginAttempts: 0,
      lockLevel: 0,
      lockedUntil: null,
      lastFailedLoginAt: null,
    });

    // MFA challenge token strictly isolated from session tokens and mode mismatches
    const verifyChallenge = sessionMod.signMfaChallengeToken({
      accountId: 'acc1',
      email: 'admin@example.vn',
      role: 'admin',
      mode: 'mfa_verify',
    });
    assert.equal(sessionMod.verifySessionToken(verifyChallenge.token), null, 'challenge token must not pass as session token');
    assert.equal(sessionMod.verifyMfaChallengeToken(verifyChallenge.token, 'mfa_setup'), null, 'mfa_verify must not satisfy mfa_setup');
    const verified = sessionMod.verifyMfaChallengeToken(verifyChallenge.token, 'mfa_verify');
    assert.equal(verified?.accountId, 'acc1');
    assert.equal(verified?.mode, 'mfa_verify');

    // @tuanmjnh/tm-auth session adapter propagates MFA claims cleanly
    const authSess = sessionMod.toTmAuthSession(
      {
        id: 'acc1',
        email: 'admin@example.vn',
        displayName: 'Admin',
        role: 'admin',
        roleCodes: [],
        linkedEntityCode: '',
        provider: 'local',
      },
      '2027-01-01T00:00:00.000Z',
      { mfaEnabled: true }
    );
    assert.equal(authSess.user?.claims?.mfaEnabled, true);
    assert.equal(authSess.user?.claims?.totpEnabled, true);
    const anonSess = sessionMod.toTmAuthSession(null);
    assert.equal(anonSess.state, 'unauthenticated');
  } finally {
    if (prevSecret === undefined) delete process.env.AUTH_SESSION_SECRET;
    else process.env.AUTH_SESSION_SECRET = prevSecret;
  }
});

test('34. S-01 dual-control security action approvals, preview diffs, and execution guards', async () => {
  const auditCalls = [];
  const revokedJtis = [];
  let invalidated = 0;
  let lastAccountUpdate = null;
  let mockTarget = null;
  let mockOtherCount = 1;
  let mockSessions = [];

  const mockAccountModel = {
    findById: () => ({ lean: async () => mockTarget }),
    countDocuments: async () => mockOtherCount,
    updateOne: async (filter, update) => {
      lastAccountUpdate = { filter, update };
    },
  };
  const mockSessionModel = {
    find: () => ({ select: () => ({ lean: async () => mockSessions }) }),
    updateMany: async () => ({ modifiedCount: mockSessions.length }),
  };

  const harness = createTsHarness({
    'server-only': {},
    '@/server/audit/recordAudit': {
      recordAuditLog: async (_conn, entry) => {
        auditCalls.push(entry);
      },
    },
    '@/server/auth/guard': {
      invalidateWorkspaceAuthCache: () => {
        invalidated += 1;
      },
    },
    '@/server/auth/session': {
      revokeJtiPersistent: async (jti, _exp, by, reason) => {
        revokedJtis.push({ jti, by, reason });
      },
    },
    '@/server/models/Account': {
      getAccountModel: () => mockAccountModel,
    },
    '@/server/models/UserSession': {
      getUserSessionModel: () => mockSessionModel,
    },
  });

  const actions = harness.withStubs((load) => load('server/auth/securityActions.ts'));

  // Preview diffs
  const diffRole = actions.buildSecurityActionPreviewDiff(
    'change_role',
    { role: 'staff', roleCodes: ['sales'], mfa: { enabled: false } },
    { role: 'admin', roleCodes: [], revokeSessions: true }
  );
  assert.equal(diffRole[0].before, 'staff');
  assert.equal(diffRole[0].after, 'admin');

  // Dual-control evaluation rules
  const pendingStaffReq = {
    status: 'pending',
    targetRole: 'staff',
    actionType: 'reset_password',
    payload: {},
    requestedBy: { id: 'admin-1' },
  };
  // Self-approval forbidden
  const selfApprove = actions.evaluateSecurityActionApproval({ id: 'admin-1', role: 'admin' }, pendingStaffReq, 'approve');
  assert.equal(selfApprove.allowed, false);
  assert.equal(selfApprove.code, 'SELF_APPROVAL_FORBIDDEN');
  // Another admin can approve
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'admin-2', role: 'admin' }, pendingStaffReq, 'approve').allowed, true);
  // Staff cannot review
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'staff-1', role: 'staff' }, pendingStaffReq, 'approve').allowed, false);
  // Requester can cancel own draft; unrelated admin cannot
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'admin-1', role: 'admin' }, pendingStaffReq, 'cancel').allowed, true);
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'admin-2', role: 'admin' }, pendingStaffReq, 'cancel').allowed, false);
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'root-1', role: 'root' }, pendingStaffReq, 'cancel').allowed, true);
  // Non-root cannot approve actions affecting root role
  const promoteRoot = { ...pendingStaffReq, actionType: 'change_role', payload: { role: 'root' } };
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'admin-2', role: 'admin' }, promoteRoot, 'approve').code, 'ROOT_REQUIRED');
  assert.equal(actions.evaluateSecurityActionApproval({ id: 'root-1', role: 'root' }, promoteRoot, 'approve').allowed, true);

  // Execute: reset_mfa clears MFA and revokes active sessions
  mockTarget = { _id: { toString: () => 't1' }, email: 'u@x.vn', role: 'staff', active: true, linkedEntityCode: 'NV-1' };
  mockSessions = [{ jti: 'jti-1', expiresAt: new Date(Date.now() + 60_000) }];
  const reviewer = { id: 'admin-2', email: 'rev@x.vn', displayName: 'Rev', role: 'admin', roleCodes: [], linkedEntityCode: '', provider: 'local' };
  const mfaRes = await actions.executeSecurityActionRequest(
    {},
    {
      _id: { toString: () => 'req-1' },
      actionType: 'reset_mfa',
      targetAccountId: 't1',
      payload: { revokeSessions: true },
      requestedBy: { id: 'admin-1', email: 'req@x.vn', displayName: 'Req', role: 'admin' },
    },
    reviewer,
    'rid-1'
  );
  assert.equal(mfaRes.ok, true);
  assert.equal(mfaRes.revokedSessions, 1);
  assert.equal(lastAccountUpdate.update.$set['mfa.enabled'], false);
  assert.equal(revokedJtis.length, 1);
  assert.equal(revokedJtis[0].jti, 'jti-1');
  assert.ok(invalidated >= 1);
  assert.equal(auditCalls.length, 1);

  // Execute: cannot demote last active root account
  mockTarget = { _id: { toString: () => 'r1' }, email: 'root@x.vn', role: 'root', active: true, linkedEntityCode: '' };
  mockOtherCount = 0;
  const demoteLastRoot = await actions.executeSecurityActionRequest(
    {},
    {
      _id: { toString: () => 'req-2' },
      actionType: 'change_role',
      targetAccountId: 'r1',
      payload: { role: 'staff', roleCodes: [] },
      requestedBy: { id: 'root-2', email: 'r2@x.vn', displayName: 'R2', role: 'root' },
    },
    { ...reviewer, id: 'root-1', role: 'root' },
    'rid-2'
  );
  assert.equal(demoteLastRoot.ok, false);
  assert.equal(demoteLastRoot.status, 409);

  // Execute: unlock_account clears lockout without revoking sessions
  revokedJtis.length = 0;
  mockTarget = { _id: { toString: () => 'u2' }, email: 'u2@x.vn', role: 'staff', active: true, linkedEntityCode: '' };
  const unlockRes = await actions.executeSecurityActionRequest(
    {},
    {
      _id: { toString: () => 'req-3' },
      actionType: 'unlock_account',
      targetAccountId: 'u2',
      payload: { revokeSessions: true },
      requestedBy: { id: 'admin-1', email: 'req@x.vn', displayName: 'Req', role: 'admin' },
    },
    reviewer,
    'rid-3'
  );
  assert.equal(unlockRes.ok, true);
  assert.equal(unlockRes.revokedSessions, 0);
  assert.equal(lastAccountUpdate.update.$set.lockedUntil, null);
  assert.equal(revokedJtis.length, 0);
});

test('35. WebAuthn Passkey RP resolution, summary sanitization, and single-use challenge lifecycle', async () => {
  const challengeRows = [];
  const mockChallengeModel = {
    create: async (doc) => {
      challengeRows.push({ ...doc });
      return doc;
    },
    findOneAndUpdate: (filter, update) => ({
      lean: async () => {
        const hit = challengeRows.find(
          (row) =>
            row.challengeId === filter.challengeId &&
            row.purpose === filter.purpose &&
            row.usedAt === null &&
            row.expiresAt > filter.expiresAt.$gt &&
            (!filter.accountId || row.accountId === filter.accountId)
        );
        if (!hit) return null;
        Object.assign(hit, update.$set);
        return hit;
      },
    }),
  };

  const harness = createTsHarness({
    'server-only': {},
    '@/server/models/PasskeyChallenge': {
      getPasskeyChallengeModel: () => mockChallengeModel,
    },
  });

  const passkeyMod = harness.withStubs((load) => load('server/auth/passkey.ts'));

  // 1. RP config strips ports and prefers forwarded HTTPS origin
  const rp = passkeyMod.resolveWebAuthnRpConfig({
    headers: new Headers({
      'x-forwarded-host': 'admin.example.vn:443',
      'x-forwarded-proto': 'https',
    }),
    nextUrl: new URL('http://localhost:3000/api/auth/passkey/login/start'),
  });
  assert.equal(rp.rpID, 'admin.example.vn');
  assert.ok(rp.expectedOrigins.includes('https://admin.example.vn'));

  // 2. toPasskeySummary conforms to @tuanmjnh/tm-auth and strips raw publicKey/aaguid
  const summary = passkeyMod.toPasskeySummary({
    _id: { toString: () => 'pk-1' },
    credentialId: 'cred-abc',
    publicKey: Buffer.from('secret-bytes'),
    aaguid: '00000000-0000-0000-0000-000000000000',
    name: 'MacBook Touch ID',
    deviceType: 'multiDevice',
    backedUp: true,
    transports: ['internal'],
    createdAt: new Date('2026-12-18T12:00:00Z'),
    lastUsedAt: null,
  });
  assert.equal(summary.id, 'pk-1');
  assert.equal(summary.credentialId, 'cred-abc');
  assert.equal(summary.backedUp, true);
  assert.equal('publicKey' in summary, false);
  assert.equal('aaguid' in summary, false);

  // 3. Label sanitization trims control characters & caps length
  assert.equal(passkeyMod.sanitizePasskeyLabel('  \u0007My Key\n '), 'My Key');
  assert.equal(passkeyMod.sanitizePasskeyLabel(''), 'Passkey');
  assert.equal(passkeyMod.sanitizePasskeyLabel('x'.repeat(120)).length, 80);

  // 4. Single-use atomic challenge consumption blocks replay & wrong account/purpose
  const nowMs = 1_700_000_000_000;
  const created = await passkeyMod.createPasskeyChallenge(
    {},
    { purpose: 'register', challenge: 'chal-xyz', accountId: 'acc-1', nowMs }
  );
  assert.equal(
    await passkeyMod.consumePasskeyChallenge(
      {},
      { challengeId: created.challengeId, purpose: 'login', nowMs: nowMs + 1000 }
    ),
    null
  );
  assert.equal(
    await passkeyMod.consumePasskeyChallenge(
      {},
      { challengeId: created.challengeId, purpose: 'register', accountId: 'acc-2', nowMs: nowMs + 1000 }
    ),
    null
  );
  const first = await passkeyMod.consumePasskeyChallenge(
    {},
    { challengeId: created.challengeId, purpose: 'register', accountId: 'acc-1', nowMs: nowMs + 1000 }
  );
  assert.equal(first?.challenge, 'chal-xyz');
  // Second consume must fail (replay blocked)
  assert.equal(
    await passkeyMod.consumePasskeyChallenge(
      {},
      { challengeId: created.challengeId, purpose: 'register', accountId: 'acc-1', nowMs: nowMs + 2000 }
    ),
    null
  );
});

test('36. Profile device label parsing and UserSession serialization flags', () => {
  const harness = createTsHarness({ 'server-only': {} });
  const deviceMod = harness.withStubs((load) => load('lib/deviceLabel.ts'));
  const sessionModelMod = harness.withStubs((load) => load('server/models/UserSession.ts'));

  assert.deepEqual(
    deviceMod.parseUserAgentDevice(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    ),
    { kind: 'desktop', browser: 'Chrome', os: 'macOS', label: 'Chrome · macOS' }
  );
  assert.deepEqual(
    deviceMod.parseUserAgentDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
    ),
    { kind: 'mobile', browser: 'Safari', os: 'iOS', label: 'Safari · iOS' }
  );
  assert.equal(
    deviceMod.parseUserAgentDevice('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1').kind,
    'tablet'
  );
  assert.equal(deviceMod.parseUserAgentDevice('').label, 'Unknown device');

  const future = new Date(Date.now() + 3_600_000);
  const past = new Date(Date.now() - 3_600_000);
  const active = sessionModelMod.serializeUserSession(
    {
      _id: { toString: () => 's1' },
      jti: 'jti-active-1',
      accountId: 'acc-1',
      email: 'u@example.vn',
      displayName: 'User',
      role: 'staff',
      userAgent: 'Mozilla/5.0 Chrome/131',
      ip: '127.0.0.1',
      revokedAt: null,
      expiresAt: future,
      createdAt: new Date(),
    },
    'jti-active-1'
  );
  assert.equal(active.status, 'active');
  assert.equal(active.isCurrent, true);

  const revoked = sessionModelMod.serializeUserSession(
    {
      _id: { toString: () => 's2' },
      jti: 'jti-revoked-2',
      accountId: 'acc-1',
      email: 'u@example.vn',
      displayName: 'User',
      role: 'staff',
      userAgent: '',
      ip: '10.0.0.1',
      revokedAt: new Date(),
      expiresAt: future,
      createdAt: new Date(),
    },
    'jti-active-1'
  );
  assert.equal(revoked.status, 'revoked');
  assert.equal(revoked.isCurrent, false);

  const expired = sessionModelMod.serializeUserSession(
    {
      _id: { toString: () => 's3' },
      jti: 'jti-expired-3',
      accountId: 'acc-1',
      email: 'u@example.vn',
      displayName: 'User',
      role: 'staff',
      userAgent: '',
      ip: '',
      revokedAt: null,
      expiresAt: past,
      createdAt: past,
    },
    'jti-active-1'
  );
  assert.equal(expired.status, 'expired');
});

// ---------------------------------------------------------------------------
// Test 37: Self-service profile validation, avatar URL safety & tm-auth avatarUrl
// ---------------------------------------------------------------------------
test('37. profileValidation: safe avatar URLs, phone validation, initials & toTmAuthSession avatarUrl', () => {
  const harness = createTsHarness({});
  const profileMod = harness.withStubs((load) => load('lib/profileValidation.ts'));

  // Safe avatar URLs allowed
  assert.equal(profileMod.isSafeAvatarUrl(''), true);
  assert.equal(profileMod.isSafeAvatarUrl('/api/media/file/general/2026-12/abc-avatar.webp'), true);
  assert.equal(profileMod.isSafeAvatarUrl('https://cdn.example.com/u/avatar.png'), true);
  assert.equal(profileMod.isSafeAvatarUrl('http://localhost:3000/img/a.jpg'), true);

  // Unsafe avatar URLs blocked
  assert.equal(profileMod.isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(profileMod.isSafeAvatarUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(profileMod.isSafeAvatarUrl('vbscript:msgbox(1)'), false);
  assert.equal(profileMod.isSafeAvatarUrl('//evil.example.com/a.png'), false);
  assert.equal(profileMod.isSafeAvatarUrl('https://user:pass@example.com/a.png'), false);
  assert.equal(profileMod.isSafeAvatarUrl('/bad\\path.png'), false);
  assert.equal(profileMod.isSafeAvatarUrl('https://example.com/\nfoo.png'), false);
  assert.equal(profileMod.normalizeAvatarUrl('javascript:alert(1)'), '');
  assert.equal(
    profileMod.normalizeAvatarUrl('  https://cdn.example.com/me.webp  '),
    'https://cdn.example.com/me.webp'
  );

  // Phone validation
  assert.equal(profileMod.isValidProfilePhone(''), true);
  assert.equal(profileMod.isValidProfilePhone('+84 912 345 678'), true);
  assert.equal(profileMod.isValidProfilePhone('(028) 3822-1111'), true);
  assert.equal(profileMod.isValidProfilePhone('12'), false);
  assert.equal(profileMod.isValidProfilePhone('not-a-phone!'), false);

  // Initials helper
  assert.equal(profileMod.getInitials('Nguyen Van An', 'an@example.com'), 'NA');
  assert.equal(profileMod.getInitials('Admin', 'admin@example.com'), 'AD');
  assert.equal(profileMod.getInitials('', 'hello@example.com'), 'HE');
  assert.equal(profileMod.getInitials('', ''), '');

  // tm-auth session carries avatarUrl safely
  const sessionHarness = createTsHarness({
    'server-only': {},
    '@/server/db/mongodb': { getMongoConnection: async () => null },
    '@/server/models/RevokedSession': { getRevokedSessionModel: () => ({}) },
  });
  const sessionMod = sessionHarness.withStubs((load) => load('server/auth/session.ts'));
  const tmSess = sessionMod.toTmAuthSession({
    id: 'acc-99',
    email: 'me@example.com',
    displayName: 'Alex Nguyen',
    avatar: '/api/media/file/general/2026-12/alex.png',
    role: 'admin',
    roleCodes: [],
    linkedEntityCode: '',
    provider: 'local',
  });
  assert.equal(tmSess.user?.avatarUrl, '/api/media/file/general/2026-12/alex.png');
  const tmSessNoAvatar = sessionMod.toTmAuthSession({
    id: 'acc-100',
    email: 'me2@example.com',
    displayName: 'No Pic',
    avatar: '',
    role: 'customer',
    roleCodes: [],
    linkedEntityCode: 'CUST-1',
    provider: 'local',
  });
  assert.equal(tmSessNoAvatar.user?.avatarUrl, undefined);
});

// ---------------------------------------------------------------------------
// Test 38: Legacy media/Cloudinary browser sync storage cleanup predicates
// ---------------------------------------------------------------------------
test('38. mediaCacheCleanup: flags legacy media/cloudinary sync artifacts and protects UI prefs & PWA shell cache', () => {
  const harness = createTsHarness({});
  const cleanupMod = harness.withStubs((load) => load('lib/mediaCacheCleanup.ts'));

  // Legacy localStorage/sessionStorage keys flagged
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-media-cache'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-media-sync'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-media-assets'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('cloudinary-sync'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('cloudinary_cache_v1'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('media-library'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-media-items'), true);

  // Protected UI preferences, auth, and unrelated keys preserved
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-theme'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-appearance'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-locale'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-languages'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-pricing-config'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-noti-prefs'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncStorageKey('tm-admin-ai-chat-threads'), false);

  // IndexedDB legacy names
  assert.equal(cleanupMod.isLegacyMediaSyncDbName('tm-admin-media'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncDbName('cloudinary-cache'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncDbName('tm-media-sync'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncDbName('keyval-store'), false);

  // CacheStorage names: remove media caches, preserve active PWA shell cache
  assert.equal(cleanupMod.isLegacyMediaSyncCacheName('tm-media-cache-v1'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncCacheName('cloudinary-images'), true);
  assert.equal(cleanupMod.isLegacyMediaSyncCacheName('tm-admin-pwa-v3'), false);
  assert.equal(cleanupMod.isLegacyMediaSyncCacheName('tm-admin-pwa-v4'), false);
});

// ---------------------------------------------------------------------------
// Test 39: Seed Studio v2 — catalog, EAN-13, dry_run, full_showcase, purge safety
// ---------------------------------------------------------------------------
test('39. Seed Studio v2: catalog, EAN-13 check digits, full_showcase counts, opt-in demo accounts & purge safety', async () => {
  function getByPath(obj, dotPath) {
    return dotPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
  }

  function matchesFilter(doc, filter = {}) {
    for (const [k, cond] of Object.entries(filter)) {
      if (k === '$or' && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      const val = getByPath(doc, k);
      if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && !(cond instanceof RegExp)) {
        if ('$in' in cond && !cond.$in.includes(val)) return false;
        if ('$nin' in cond && cond.$nin.includes(val)) return false;
        if ('$ne' in cond && val === cond.$ne) return false;
        if ('$exists' in cond && Boolean(val !== undefined) !== Boolean(cond.$exists)) return false;
        continue;
      }
      if (cond instanceof RegExp) {
        if (typeof val !== 'string' || !cond.test(val)) return false;
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  function setByPath(obj, dotPath, value) {
    const parts = dotPath.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function createMemoryMongo() {
    const store = new Map();
    let seq = 1;
    function getCol(name) {
      if (!store.has(name)) store.set(name, []);
      return store.get(name);
    }
    const db = {
      collection(name) {
        const docs = getCol(name);
        return {
          async countDocuments(filter = {}) {
            return docs.filter((d) => matchesFilter(d, filter)).length;
          },
          async findOne(filter = {}) {
            const found = docs.find((d) => matchesFilter(d, filter));
            return found ? { ...found } : null;
          },
          find(filter = {}) {
            let matched = docs.filter((d) => matchesFilter(d, filter)).map((d) => ({ ...d }));
            const cursor = {
              sort() {
                return cursor;
              },
              limit(n) {
                if (typeof n === 'number' && n >= 0) matched = matched.slice(0, n);
                return cursor;
              },
              project() {
                return cursor;
              },
              async toArray() {
                return matched;
              },
            };
            return cursor;
          },
          async insertOne(doc) {
            const insertedId = doc._id ?? `id_${seq++}`;
            docs.push({ ...doc, _id: insertedId });
            return { acknowledged: true, insertedId };
          },
          async updateOne(filter, update, options) {
            const idx = docs.findIndex((d) => matchesFilter(d, filter));
            if (idx === -1) {
              if (options?.upsert) {
                const insertedId = `id_${seq++}`;
                const next = { _id: insertedId, ...filter, ...(update?.$set || {}) };
                docs.push(next);
                return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedId: insertedId };
              }
              return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
            }
            if (update?.$set) {
              for (const [k, v] of Object.entries(update.$set)) setByPath(docs[idx], k, v);
            }
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
          },
          async deleteMany(filter = {}) {
            const before = docs.length;
            const kept = docs.filter((d) => !matchesFilter(d, filter));
            store.set(name, kept);
            return { acknowledged: true, deletedCount: before - kept.length };
          },
        };
      },
    };
    return { conn: { db }, store, getDocs: (n) => store.get(n) || [] };
  }

  function isValidEan13(code) {
    if (!/^\d{13}$/.test(code)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = Number(code[i]);
      sum += i % 2 === 0 ? digit : digit * 3;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === Number(code[12]);
  }

  const harness = createTsHarness({
    '@/server/auth/password': {
      hashPassword: async (pw) => `hashed:${pw.length}`,
    },
  });

  const { seedCatalog, showcaseData, engine } = harness.withStubs((load) => ({
    seedCatalog: load('lib/seedCatalog.ts'),
    showcaseData: load('server/seed/showcaseData.ts'),
    engine: load('server/seed/engine.ts'),
  }));

  // 1) Catalog definitions
  assert.equal(seedCatalog.SEED_MODULES.length, 15);
  assert.equal(seedCatalog.SEED_INDUSTRIES.length, 5);
  assert.ok(seedCatalog.SEED_INDUSTRIES.some((i) => i.id === 'multi_category_showcase'));
  assert.equal(seedCatalog.SEED_SCALES.length, 4);
  assert.ok(seedCatalog.SEED_SCALES.some((s) => s.id === 'full_showcase'));
  assert.equal(seedCatalog.DEFAULT_SELECTED_MODULE_IDS.includes('demo_accounts'), false);
  assert.equal(seedCatalog.DEFAULT_SEED_OPTIONS.includeDemoAccounts, false);

  // 2) EAN-13 validity
  for (let i = 0; i < 20; i++) {
    const code = showcaseData.buildValidEan13(2026, i, i % 3);
    assert.ok(isValidEan13(code), `invalid EAN-13 generated: ${code}`);
  }

  // 3) Dry-run must perform 0 DB writes
  const dryMem = createMemoryMongo();
  const dryReport = await engine.runCustomSeed(
    dryMem.conn,
    {
      modules: [...seedCatalog.DEFAULT_SELECTED_MODULE_IDS],
      industry: 'multi_category_showcase',
      scale: 'full_showcase',
      mode: 'dry_run',
      dateRangeDays: 30,
      seedNumber: 2026,
      autoResolveDependencies: true,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  assert.equal(dryReport.dryRun, true);
  assert.ok(dryReport.totals.inserted > 0);
  for (const [, docs] of dryMem.store.entries()) {
    assert.equal(docs.length, 0);
  }

  // 4) Full Showcase run with includeDemoAccounts = false
  const mem = createMemoryMongo();
  await mem.conn.db.collection('products').insertOne({ sku: 'REAL-001', name: { vi: 'SP thật' } });
  await mem.conn.db.collection('accounts').insertOne({ email: 'owner@real.local', role: 'root' });

  const report = await engine.runCustomSeed(
    mem.conn,
    {
      modules: [...seedCatalog.DEFAULT_SELECTED_MODULE_IDS],
      industry: 'multi_category_showcase',
      scale: 'full_showcase',
      mode: 'upsert_missing',
      dateRangeDays: 30,
      seedNumber: 2026,
      autoResolveDependencies: true,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  assert.equal(report.ok, true);
  assert.equal(report.generatedDemoAccounts, undefined);

  const products = mem.getDocs('products').filter((d) => d._seedTag === seedCatalog.SEED_TAG);
  assert.equal(products.length, 69);
  const variableProducts = products.filter((p) => Array.isArray(p.variants) && p.variants.length > 0);
  assert.ok(variableProducts.length >= 21, `expected >=21 variable products, got ${variableProducts.length}`);
  assert.ok(products.every((p) => typeof p.barcode === 'string' && isValidEan13(p.barcode)));

  assert.equal(mem.getDocs('roles').length, 13);
  assert.equal(mem.getDocs('warehouses').length, 3);
  assert.equal(mem.getDocs('attributes').length, 4);
  assert.equal(mem.getDocs('options').length, 4);
  assert.ok(mem.getDocs('warehouse_stocks').length >= 165, `expected >=165 warehouse_stocks, got ${mem.getDocs('warehouse_stocks').length}`);
  assert.equal(mem.getDocs('posts').length, 114);
  assert.equal(mem.getDocs('static_pages').length, 7);
  const menuGroups = new Set(mem.getDocs('menu_items').map((m) => m.menu));
  assert.equal(menuGroups.size, 9);
  assert.ok(mem.getDocs('menu_items').some((m) => Boolean(m.parentId)));
  assert.equal(mem.getDocs('orders').length, 60);
  assert.ok(mem.getDocs('orders').some((o) => o.orderType === 'project_tender'));
  assert.equal(mem.getDocs('delivery_trips').length, 6);
  assert.equal(mem.getDocs('delivery_dispatches').length, 16);
  assert.equal(mem.getDocs('media_assets').length, 70);
  assert.ok(mem.getDocs('media_assets').every((m) => m.provider === 'link'));
  assert.equal(mem.getDocs('content_redirects').length, 12);
  assert.equal(mem.getDocs('staff').length, 14);
  assert.equal(mem.getDocs('attendances').length, 140);
  assert.equal(mem.getDocs('accounts').length, 1);

  // 5) Opt-in demo accounts creates @demo.local hashed accounts without storing plaintext passwords
  const optInReport = await engine.runCustomSeed(
    mem.conn,
    {
      modules: ['demo_accounts'],
      industry: 'multi_category_showcase',
      scale: 'minimal',
      mode: 'upsert_missing',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: true,
      includeDemoAccounts: true,
    },
    'Root Tester'
  );
  assert.ok(Array.isArray(optInReport.generatedDemoAccounts) && optInReport.generatedDemoAccounts.length > 0);
  for (const gen of optInReport.generatedDemoAccounts) {
    assert.ok(gen.email.endsWith('@demo.local'));
    const stored = mem.getDocs('accounts').find((a) => a.email === gen.email);
    assert.ok(stored, `account not persisted: ${gen.email}`);
    assert.equal('tempPassword' in stored, false);
    assert.equal(stored.passwordHash, `hashed:${gen.tempPassword.length}`);
  }
  const accountCountBeforePurge = mem.getDocs('accounts').length;

  // 6) Safe purge removes ONLY tagged sample docs, never real data or protected collections
  const purgeReport = await engine.purgeSeededData(mem.conn, { dryRun: false }, 'Root Tester');
  assert.ok(purgeReport.totalDeleted > 0);
  assert.equal(mem.getDocs('products').length, 1);
  assert.equal(mem.getDocs('products')[0].sku, 'REAL-001');
  assert.equal(mem.getDocs('accounts').length, accountCountBeforePurge);
  assert.equal(mem.getDocs('roles').length, 13);
  assert.equal(mem.getDocs('companies').length, 1);
  assert.equal(mem.getDocs('languages').length, 2);
});

// ---------------------------------------------------------------------------
// Test 40: Seed Studio standalone Root-only route & scoped reseedSeededData
// ---------------------------------------------------------------------------
test('40. Seed Studio standalone route (/seed) is Root-only and reseedSeededData is safely scoped', async () => {
  const harness = createTsHarness({
    '@/server/auth/password': {
      hashPassword: async (pw) => `hashed:${pw.length}`,
    },
  });

  const { adminRoutes, seedCatalog, engine } = harness.withStubs((load) => ({
    adminRoutes: load('lib/adminRoutes.ts'),
    seedCatalog: load('lib/seedCatalog.ts'),
    engine: load('server/seed/engine.ts'),
  }));

  // 1) Route /seed strictly restricted to root accounts
  assert.equal(adminRoutes.ADMIN_TAB_TO_PATH['seed-studio'], '/seed');
  assert.equal(adminRoutes.getTabFromPathname('/seed'), 'seed-studio');
  assert.equal(adminRoutes.ROOT_ONLY_TABS.has('seed-studio'), true);
  assert.equal(adminRoutes.STAFF_RESTRICTED_TABS.has('seed-studio'), true);

  // 2) Scoped reseed on memory MongoDB
  function getByPath(obj, dotPath) {
    return dotPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
  }
  function matchesFilter(doc, filter = {}) {
    for (const [k, cond] of Object.entries(filter)) {
      if (k === '$or' && Array.isArray(cond)) {
        if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      const val = getByPath(doc, k);
      if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && !(cond instanceof RegExp)) {
        if ('$in' in cond && !cond.$in.includes(val)) return false;
        if ('$nin' in cond && cond.$nin.includes(val)) return false;
        if ('$ne' in cond && val === cond.$ne) return false;
        if ('$exists' in cond && Boolean(val !== undefined) !== Boolean(cond.$exists)) return false;
        continue;
      }
      if (cond instanceof RegExp) {
        if (typeof val !== 'string' || !cond.test(val)) return false;
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }
  function setByPath(obj, dotPath, value) {
    const parts = dotPath.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }
  const store = new Map();
  let seq = 1;
  const getCol = (n) => {
    if (!store.has(n)) store.set(n, []);
    return store.get(n);
  };
  const conn = {
    db: {
      collection(name) {
        const docs = getCol(name);
        return {
          async countDocuments(f = {}) {
            return docs.filter((d) => matchesFilter(d, f)).length;
          },
          async findOne(f = {}) {
            const hit = docs.find((d) => matchesFilter(d, f));
            return hit ? { ...hit } : null;
          },
          find(f = {}) {
            let list = docs.filter((d) => matchesFilter(d, f)).map((d) => ({ ...d }));
            const c = {
              sort() { return c; },
              limit(n) { if (typeof n === 'number') list = list.slice(0, n); return c; },
              project() { return c; },
              async toArray() { return list; },
            };
            return c;
          },
          async insertOne(doc) {
            const insertedId = doc._id ?? `id_${seq++}`;
            docs.push({ ...doc, _id: insertedId });
            return { acknowledged: true, insertedId };
          },
          async updateOne(f, upd) {
            const idx = docs.findIndex((d) => matchesFilter(d, f));
            if (idx === -1) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
            if (upd?.$set) {
              for (const [k, v] of Object.entries(upd.$set)) setByPath(docs[idx], k, v);
            }
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
          },
          async deleteMany(f = {}) {
            const before = docs.length;
            const kept = docs.filter((d) => !matchesFilter(d, f));
            store.set(name, kept);
            return { acknowledged: true, deletedCount: before - kept.length };
          },
        };
      },
    },
  };

  // Seed initial data + one real untagged customer + one real account
  await conn.db.collection('customers').insertOne({ code: 'REAL-KH', name: 'Khách thật' });
  await conn.db.collection('accounts').insertOne({ email: 'root@real.local', role: 'root' });
  await engine.runCustomSeed(
    conn,
    {
      modules: ['catalog', 'customers_crm'],
      industry: 'multi_category_showcase',
      scale: 'minimal',
      mode: 'upsert_missing',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: true,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  const initialProductIds = new Set(getCol('products').map((p) => p._id));
  const initialTaggedCustomers = getCol('customers').filter((c) => c._seedTag === seedCatalog.SEED_TAG).length;
  assert.ok(initialProductIds.size > 0);
  assert.ok(initialTaggedCustomers > 0);

  // Dry-run reseed ONLY customers_crm: zero deletions or writes
  const preview = await engine.reseedSeededData(
    conn,
    {
      modules: ['customers_crm'],
      industry: 'multi_category_showcase',
      scale: 'standard',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester',
    true
  );
  assert.equal(preview.dryRun, true);
  assert.equal(preview.purgeReport.totalDeleted, getCol('customers').filter((c) => c._seedTag === seedCatalog.SEED_TAG).length + getCol('customer_segments').filter((s) => s._seedTag === seedCatalog.SEED_TAG).length + getCol('inquiries').filter((i) => i._seedTag === seedCatalog.SEED_TAG).length);
  assert.equal(preview.totalUntaggedSkipped, 1);
  assert.deepEqual(preview.untaggedByCollection, [{ collection: 'customers', count: 1 }]);
  assert.equal(getCol('customers').filter((c) => c._seedTag === seedCatalog.SEED_TAG).length, initialTaggedCustomers);

  // Real reseed ONLY customers_crm to standard scale: rebuilds customers, leaves products & real data untouched
  const res = await engine.reseedSeededData(
    conn,
    {
      modules: ['customers_crm'],
      industry: 'multi_category_showcase',
      scale: 'standard',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester',
    false
  );
  assert.equal(res.dryRun, false);
  assert.ok(res.purgeReport.totalDeleted > 0);
  assert.equal(res.totalUntaggedSkipped, 1);
  assert.deepEqual(res.untaggedByCollection, [{ collection: 'customers', count: 1 }]);
  assert.equal(getCol('customers').filter((c) => c.code === 'REAL-KH').length, 1);
  assert.equal(getCol('customers').filter((c) => c._seedTag === seedCatalog.SEED_TAG).length, 6);
  assert.equal(getCol('accounts').length, 1);
  // Products module was NOT purged or recreated
  assert.equal(getCol('products').length, initialProductIds.size);
  assert.ok(getCol('products').every((p) => initialProductIds.has(p._id)));
});

test('41. wipeAllBusinessData wipes both tagged & untagged non-core data while protecting core collections', async () => {
  const harness = createTsHarness({
    'server-only': {},
    crypto: await import('node:crypto'),
  });
  const { engine, seedCatalog } = harness.withStubs((load) => ({
    engine: load('server/seed/engine.ts'),
    seedCatalog: load('lib/seedCatalog.ts'),
  }));

  const matchesFilter = (doc, filter = {}) =>
    Object.entries(filter).every(([k, v]) => doc?.[k] === v);

  const store = new Map();
  let seq = 1;
  const getCol = (n) => {
    if (!store.has(n)) store.set(n, []);
    return store.get(n);
  };
  const conn = {
    db: {
      collection(name) {
        const docs = getCol(name);
        return {
          async countDocuments(f = {}) {
            return docs.filter((d) => matchesFilter(d, f)).length;
          },
          async insertOne(doc) {
            const insertedId = doc._id ?? `id_${seq++}`;
            docs.push({ ...doc, _id: insertedId });
            return { acknowledged: true, insertedId };
          },
          async deleteMany(f = {}) {
            const before = docs.length;
            const kept = docs.filter((d) => !matchesFilter(d, f));
            store.set(name, kept);
            return { acknowledged: true, deletedCount: before - kept.length };
          },
        };
      },
    },
  };

  // Populate tagged + untagged docs in business collections AND every protected core collection
  await conn.db.collection('attributes').insertOne({ name: 'Seed Attr', _seedTag: seedCatalog.SEED_TAG });
  await conn.db.collection('attributes').insertOne({ name: 'Manual Legacy Attr' });
  await conn.db.collection('products').insertOne({ sku: 'SEED-1', _seedTag: seedCatalog.SEED_TAG });
  await conn.db.collection('products').insertOne({ sku: 'REAL-1' });
  await conn.db.collection('customers').insertOne({ code: 'REAL-KH' });
  for (const coreCol of seedCatalog.PROTECTED_CORE_COLLECTIONS) {
    await conn.db.collection(coreCol).insertOne({ marker: `keep-${coreCol}`, _seedTag: seedCatalog.SEED_TAG });
  }

  // 1. Dry-run scoped to catalog_taxonomy counts both tagged & untagged without deleting
  const previewScoped = await engine.wipeAllBusinessData(
    conn,
    { dryRun: true, modules: ['catalog_taxonomy'] },
    'Root Tester'
  );
  assert.equal(previewScoped.dryRun, true);
  assert.equal(previewScoped.mode, 'all');
  assert.equal(previewScoped.totalDeleted, 2);
  assert.equal(previewScoped.totalTaggedDeleted, 1);
  assert.equal(previewScoped.totalUntaggedDeleted, 1);
  assert.equal(getCol('attributes').length, 2);

  // 2. Real wipe scoped to catalog_taxonomy leaves products, customers, and all core tables untouched
  const wipedScoped = await engine.wipeAllBusinessData(
    conn,
    { dryRun: false, modules: ['catalog_taxonomy'] },
    'Root Tester'
  );
  assert.equal(wipedScoped.totalDeleted, 2);
  assert.equal(getCol('attributes').length, 0);
  assert.equal(getCol('products').length, 2);
  assert.equal(getCol('customers').length, 1);

  // 3. Full wipe removes ALL remaining non-core business docs (tagged + untagged) but preserves EVERY protected core collection
  const wipedAll = await engine.wipeAllBusinessData(conn, { dryRun: false }, 'Root Tester');
  assert.equal(wipedAll.mode, 'all');
  assert.equal(wipedAll.totalDeleted, 3);
  assert.equal(getCol('products').length, 0);
  assert.equal(getCol('customers').length, 0);
  for (const coreCol of seedCatalog.PROTECTED_CORE_COLLECTIONS) {
    assert.ok(
      getCol(coreCol).some((d) => d.marker === `keep-${coreCol}`),
      `Expected protected core collection ${coreCol} to remain untouched`
    );
  }
});

test('42. core_system replaces legacy Sen Tuan company (incl. legacy fields) and updates on reseed/refresh_seeded', async () => {
  const harness = createTsHarness({
    'server-only': {},
    crypto: await import('node:crypto'),
  });
  const { engine, seedCatalog } = harness.withStubs((load) => ({
    engine: load('server/seed/engine.ts'),
    seedCatalog: load('lib/seedCatalog.ts'),
  }));

  const matchesFilter = (doc, filter = {}) =>
    Object.entries(filter).every(([k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && '$ne' in v) {
        return doc?.[k] !== v.$ne;
      }
      if (k === '$or' && Array.isArray(v)) {
        return v.some((sub) => matchesFilter(doc, sub));
      }
      return doc?.[k] === v;
    });

  const store = new Map();
  let seq = 1;
  const getCol = (n) => {
    if (!store.has(n)) store.set(n, []);
    return store.get(n);
  };
  const applyUpdate = (doc, update = {}) => {
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
  };
  const conn = {
    db: {
      collection(name) {
        const docs = getCol(name);
        return {
          async countDocuments(f = {}) {
            return docs.filter((d) => matchesFilter(d, f)).length;
          },
          async findOne(f = {}) {
            return docs.find((d) => matchesFilter(d, f)) ?? null;
          },
          find(f = {}) {
            const matched = docs.filter((d) => matchesFilter(d, f));
            return {
              project() {
                return this;
              },
              async toArray() {
                return matched;
              },
            };
          },
          async insertOne(doc) {
            const insertedId = doc._id ?? `id_${seq++}`;
            docs.push({ ...doc, _id: insertedId });
            return { acknowledged: true, insertedId };
          },
          async insertMany(list) {
            for (const doc of list) {
              docs.push({ ...doc, _id: doc._id ?? `id_${seq++}` });
            }
            return { acknowledged: true, insertedCount: list.length };
          },
          async updateOne(f, update) {
            const found = docs.find((d) => matchesFilter(d, f));
            if (!found) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
            applyUpdate(found, update);
            return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
          },
          async bulkWrite(ops) {
            for (const op of ops) {
              if (op.insertOne) {
                docs.push({ ...op.insertOne.document, _id: op.insertOne.document._id ?? `id_${seq++}` });
              } else if (op.updateOne) {
                const found = docs.find((d) => matchesFilter(d, op.updateOne.filter));
                if (found) applyUpdate(found, op.updateOne.update);
              }
            }
            return { acknowledged: true };
          },
          async deleteMany(f = {}) {
            const before = docs.length;
            const kept = docs.filter((d) => !matchesFilter(d, f));
            store.set(name, kept);
            return { acknowledged: true, deletedCount: before - kept.length };
          },
        };
      },
    },
  };

  // 1) Legacy Sen Tuan doc using nuxt4-cms fields (`name`, `shortName`, `desc`, `bankInfo`, `logo`)
  await conn.db.collection('companies').insertOne({
    key: 'primary',
    name: { vi: 'Nội thất Sen Tuấn', en: 'Sen Tuan Furniture' },
    shortName: { vi: 'Sen Tuấn' },
    desc: { vi: 'Chuyên nội thất cao cấp' },
    logo: '/legacy/sentuan-logo.png',
    bankInfo: { bankName: 'VCB', accountHolder: 'Cong ty Sen Tuan' },
    seoDefaults: { metaTitle: 'Sen Tuan Official' },
  });

  const legacyRun = await engine.runCustomSeed(
    conn,
    {
      modules: ['core_system'],
      industry: 'multi_category_showcase',
      scale: 'minimal',
      mode: 'upsert_missing',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  const compDelta1 = legacyRun.results[0].collections.find((c) => c.collection === 'companies');
  assert.equal(compDelta1.updated, 1);
  const replaced = getCol('companies')[0];
  assert.equal(replaced.brandName, 'TM Admin');
  assert.equal(replaced.email, 'contact@tm-admin.local');
  assert.equal(replaced._seedTag, seedCatalog.SEED_TAG);
  assert.equal('name' in replaced, false);
  assert.equal('shortName' in replaced, false);
  assert.equal(replaced.logo, '/tenants/default/logo.svg');
  assert.equal(replaced.bankInfo?.accountHolder, 'Công ty TNHH Giải pháp TM Admin');
  assert.equal(replaced.seoDefaults?.metaTitle.includes('TM Admin'), true);

  // 2) Non-legacy untagged custom company is skipped on plain upsert_missing
  store.set('companies', [
    {
      _id: 'custom_1',
      key: 'primary',
      brandName: 'Custom Real Brand',
      email: 'ops@customreal.vn',
    },
  ]);
  const skipRun = await engine.runCustomSeed(
    conn,
    {
      modules: ['core_system'],
      industry: 'multi_category_showcase',
      scale: 'minimal',
      mode: 'upsert_missing',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  assert.equal(skipRun.results[0].collections.find((c) => c.collection === 'companies').skipped, 1);
  assert.equal(getCol('companies')[0].brandName, 'Custom Real Brand');

  // 3) Reseed targeting core_system updates company in BOTH dry-run preview and real execution
  const reseedPreview = await engine.reseedSeededData(
    conn,
    {
      modules: ['core_system'],
      industry: 'office_tech',
      scale: 'minimal',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester',
    true
  );
  assert.equal(
    reseedPreview.runReport.results[0].collections.find((c) => c.collection === 'companies').updated,
    1
  );
  assert.equal(getCol('companies')[0].brandName, 'Custom Real Brand');

  const reseedReal = await engine.reseedSeededData(
    conn,
    {
      modules: ['core_system'],
      industry: 'office_tech',
      scale: 'minimal',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester',
    false
  );
  assert.equal(
    reseedReal.runReport.results[0].collections.find((c) => c.collection === 'companies').updated,
    1
  );
  assert.equal(getCol('companies')[0].brandName, 'TM Admin');
  assert.equal(getCol('companies')[0].email, 'contact@tm-admin.local');

  // 4) Explicit refresh_seeded updates company with requested brandName
  const syncRun = await engine.runCustomSeed(
    conn,
    {
      modules: ['core_system'],
      industry: 'multi_category_showcase',
      scale: 'minimal',
      mode: 'refresh_seeded',
      brandName: 'TM Admin Demo',
      dateRangeDays: 7,
      seedNumber: 2026,
      autoResolveDependencies: false,
      includeDemoAccounts: false,
    },
    'Root Tester'
  );
  assert.equal(syncRun.results[0].collections.find((c) => c.collection === 'companies').updated, 1);
  assert.equal(getCol('companies')[0].brandName, 'TM Admin Demo');
});

test('Seed Studio: enriched demo data, exact image-to-entity accuracy, and Asia-CDN integrity', async () => {
  const harness = createTsHarness({ 'server-only': {} });
  const { showcaseData, industryData, extendedSeeders } = harness.withStubs((load) => ({
    showcaseData: load('server/seed/showcaseData.ts'),
    industryData: load('server/seed/industryData.ts'),
    extendedSeeders: load('server/seed/extendedSeeders.ts'),
  }));

  const allowedFolders = new Set(['products', 'posts', 'branding', 'banners', 'documents', 'general']);
  const images = showcaseData.CURATED_DEMO_IMAGES;
  assert.ok(images.length >= 60, 'should provide a broad visually verified image set');

  const uniqueKeys = new Set();
  const uniqueUrls = new Set();
  const urlByKey = new Map();
  for (const img of images) {
    assert.ok(!uniqueKeys.has(img.key), `duplicate image key: ${img.key}`);
    assert.ok(!uniqueUrls.has(img.url), `duplicate image url: ${img.url}`);
    uniqueKeys.add(img.key);
    uniqueUrls.add(img.url);
    urlByKey.set(img.key, img.url);
    assert.ok(allowedFolders.has(img.folder), `invalid MediaFolder enum value: ${img.folder}`);
    assert.ok(img.url.startsWith('https://images.unsplash.com/photo-'), `unexpected CDN host: ${img.url}`);
    assert.ok(img.url.includes('auto=format'), `missing auto=format optimization: ${img.url}`);
    assert.ok(img.url.includes('q=75'), `missing q=75 optimization: ${img.url}`);
  }

  // EVERY category, product, and post across ALL 5 packs must declare valid explicit imageKey/galleryKeys
  for (const [packId, pack] of Object.entries(industryData.INDUSTRY_PACKS)) {
    for (const c of pack.categories) {
      assert.ok(c.imageKey && urlByKey.has(c.imageKey), `${packId} category ${c.slugVi} missing valid imageKey: ${c.imageKey}`);
    }
    for (const p of pack.products) {
      assert.ok(p.imageKey && urlByKey.has(p.imageKey), `${packId} product ${p.skuPrefix} missing valid imageKey: ${p.imageKey}`);
      for (const gk of p.galleryKeys ?? []) {
        assert.ok(urlByKey.has(gk), `${packId} product ${p.skuPrefix} has unknown galleryKey: ${gk}`);
      }
    }
    for (const post of pack.posts) {
      assert.ok(post.imageKey && urlByKey.has(post.imageKey), `${packId} post ${post.slugVi} missing valid imageKey: ${post.imageKey}`);
      for (const gk of post.galleryKeys ?? []) {
        assert.ok(urlByKey.has(gk), `${packId} post ${post.slugVi} has unknown galleryKey: ${gk}`);
      }
    }
  }

  // Regression: Solid Oak Studio Desk 140cm (HOME-DK) MUST only contain desk URLs, never skincare/serum
  const deskTpl = showcaseData.SHOWCASE_MULTI_CATEGORY_PACK.products.find((p) => p.skuPrefix === 'HOME-DK');
  assert.ok(deskTpl, 'HOME-DK product template must exist');
  const deskProd = extendedSeeders.buildRichProductMeta({
    sku: 'HOME-DK-011',
    nameVi: deskTpl.vi,
    nameEn: deskTpl.en,
    basePrice: deskTpl.price,
    baseCompareAt: deskTpl.compareAtPrice,
    baseCost: deskTpl.costPrice,
    seedNumber: 2026,
    index: 10,
    tags: deskTpl.tags,
    categorySlugVi: 'ban-lam-viec',
    imageKey: deskTpl.imageKey,
    galleryKeys: deskTpl.galleryKeys,
    stock: 15,
    shouldBeVariable: false,
  });
  assert.deepEqual(deskProd.gallery, [urlByKey.get('desk'), urlByKey.get('desk-2'), urlByKey.get('desk-standing')]);
  assert.ok(!deskProd.gallery.includes(urlByKey.get('skincare')), 'desk gallery must never include skincare image');
  assert.ok(!deskProd.gallery.includes(urlByKey.get('serum')), 'desk gallery must never include serum image');

  // Strict zero random padding: a product with 1 exact imageKey returns strictly 1 image
  const teeProd = extendedSeeders.buildRichProductMeta({
    sku: 'APRL-TS-005',
    nameVi: 'Áo thun Cotton hữu cơ tối giản',
    nameEn: 'Organic Cotton Minimal Tee',
    basePrice: 320000,
    baseCompareAt: 390000,
    baseCost: 175000,
    seedNumber: 2026,
    index: 4,
    tags: ['cotton', 'variant'],
    categorySlugVi: 'ao-nam',
    imageKey: 'tshirt',
    stock: 30,
    shouldBeVariable: true,
  });
  assert.deepEqual(teeProd.gallery, [urlByKey.get('tshirt')], 'single-image product must not be padded with unrelated photos');
  assert.ok(teeProd.variants.every((v) => v.thumbnail === urlByKey.get('tshirt')), 'variants must only use product gallery images');

  // Distinct multi-image gallery + shipping + SEO metadata for flagship smartphone
  const richProd = extendedSeeders.buildRichProductMeta({
    sku: 'TECH-SP-001',
    nameVi: 'Điện thoại thông minh Nova X1 Pro',
    nameEn: 'Nova X1 Pro Smartphone',
    basePrice: 18990000,
    baseCompareAt: 20990000,
    baseCost: 14500000,
    seedNumber: 2026,
    index: 0,
    tags: ['imei', 'flagship', 'smartphone'],
    categorySlugVi: 'smartphone-cao-cap',
    imageKey: 'smartphone',
    galleryKeys: ['smartphone-2', 'smartphone-3'],
    stock: 25,
    shouldBeVariable: true,
  });
  assert.equal(richProd.gallery.length, 3, 'smartphone should have 3 exact verified photos');
  assert.equal(new Set(richProd.gallery).size, richProd.gallery.length, 'gallery URLs must be distinct');
  assert.ok(richProd.shipping && richProd.shipping.weight > 0, 'product should include shipping weight');
  assert.ok(richProd.seo && richProd.seo.metaTitle.vi.includes('Nova X1 Pro'), 'product should include SEO metaTitle');
  assert.ok(richProd.variants.length >= 2, 'variable product should include variants');

  // Token boundary safety: "tai-nghe" must not falsely match tag "ai"
  // Use fallbackIndex=1 so pool[0] (`post-ai`) would ONLY appear if it score-matched.
  const headphonePosts = extendedSeeders.pickDemoImagesForKeyword('tai-nghe khong day', 3, 1, 'posts');
  assert.ok(!headphonePosts.includes(urlByKey.get('post-ai')), 'substring "ai" inside "tai-nghe" must not match AI post image');
  assert.deepEqual(headphonePosts, [urlByKey.get('post-workspace')], 'no-match keyword returns single fallback without padding');

  // Avatars resolve strictly to portrait images in general folder
  const avatarUrl = extendedSeeders.pickDemoAvatar(0);
  assert.ok(avatarUrl.includes('w=256'), 'avatar should use lightweight 256px width');
});

test('Partial receiving, variant-aware multi-stop dispatch allocation, shortfall release & 3PL parcel items', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const { withStubs } = createTsHarness();
  const { alloc, schemas } = withStubs((load) => ({
    alloc: load('server/shipping/dispatchAllocation.ts'),
    schemas: load('server/validation/schemas.ts'),
  }));

  // 1. Two variants of the SAME productId must track allocation independently
  const variantOrderLines = [
    { productId: 'p-tee', sku: 'TEE-01', variantSku: 'TEE-01-RED-M', productName: 'Áo thun', quantity: 5 },
    { productId: 'p-tee', sku: 'TEE-01', variantSku: 'TEE-01-BLK-L', productName: 'Áo thun', quantity: 5 },
  ];
  const variantDispatches = [
    {
      _id: 'd-v1',
      status: 'scheduled',
      items: [
        {
          productId: 'p-tee',
          sku: 'TEE-01',
          variantSku: 'TEE-01-RED-M',
          productName: 'Áo thun',
          quantity: 3,
        },
      ],
    },
  ];
  const varSummary = alloc.computeOrderAllocationSummary(variantOrderLines, variantDispatches);
  assert.equal(varSummary.length, 2, 'variants must not merge into one allocation row');
  const red = varSummary.find((x) => x.variantSku === 'TEE-01-RED-M');
  const blk = varSummary.find((x) => x.variantSku === 'TEE-01-BLK-L');
  assert.equal(red.allocatedQty, 3);
  assert.equal(red.remainingQty, 2);
  assert.equal(blk.allocatedQty, 0);
  assert.equal(blk.remainingQty, 5);

  // Over-allocating RED-M by 3 (only 2 left) must fail even though BLK-L has 5 left
  const redOver = alloc.validateDispatchItemAllocation(
    variantOrderLines,
    [{ productId: 'p-tee', sku: 'TEE-01', variantSku: 'TEE-01-RED-M', productName: 'Áo thun', quantity: 3 }],
    variantDispatches
  );
  assert.equal(redOver.ok, false);
  assert.equal(redOver.overAllocated[0].remaining, 2);

  // 2. Partial handover (7/10 delivered on completed stop) releases 3 units back to remainingQty
  const partialOrderLines = [
    { productId: 'p-chair', sku: 'CHAIR-01', productName: 'Ghế văn phòng', quantity: 10 },
  ];
  const partialDispatches = [
    {
      _id: 'd-p1',
      status: 'delivered',
      items: [
        {
          productId: 'p-chair',
          sku: 'CHAIR-01',
          productName: 'Ghế văn phòng',
          quantity: 10,
          deliveredQuantity: 7,
        },
      ],
    },
  ];
  const partialSummary = alloc.computeOrderAllocationSummary(partialOrderLines, partialDispatches);
  assert.equal(partialSummary[0].deliveredQty, 7);
  assert.equal(partialSummary[0].allocatedQty, 7, 'shortfall of 3 must be released from allocatedQty');
  assert.equal(partialSummary[0].remainingQty, 3, 'shortfall of 3 must return to remainingQty');
  assert.equal(partialSummary[0].undeliveredQty, 3);

  // Legacy completed stop with deliveredQuantity = 0 still counts full qty delivered
  const legacySummary = alloc.computeOrderAllocationSummary(partialOrderLines, [
    {
      _id: 'd-legacy',
      status: 'accepted',
      items: [{ productId: 'p-chair', sku: 'CHAIR-01', productName: 'Ghế văn phòng', quantity: 10, deliveredQuantity: 0 }],
    },
  ]);
  assert.equal(legacySummary[0].deliveredQty, 10);
  assert.equal(legacySummary[0].remainingQty, 0);
  assert.equal(legacySummary[0].undeliveredQty, 0);

  // 3. Zod schemas accept variantSku on dispatch lines and optional items[] on shipments
  assert.equal(
    schemas.createDeliveryDispatchSchema.safeParse({
      destinationName: 'Kho A',
      items: [{ productId: 'p-tee', sku: 'TEE-01', variantSku: 'TEE-01-RED-M', productName: 'Áo thun', quantity: 2 }],
    }).success,
    true
  );
  assert.equal(
    schemas.createShipmentSchema.safeParse({
      orderCode: 'DH-2612-001',
      carrierCode: 'ghn',
      carrierName: 'GHN',
      customerName: 'Nguyễn A',
      items: [{ productId: 'p-tee', sku: 'TEE-01', variantSku: 'TEE-01-RED-M', productName: 'Áo thun', quantity: 2 }],
    }).success,
    true
  );
  assert.equal(
    schemas.updateShipmentSchema.safeParse({
      items: [{ productId: 'p-tee', sku: 'TEE-01', productName: 'Áo thun', quantity: 1 }],
    }).success,
    true
  );

  // 4. Soft-deleted dispatches must be excluded from allocation & fulfillment queries
  for (const relPath of [
    'app/api/shipping/dispatches/route.ts',
    'app/api/shipping/dispatches/[id]/route.ts',
    'app/api/orders/[id]/fulfillment/route.ts',
  ]) {
    const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
    assert.ok(src.includes('isDeleted: { $ne: true }'), `${relPath} must exclude soft-deleted dispatches`);
  }

  // 5. purchasingService.updatePurchaseOrder('received') must respect prior rejectedQuantity
  const poSvcSrc = readFileSync(resolve(process.cwd(), 'server/services/purchasingService.ts'), 'utf8');
  assert.ok(
    poSvcSrc.includes('(line.quantity ?? 0) - (line.receivedQuantity ?? 0) - (line.rejectedQuantity ?? 0)'),
    'PO closeout must subtract rejectedQuantity when computing remaining stock to import'
  );
  assert.ok(
    poSvcSrc.includes('Math.max(0, (line.quantity ?? 0) - (line.rejectedQuantity ?? 0))'),
    'PO closeout must preserve rejectedQuantity on final receivedQuantity'
  );
});

test('45. Shipping carrier presets (internal + spx) & Vietnamese accent-insensitive search', () => {
  const { withStubs } = createTsHarness();
  withStubs((compile) => {
    const carrierMod = compile('lib/shippingCarriers.ts');
    const codes = carrierMod.SHIPPING_CARRIER_PRESETS.map((p) => p.code);
    for (const expected of ['internal', 'ghn', 'ghtk', 'viettelpost', 'spx']) {
      assert.ok(codes.includes(expected), `Missing carrier preset: ${expected}`);
    }
    const internal = carrierMod.SHIPPING_CARRIER_PRESETS.find((p) => p.code === 'internal');
    assert.equal(internal.isInternal, true, 'internal carrier must be marked isInternal: true');
    assert.equal(internal.rateCard.baseFee, 0);
    const spx = carrierMod.SHIPPING_CARRIER_PRESETS.find((p) => p.code === 'spx');
    assert.ok(spx && spx.title.toLowerCase().includes('spx'), 'SPX preset must exist with valid title');

    const searchMod = compile('lib/search.ts');
    assert.equal(searchMod.foldVietnamese('Đường Nguyễn Huệ, TP.HCM'), 'duong nguyen hue, tp.hcm');
    assert.equal(searchMod.matchesSearch('ban go 140', 'Bàn làm việc gỗ sồi tự nhiên 140cm'), true);
    assert.equal(searchMod.matchesSearch('Bàn gỗ', 'Ban lam viec go soi'), true);
    assert.equal(searchMod.matchesSearch('dien thoai', 'Điện thoại thông minh'), true);
    assert.equal(searchMod.matchesSearch('duong nguyen', 'Đường Nguyễn Trãi'), true);
    assert.equal(searchMod.matchesSearch('khong ton tai', 'Bàn làm việc gỗ sồi'), false);
    assert.equal(searchMod.matchesSearch('   ', 'Bất kỳ chuỗi nào'), true);

    const specialRx = searchMod.buildDiacriticRegex('SKU-[100]+(test)?');
    assert.ok(specialRx instanceof RegExp, 'buildDiacriticRegex must safely escape regex metacharacters');
    assert.equal(specialRx.test('SKU-[100]+(test)?'), true);
    assert.equal(specialRx.test('SKU-100-test'), false);

    const vnRx = searchMod.buildDiacriticRegex('ban go');
    assert.equal(vnRx.test('Bàn gỗ sồi'), true);
    assert.equal(vnRx.test('BAN GO'), true);

    const listQuery = compile('server/api/listQuery.ts');
    const existingOrFilter = { $or: [{ orderType: 'retail' }, { orderType: { $exists: false } }] };
    listQuery.applySearchFilter(existingOrFilter, 'ban go', ['customerName', 'orderCode']);
    assert.ok(Array.isArray(existingOrFilter.$and), 'applySearchFilter must preserve existing $or via $and');
    assert.equal(existingOrFilter.$or, undefined, 'top-level $or should be moved into $and');
    assert.equal(
      existingOrFilter.$and.length,
      2,
      'expected 1 existing $or clause + 1 grouped search $and clause'
    );
    assert.ok(Array.isArray(existingOrFilter.$and[0].$or), 'first entry must preserve existing $or');
    const searchAnd = existingOrFilter.$and[1].$and;
    assert.ok(Array.isArray(searchAnd) && searchAnd.length === 2, 'expected 2 search token clauses');
    assert.ok(
      searchAnd[0].$or.some((cond) => cond.customerName instanceof RegExp && cond.customerName.test('Bàn')),
      'token regex must match accented Vietnamese strings'
    );
  });
});

test('46. Per-batch delivery modes, custom shipping fees/notes & 300ms debounce standard', () => {
  const { withStubs } = createTsHarness();
  withStubs((compile) => {
    const schemas = compile('server/validation/schemas.ts');
    const baseStop = {
      orderId: 'ord-1',
      orderCode: 'DH-001',
      destinationName: 'Khach A',
      items: [{ productName: 'Bàn gỗ sồi 140cm', quantity: 2 }],
    };

    // Internal fleet with 0đ fee
    const internalParsed = schemas.createDeliveryDispatchSchema.parse({
      ...baseStop,
      deliveryAddress: 'Quan 1, TP.HCM',
      deliveryMode: 'internal',
      carrierCode: 'internal',
      shippingFee: 0,
      feePayer: 'shop',
      feeNote: 'Xe tải nhà đi miễn phí',
    });
    assert.equal(internalParsed.deliveryMode, 'internal');
    assert.equal(internalParsed.shippingFee, 0);
    assert.equal(internalParsed.feePayer, 'shop');

    // Hired external vehicle with custom fee & note
    const hiredParsed = schemas.createDeliveryDispatchSchema.parse({
      ...baseStop,
      deliveryAddress: 'Binh Duong',
      deliveryMode: 'hired_vehicle',
      shippingFee: 450000,
      feePayer: 'customer',
      feeNote: 'Thuê xe 1.5T ngoài',
    });
    assert.equal(hiredParsed.deliveryMode, 'hired_vehicle');
    assert.equal(hiredParsed.shippingFee, 450000);
    assert.equal(hiredParsed.feePayer, 'customer');

    // 3PL carrier batch with tracking number
    const carrierParsed = schemas.createDeliveryDispatchSchema.parse({
      ...baseStop,
      deliveryAddress: 'Ha Noi',
      deliveryMode: 'carrier',
      carrierCode: 'spx',
      carrierName: 'SPX Express',
      trackingNumber: 'SPXVN012345',
      shippingFee: 32000,
      feePayer: 'shop',
    });
    assert.equal(carrierParsed.deliveryMode, 'carrier');
    assert.equal(carrierParsed.carrierCode, 'spx');
    assert.equal(carrierParsed.trackingNumber, 'SPXVN012345');

    // Reject negative shippingFee on both create and update
    assert.throws(() =>
      schemas.createDeliveryDispatchSchema.parse({
        ...baseStop,
        deliveryAddress: 'HCM',
        shippingFee: -1,
      })
    );
    assert.throws(() =>
      schemas.updateDeliveryDispatchSchema.parse({ shippingFee: -5000 })
    );

    const patchParsed = schemas.updateDeliveryDispatchSchema.parse({
      deliveryMode: 'hired_vehicle',
      shippingFee: 250000,
      feePayer: 'customer',
      feeNote: 'Thuê xe ba gác',
    });
    assert.equal(patchParsed.shippingFee, 250000);

    // 300ms standardized debounce
    const debounceMod = compile('lib/useDebouncedValue.ts');
    assert.equal(debounceMod.DEFAULT_SEARCH_DEBOUNCE_MS, 300);

    // Fulfillment API includes totalShippingCost across dispatches + shipments
    const fulfillmentSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'app/api/orders/[id]/fulfillment/route.ts'),
      'utf8'
    );
    assert.ok(
      fulfillmentSrc.includes('totalShippingCost'),
      'fulfillment route must compute and return totalShippingCost'
    );
  });
});

test('47. Decoupled Enter-to-search & 300ms API autocomplete contract', () => {
  // 1. useSearchAutocomplete hook exists, uses 300ms debounce, AbortController, and bounded cache
  const acSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'components/admin/useSearchAutocomplete.ts'),
    'utf8'
  );
  assert.ok(acSrc.includes('DEFAULT_SEARCH_DEBOUNCE_MS'), 'must use shared 300ms debounce constant');
  assert.ok(acSrc.includes('new AbortController()'), 'must abort stale autocomplete requests');
  assert.ok(acSrc.includes('trimmedQuery === trimmedSubmitted'), 'must skip duplicate fetch after submit');
  assert.ok(acSrc.includes('export function useDeferredSearch'), 'must export useDeferredSearch helper');

  // 2. useServerPaginatedResource supports debounceMs = 0 for immediate fetch on Enter / pick
  const pagSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'components/admin/useServerPaginatedResource.ts'),
    'utf8'
  );
  assert.ok(
    pagSrc.includes('debounceMs === 0 ? query : rawDebouncedQuery'),
    'must bypass debounce timer when debounceMs === 0'
  );

  // 3. Page.tsx handles Enter submit, custom clear button, and empty/loading states
  const pageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'components/tm-ui/Page.tsx'),
    'utf8'
  );
  assert.ok(pageSrc.includes('onSearchSubmit'), 'Page must expose onSearchSubmit');
  assert.ok(pageSrc.includes('searchActiveQuery'), 'Page must expose searchActiveQuery');
  assert.ok(pageSrc.includes('role="searchbox"'), 'Page search input must use role="searchbox"');
  assert.ok(pageSrc.includes('searchPressEnterAction'), 'Page dropdown must show Enter action row');

  // 4. All 12 API-backed views decouple list fetch (`submittedSearch` + `debounceMs: 0`) from autocomplete
  const views = [
    'OrdersView.tsx',
    'ProductsView.tsx',
    'CustomersView.tsx',
    'PurchasingView.tsx',
    'QuotationsView.tsx',
    'PostsView.tsx',
    'InventoryView.tsx',
    'StaffView.tsx',
    'FinanceView.tsx',
    'AuditLogView.tsx',
    'NotificationsView.tsx',
    'MediaView.tsx',
  ];
  for (const name of views) {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views', name),
      'utf8'
    );
    assert.ok(src.includes('useDeferredSearch'), `${name} must use useDeferredSearch`);
    assert.ok(src.includes('useSearchAutocomplete'), `${name} must use useSearchAutocomplete`);
    assert.ok(src.includes('debounceMs: 0'), `${name} must pass debounceMs: 0 for Enter-committed search`);
    assert.ok(src.includes('onSearchSubmit='), `${name} must wire onSearchSubmit`);
  }
});

test('48. Dynamic legal pages (/privacy, /terms), slug aliases & Company settings token substitution', () => {
  const { withStubs } = createTsHarness();
  withStubs((compile) => {
    const legal = compile('lib/legalPlaceholders.ts');

    // Slug alias expansion covers both EN/VI and short paths
    const privAliases = legal.expandLegalSlugAliases('privacy');
    assert.ok(privAliases.includes('privacy-policy'));
    assert.ok(privAliases.includes('chinh-sach-bao-mat'));
    const termsAliases = legal.expandLegalSlugAliases('dieu-khoan-su-dung');
    assert.ok(termsAliases.includes('terms'));
    assert.ok(termsAliases.includes('terms-of-service'));
    assert.deepEqual(legal.expandLegalSlugAliases('about-us'), ['about-us']);

    // Build tokens prefers active default address, hotline over phone, and localized legal name
    const tokens = legal.buildCompanyLegalTokens(
      {
        brandName: 'Acme Corp',
        companyName: { vi: 'Công ty TNHH Acme', en: 'Acme Co., Ltd.' },
        taxCode: '0312345678',
        email: 'legal@acme.vn',
        phone: '0281111222',
        hotline: '19001234',
        address: 'Legacy Addr',
        website: 'https://acme.vn',
        addresses: [
          {
            isDefault: false,
            isActive: true,
            fullAddress: { vi: 'Chi nhánh HN', en: 'Hanoi Branch' },
          },
          {
            isDefault: true,
            isActive: true,
            fullAddress: { vi: '123 Nguyễn Huệ, Q1, TP.HCM', en: '123 Nguyen Hue, D1, HCMC' },
          },
        ],
      },
      'vi',
      'en',
      { brandName: 'Fallback Brand', email: 'fallback@example.com' }
    );
    assert.equal(tokens.brandName, 'Acme Corp');
    assert.equal(tokens.companyName, 'Công ty TNHH Acme');
    assert.equal(tokens.taxCode, '0312345678');
    assert.equal(tokens.email, 'legal@acme.vn');
    assert.equal(tokens.phone, '19001234');
    assert.equal(tokens.address, '123 Nguyễn Huệ, Q1, TP.HCM');
    assert.equal(tokens.website, 'https://acme.vn');

    // Token replacement escapes HTML when escapeHtml: true
    const xssTokens = { ...tokens, companyName: '<script>alert(1)</script>' };
    const safeHtml = legal.resolveLegalTokens('<p>{{COMPANY_NAME}} - {{CONTACT_EMAIL}}</p>', xssTokens, {
      escapeHtml: true,
    });
    assert.ok(safeHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!safeHtml.includes('<script>'));
    assert.ok(safeHtml.includes('legal@acme.vn'));

    // Plain-text mode leaves literal text intact
    assert.equal(
      legal.resolveLegalTokens('Policy — {{BRAND_NAME}}', tokens),
      'Policy — Acme Corp'
    );

    // Ensure /privacy and /terms use async DB-first loader
    const privPage = fs.readFileSync(path.resolve(process.cwd(), 'app/privacy/page.tsx'), 'utf8');
    const termsPage = fs.readFileSync(path.resolve(process.cwd(), 'app/terms/page.tsx'), 'utf8');
    assert.ok(privPage.includes('loadLegalDocumentAsync'));
    assert.ok(termsPage.includes('loadLegalDocumentAsync'));

    // Ensure public pages API substitutes Company tokens and expands legal slug aliases
    const pubPagesApi = fs.readFileSync(
      path.resolve(process.cwd(), 'app/api/v1/public/pages/route.ts'),
      'utf8'
    );
    assert.ok(pubPagesApi.includes('loadCompatCompany'));
    assert.ok(pubPagesApi.includes('expandLegalSlugAliases'));
    assert.ok(pubPagesApi.includes('resolveLegalTokens'));
  });
});

test('49. Post format-specific details, safe video/audio embed resolver & inline playback wiring', () => {
  const { withStubs } = createTsHarness();
  withStubs((compile) => {
    const embed = compile('lib/mediaEmbed.ts');

    // YouTube watch / short / youtu.be
    const ytWatch = embed.resolveMediaEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video');
    assert.equal(ytWatch.kind, 'iframe');
    assert.equal(ytWatch.provider, 'youtube');
    assert.equal(ytWatch.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

    const ytShort = embed.resolveMediaEmbed('https://youtu.be/dQw4w9WgXcQ', 'video');
    assert.equal(ytShort.provider, 'youtube');

    const ytShorts = embed.resolveMediaEmbed('https://www.youtube.com/shorts/abc123DEF45', 'video');
    assert.equal(ytShorts.provider, 'youtube');

    // Vimeo
    const vimeo = embed.resolveMediaEmbed('https://vimeo.com/76979871', 'video');
    assert.equal(vimeo.kind, 'iframe');
    assert.equal(vimeo.provider, 'vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/76979871');

    // Spotify & SoundCloud
    const spotify = embed.resolveMediaEmbed('https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ', 'audio');
    assert.equal(spotify.kind, 'iframe');
    assert.equal(spotify.provider, 'spotify');
    assert.equal(spotify.compact, true);
    assert.equal(spotify.embedUrl, 'https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ');

    const sc = embed.resolveMediaEmbed('https://soundcloud.com/author/my-podcast-ep1', 'audio');
    assert.equal(sc.kind, 'iframe');
    assert.equal(sc.provider, 'soundcloud');
    assert.equal(sc.compact, true);

    // Direct HTML5 video & audio (absolute & relative)
    const mp4 = embed.resolveMediaEmbed('/uploads/posts/demo.mp4', 'video');
    assert.equal(mp4.kind, 'video');
    assert.equal(mp4.provider, 'direct');

    const mp3 = embed.resolveMediaEmbed('https://cdn.example.com/audio/ep1.mp3', 'audio');
    assert.equal(mp3.kind, 'audio');
    assert.equal(mp3.provider, 'direct');

    // Security rejections
    assert.equal(embed.resolveMediaEmbed('javascript:alert(1)', 'iframe').kind, 'invalid');
    assert.equal(embed.resolveMediaEmbed('data:text/html,<script>alert(1)</script>', 'iframe').kind, 'invalid');
    assert.equal(embed.resolveMediaEmbed('//evil.com/video.mp4', 'video').kind, 'invalid');
    assert.equal(embed.resolveMediaEmbed('http://insecure.example.com/embed', 'iframe').kind, 'invalid');
    assert.equal(embed.sanitizeSafeHttpUrl('javascript:alert(1)'), null);
    assert.equal(embed.extractUrlHostname('https://www.example.com/post/1'), 'example.com');

    // Wiring checks
    const previewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/content/PostDetailPreview.tsx'),
      'utf8'
    );
    assert.ok(previewSrc.includes('PostMediaEmbedPlayer'));
    assert.ok(previewSrc.includes('Model3DPreview'));
    assert.ok(previewSrc.includes('lightboxItems={lightboxGalleryItems}'));

    const formSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/content/PostFormWorkspace.tsx'),
      'utf8'
    );
    assert.ok(formSrc.includes('PostMediaEmbedPlayer'));
    assert.ok(formSrc.includes('MediaPickerModal'));
    assert.ok(formSrc.includes('resourceTypeFilter='));

    const postsViewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/PostsView.tsx'),
      'utf8'
    );
    assert.ok(postsViewSrc.includes('PostDetailPreview'));
    assert.ok(postsViewSrc.includes('formatFilter'));
  });
});

test('50. Single-key NEXT_PUBLIC_SITE_URL, admin detail fallback routes, warning tooltip, borderless ghost Back & rich detail previews', () => {
  const { withStubs } = createTsHarness();
  withStubs((compile) => {
    const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    try {
      delete process.env.NEXT_PUBLIC_SITE_URL;
      const sf = compile('lib/storefrontUrl.ts');

      // Empty env -> falls back to internal admin detail URL
      assert.equal(sf.isSiteUrlConfigured(), false);
      assert.equal(sf.getConfiguredSiteOrigin(), null);
      assert.equal(sf.buildSiteUrl('posts/hello-world'), null);
      const adminFallback = sf.resolvePreviewTarget(
        'posts/hello-world',
        '/posts/65a1b2c3d4e5f6a7b8c9d0e1',
        'https://admin.example.vn/'
      );
      assert.equal(adminFallback.isConfigured, false);
      assert.equal(adminFallback.href, '/posts/65a1b2c3d4e5f6a7b8c9d0e1');
      assert.equal(
        adminFallback.displayUrl,
        'https://admin.example.vn/posts/65a1b2c3d4e5f6a7b8c9d0e1'
      );

      // Malformed / unsafe adminDetailPath -> null href
      const unsaved = sf.resolvePreviewTarget('dieu-khoan-su-dung', undefined, 'https://admin.example.vn');
      assert.equal(unsaved.isConfigured, false);
      assert.equal(unsaved.href, null);
      assert.equal(unsaved.displayUrl, '/dieu-khoan-su-dung');

      const badAdmin = sf.resolvePreviewTarget('dieu-khoan-su-dung', '//evil.com/x');
      assert.equal(badAdmin.href, null);

      // Malformed / unsafe NEXT_PUBLIC_SITE_URL treated as unconfigured
      process.env.NEXT_PUBLIC_SITE_URL = 'javascript:alert(1)';
      assert.equal(sf.isSiteUrlConfigured(), false);

      // Valid NEXT_PUBLIC_SITE_URL -> live storefront URL
      process.env.NEXT_PUBLIC_SITE_URL = 'https://env-store.vn/';
      assert.equal(sf.isSiteUrlConfigured(), true);
      assert.equal(sf.getConfiguredSiteOrigin(), 'https://env-store.vn');
      const liveTarget = sf.resolvePreviewTarget('products/ban-go', '/products/123');
      assert.equal(liveTarget.isConfigured, true);
      assert.equal(liveTarget.href, 'https://env-store.vn/products/ban-go');
      assert.equal(liveTarget.displayUrl, 'https://env-store.vn/products/ban-go');
    } finally {
      if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    }

    // SmartImage invalid preset guard & PostDetailPreview valid presets
    const imageUrlSrc = fs.readFileSync(path.resolve(process.cwd(), 'lib/imageUrl.ts'), 'utf8');
    assert.ok(imageUrlSrc.includes('IMAGE_PRESETS[preset] ?? IMAGE_PRESETS.preview'));

    const seoUrlSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/tm-ui/SeoPreviewUrl.tsx'),
      'utf8'
    );
    assert.ok(seoUrlSrc.includes('AlertTriangle'));
    assert.ok(seoUrlSrc.includes('target="_blank"'));
    assert.ok(seoUrlSrc.includes('seoSiteUrlMissingWarning'));

    // Standalone admin detail routes + GET API endpoints
    for (const rel of [
      'app/(admin)/pages/[id]/page.tsx',
      'app/(admin)/posts/[id]/page.tsx',
      'app/(admin)/products/[id]/page.tsx',
      'components/admin/detail/AdminEntityDetailPage.tsx',
    ]) {
      assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), `Missing ${rel}`);
    }
    assert.ok(
      fs.readFileSync(path.resolve(process.cwd(), 'app/api/pages/[id]/route.ts'), 'utf8').includes(
        'export async function GET('
      )
    );
    assert.ok(
      fs.readFileSync(path.resolve(process.cwd(), 'app/api/posts/[id]/route.ts'), 'utf8').includes(
        'export async function GET('
      )
    );

    // Detail preview & form workspace adminDetailPath wiring
    const postPreviewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/content/PostDetailPreview.tsx'),
      'utf8'
    );
    assert.ok(!postPreviewSrc.includes('preset="sm"'));
    assert.ok(!postPreviewSrc.includes('preset="md"'));
    assert.ok(postPreviewSrc.includes('adminDetailPath={`/posts/${post.id}`}'));
    assert.ok(postPreviewSrc.includes('max-h-[420px] overflow-y-auto'));

    const pagePreviewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/content/PageDetailPreview.tsx'),
      'utf8'
    );
    assert.ok(pagePreviewSrc.includes('sanitizeRichHtml'));
    assert.ok(pagePreviewSrc.includes('tm-editor-prose max-h-[420px] overflow-y-auto'));
    assert.ok(pagePreviewSrc.includes('adminDetailPath={`/pages/${page.id}`}'));
    assert.ok(pagePreviewSrc.includes('Model3DPreview'));

    const prodPreviewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/admin/views/products/ProductPreviewSlideover.tsx'),
      'utf8'
    );
    assert.ok(prodPreviewSrc.includes('adminDetailPath={`/products/${product.id}`}'));

    // Centralized mobile bottom nav clearance & borderless ghost button
    const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'app/globals.css'), 'utf8');
    assert.ok(cssSrc.includes('--tm-mobile-nav-offset'));
    assert.ok(cssSrc.includes('border: 0;'));
    const formWsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'components/tm-ui/FormWorkspace.tsx'),
      'utf8'
    );
    assert.ok(formWsSrc.includes('size="icon"') && formWsSrc.includes('border-0 bg-transparent'));
  });
});

test('51. Atomic oversell prevention (stock=1), allowNegativeStock, warehouse rollback & inventoryGuard modes', async () => {
    const prodId = '660000000000000000000951';
    const whMainId = '660000000000000000000961';
    const warehouses = [
      { _id: whMainId, code: 'WH001', name: 'Kho chính', isDefault: true, active: true },
    ];
    const products = [
      {
        _id: prodId,
        sku: 'LAST-ONE',
        productType: 'simple',
        stock: 1,
        lowStockThreshold: 2,
        manageStock: true,
        status: 'active',
        variants: [],
      },
    ];
    const warehouseStocks = [
      {
        _id: 'ws-1',
        productId: prodId,
        variantSku: '',
        sku: 'LAST-ONE',
        warehouseId: whMainId,
        warehouseName: 'Kho chính',
        onHand: 1,
      },
    ];

    const matchesFilter = (row, filter) => {
      if (!filter || typeof filter !== 'object') return true;
      for (const [k, cond] of Object.entries(filter)) {
        if (k === 'variants' && cond && cond.$elemMatch) {
          const list = Array.isArray(row.variants) ? row.variants : [];
          if (!list.some((v) => matchesFilter(v, cond.$elemMatch))) return false;
          continue;
        }
        const val = row[k];
        if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
          if ('$gte' in cond && !(Number(val ?? 0) >= Number(cond.$gte))) return false;
          continue;
        }
        if (String(val ?? '') !== String(cond ?? '')) return false;
      }
      return true;
    };

    const makeAtomicModel = (rows) => ({
      findOne: (q) => ({
        select: () => ({
          lean: async () => rows.find((r) => matchesFilter(r, q)) ?? null,
        }),
        lean: async () => rows.find((r) => matchesFilter(r, q)) ?? null,
      }),
      findById: (id) => ({
        select: () => ({
          lean: async () => rows.find((r) => String(r._id) === String(id)) ?? null,
        }),
        lean: async () => rows.find((r) => String(r._id) === String(id)) ?? null,
      }),
      findOneAndUpdate: async (filter, update) => {
        const target = rows.find((r) => matchesFilter(r, filter));
        if (!target) return null;
        if (update?.$inc) {
          for (const [k, delta] of Object.entries(update.$inc)) {
            target[k] = Number(target[k] ?? 0) + Number(delta);
          }
        }
        if (update?.$set) {
          for (const [k, val] of Object.entries(update.$set)) {
            target[k] = val;
          }
        }
        return {
          ...target,
          save: async function () {
            target.status = this.status;
          },
        };
      },
      updateOne: async (filter, update) => {
        const target = rows.find((r) => matchesFilter(r, filter));
        if (!target) return;
        if (update?.$inc) {
          for (const [k, delta] of Object.entries(update.$inc)) {
            target[k] = Number(target[k] ?? 0) + Number(delta);
          }
        }
        if (update?.$set) {
          for (const [k, val] of Object.entries(update.$set)) {
            target[k] = val;
          }
        }
      },
    });

    let activeInventoryMode = 'full';

    const harness = createTsHarness({
      'server-only': {},
      '@/server/models/Warehouse': { getWarehouseModel: () => makeAtomicModel(warehouses) },
      '@/server/models/WarehouseStock': {
        getWarehouseStockModel: () => makeAtomicModel(warehouseStocks),
      },
      '@/server/models/Product': { getProductModel: () => makeAtomicModel(products) },
      '@/server/models/StockMovement': { getStockMovementModel: () => makeAtomicModel([]) },
      '@/server/db/legacyCompat': {
        loadCompatSystemConfig: async () => ({
          config: { inventory: { mode: activeInventoryMode } },
        }),
      },
    });

    const { inventoryService, inventoryGuard } = harness.withStubs((load) => ({
      inventoryService: load('server/services/inventoryService.ts'),
      inventoryGuard: load('server/auth/inventoryGuard.ts'),
    }));

    const mockConn = { models: {} };
    const line = { productId: prodId, sku: 'LAST-ONE', productName: 'Last item', quantity: 1 };

    // 1. Concurrent purchase when stock = 1 and allowNegativeStock = false -> exactly 1 wins
    const results = await Promise.allSettled([
      inventoryService.deductStockBatch(mockConn, [line], undefined, {
        warehouseId: whMainId,
        allowNegativeStock: false,
      }),
      inventoryService.deductStockBatch(mockConn, [line], undefined, {
        warehouseId: whMainId,
        allowNegativeStock: false,
      }),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(fulfilled[0].value[0].balanceAfter, 0);
    assert.equal(rejected[0].reason.status, 409);
    assert.equal(rejected[0].reason.code, 'INSUFFICIENT_STOCK');
    assert.equal(products[0].stock, 0);
    assert.equal(products[0].status, 'out_of_stock');
    assert.equal(warehouseStocks[0].onHand, 0);

    // 2. allowNegativeStock = true allows going to -1
    const negRes = await inventoryService.deductStockBatch(mockConn, [line], undefined, {
      warehouseId: whMainId,
      allowNegativeStock: true,
    });
    assert.equal(negRes[0].balanceAfter, -1);
    assert.equal(products[0].stock, -1);
    assert.equal(warehouseStocks[0].onHand, -1);

    // 3. Rollback active line when WarehouseStock row is insufficient
    products[0].stock = 2;
    products[0].status = 'active';
    warehouseStocks[0].onHand = 0;
    await assert.rejects(
      () =>
        inventoryService.deductStockBatch(mockConn, [line], undefined, {
          warehouseId: whMainId,
          allowNegativeStock: false,
        }),
      (err) => err?.status === 409 && err?.code === 'INSUFFICIENT_WAREHOUSE_STOCK'
    );
    assert.equal(products[0].stock, 2);
    assert.equal(products[0].status, 'active');
    assert.equal(warehouseStocks[0].onHand, 0);

    // 4. inventoryGuard mode checks
    activeInventoryMode = 'off';
    const offTrack = await inventoryGuard.requireInventoryTrackingEnabled(mockConn);
    const offMulti = await inventoryGuard.requireMultiWarehouseEnabled(mockConn);
    const offPurch = await inventoryGuard.requirePurchasingEnabled(mockConn);
    assert.equal(offTrack.ok, false);
    assert.equal(offTrack.response.status, 403);
    assert.equal(offMulti.ok, false);
    assert.equal(offMulti.response.status, 403);
    assert.equal(offPurch.ok, false);
    assert.equal(offPurch.response.status, 403);

    activeInventoryMode = 'simple';
    const simpleTrack = await inventoryGuard.requireInventoryTrackingEnabled(mockConn);
    const simpleMulti = await inventoryGuard.requireMultiWarehouseEnabled(mockConn);
    const simplePurch = await inventoryGuard.requirePurchasingEnabled(mockConn);
    assert.equal(simpleTrack.ok, true);
    assert.equal(simpleMulti.ok, false);
    assert.equal(simpleMulti.response.status, 403);
    assert.equal(simplePurch.ok, false);
    assert.equal(simplePurch.response.status, 403);

    activeInventoryMode = 'full';
    assert.equal((await inventoryGuard.requireInventoryTrackingEnabled(mockConn)).ok, true);
    assert.equal((await inventoryGuard.requireMultiWarehouseEnabled(mockConn)).ok, true);
    assert.equal((await inventoryGuard.requirePurchasingEnabled(mockConn)).ok, true);
  });



