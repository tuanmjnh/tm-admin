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
