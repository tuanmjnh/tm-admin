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
 * - Phase A3 shared contract guards (@tuanmjnh/tm-admin-contracts@0.2.0 & @tuanmjnh/tm-core@0.6.0)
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
  FORBIDDEN_PUBLIC_FIELDS,
} from '@tuanmjnh/tm-admin-contracts/public/v1';
import {
  clampPagination,
  normalizeRedirectFromPath,
  resolveLocalized,
  sanitizePublicHref,
} from '@tuanmjnh/tm-core';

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

function makeFakeRequest({ method = 'GET', headers = {}, cookies = {}, body = null } = {}) {
  const hMap = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const cMap = new Map(Object.entries(cookies).map(([k, v]) => [k, { value: String(v) }]));
  return {
    method,
    headers: { get: (k) => hMap.get(k.toLowerCase()) ?? null },
    cookies: { get: (k) => cMap.get(k) },
    nextUrl: { protocol: 'http:' },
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

test('Deep-grouped admin navigation prunes unauthorized sub-groups and resolves breadcrumbs', () => {
  const { withStubs } = createTsHarness();
  const adminRbacMod = withStubs((load) => load('lib/adminRbac.ts'));
  const sampleTree = [
    {
      id: 'overview',
      label: 'Overview',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: 'dash' }],
    },
    {
      id: 'commerce',
      label: 'Sales & Commerce',
      items: [],
      subGroups: [
        {
          id: 'orders-fulfillment',
          label: 'Orders & Fulfillment',
          items: [
            { id: 'pos', label: 'POS', icon: 'pos' },
            { id: 'orders', label: 'Orders', icon: 'orders' },
          ],
        },
        {
          id: 'crm-promotions',
          label: 'CRM & Promotions',
          items: [{ id: 'customers', label: 'Customers', icon: 'customers' }],
        },
      ],
    },
    {
      id: 'system',
      label: 'System & Admin',
      items: [],
      subGroups: [
        {
          id: 'security-access',
          label: 'Security & Access',
          items: [{ id: 'roles', label: 'Roles', icon: 'roles' }],
        },
      ],
    },
  ];

  // Admin sees all 3 domains and all nested sub-groups
  const adminFiltered = adminRbacMod.filterAdminNavGroups(sampleTree, {}, true);
  assert.equal(adminFiltered.length, 3);
  assert.equal(adminFiltered[1].subGroups.length, 2);
  assert.equal(adminRbacMod.flattenNavGroupItems(adminFiltered[1]).length, 3);
  assert.deepEqual(adminRbacMod.findNavBreadcrumbPath(adminFiltered, 'orders'), {
    groupId: 'commerce',
    groupLabel: 'Sales & Commerce',
    subGroupId: 'orders-fulfillment',
    subGroupLabel: 'Orders & Fulfillment',
    itemLabel: 'Orders',
  });

  // Staff with only orders.view sees Overview + Commerce/Orders only; CRM sub-group and System domain are pruned
  const staffFiltered = adminRbacMod.filterAdminNavGroups(
    sampleTree,
    { orders: ['view'] },
    false
  );
  assert.deepEqual(
    staffFiltered.map((g) => g.id),
    ['overview', 'commerce']
  );
  assert.equal(staffFiltered[1].subGroups.length, 1);
  assert.equal(staffFiltered[1].subGroups[0].id, 'orders-fulfillment');
  assert.deepEqual(
    staffFiltered[1].subGroups[0].items.map((i) => i.id),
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

  const makeModel = (rows) => ({
    find: () => ({
      select: () => ({ lean: async () => rows }),
      lean: async () => rows,
    }),
    updateOne: async ({ _id }, { $set }) => {
      const target = rows.find((r) => r._id === _id);
      if (target) Object.assign(target, $set);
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
    ordersDrifted: 1,
    ordersUpdated: 0,
  });
  assert.equal(suppliers[0].debtBalance, 999999);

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
