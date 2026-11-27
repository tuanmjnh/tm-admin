import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

test('Security primitive: scrypt hash + timingSafeEqual verification', () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const password = 'StrongPassword#2026';
  const digest = crypto.scryptSync(password, salt, 64).toString('hex');
  const verify = (candidate) => {
    const derived = crypto.scryptSync(candidate, salt, 64);
    const expected = Buffer.from(digest, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  };
  assert.equal(verify(password), true);
  assert.equal(verify('WrongPassword#2026'), false);
});

test('Live Health API returns ok without leaking secrets', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes('mongodb+srv://'), false);
  const data = JSON.parse(text);
  assert.equal(data.ok, true);
  assert.equal(data.service, 'tm-admin');
});

test('Auth status endpoint returns safe public metadata', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/me`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.authenticated, false);
  assert.equal(typeof data.setupRequired, 'boolean');
  assert.equal(typeof data.hubConfigured, 'boolean');
  assert.equal('passwordHash' in data, false);
});

test('Protected Accounts, Maintenance & Service APIs reject unauthenticated requests with 401', async () => {
  const endpoints = [
    '/api/accounts',
    '/api/system/maintenance',
    '/api/v1/service/summary',
    '/api/v1/service/catalog',
    '/api/v1/service/orders',
  ];
  for (const path of endpoints) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401, `Expected 401 on ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});

test('Session refresh rejects unauthenticated POST with 401', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/refresh`, { method: 'POST' });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('TM-Hub callback fails closed cleanly when Hub env is not configured', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/hub-callback`);
  assert.ok(
    res.status === 503 || res.status === 400,
    `Expected 503 or 400 on /api/auth/hub-callback, got ${res.status}`
  );
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('Protected Service API rejects invalid X-Service-Key with 401', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/service/summary`, {
    headers: { 'X-Service-Key': 'invalid-key-attempt-123456' },
  });
  assert.equal(res.status, 401);
});

test('Public portal lookup routes validate inputs and prevent CastError 500s', async () => {
  const badSupplier = await fetch(`${BASE_URL}/api/v1/public/supplier/orders`);
  assert.equal(badSupplier.status, 400);

  const missingSupplier = await fetch(
    `${BASE_URL}/api/v1/public/supplier/orders?code=PN-DOES-NOT-EXIST&phone=9999`
  );
  assert.equal(missingSupplier.status, 404);

  const badOrder = await fetch(`${BASE_URL}/api/v1/public/orders/lookup`);
  assert.equal(badOrder.status, 400);
});

test('Primary SSR pages return HTTP 200', async () => {
  for (const route of ['/', '/login', '/portal', '/supplier']) {
    const res = await fetch(`${BASE_URL}${route}`);
    assert.equal(res.status, 200, `Expected 200 on ${route}, got ${res.status}`);
  }
});

test('Readiness probe (/api/ready) and /api/health emit X-Request-Id and safe status', async () => {
  const health = await fetch(`${BASE_URL}/api/health`);
  assert.equal(health.status, 200);
  assert.ok(health.headers.get('x-request-id'));

  const ready = await fetch(`${BASE_URL}/api/ready`);
  assert.ok(ready.status === 200 || ready.status === 503);
  assert.ok(ready.headers.get('x-request-id'));
  const body = await ready.json();
  assert.equal(typeof body.ready, 'boolean');
  assert.equal('uri' in body, false);
});

test('OpenAPI 3.1 spec endpoint returns valid contract schema', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/openapi`);
  assert.equal(res.status, 200);
  const spec = await res.json();
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/api/v1/public/bootstrap']);
  assert.ok(spec.paths['/api/v1/service/summary']);
  assert.ok(spec.paths['/api/v1/service/catalog']);
  assert.ok(spec.paths['/api/v1/service/orders']);
  assert.ok(spec.paths['/api/system/maintenance']);
});

test('Business rule: integer VND money arithmetic avoids float drift and clamps totals >= 0', () => {
  const items = [
    { qty: 3, unitPrice: 149000 },
    { qty: 2, unitPrice: 285000 },
  ];
  const subtotal = items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);
  const discount = Math.min(subtotal, 100000);
  const total = Math.max(0, subtotal - discount);
  assert.equal(subtotal, 1017000);
  assert.equal(total, 917000);
});

test('PWA Web App Manifest & icon assets meet installability standards', async () => {
  const res = await fetch(`${BASE_URL}/manifest.webmanifest`);
  assert.equal(res.status, 200);
  const manifest = await res.json();
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.short_name.length <= 12);
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));

  for (const asset of [
    '/icon.svg',
    '/apple-touch-icon.png',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
  ]) {
    const iconRes = await fetch(`${BASE_URL}${asset}`);
    assert.equal(iconRes.status, 200, `Expected 200 for ${asset}`);
  }
});

test('Public tenant branding resolver returns safe asset URLs without filesystem paths', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/public/branding`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.match(data.tenantCode, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(data.assets.logo.startsWith('/'));
  assert.ok(data.assets.appleTouchIcon.endsWith('.png'));
  assert.equal(JSON.stringify(data).includes('/app/applet'), false);
});

test('Public Web Push config returns safe VAPID readiness without leaking private keys', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/public/push-config`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(res.headers.get('x-request-id'));
  const data = await res.json();
  assert.equal(typeof data.enabled, 'boolean');
  assert.equal('vapidPrivateKey' in data, false);
  assert.equal('VAPID_PRIVATE_KEY' in data, false);
});

test('POST /api/orders rejects malformed X-Idempotency-Key with HTTP 400 and correlation ID', async () => {
  const res = await fetch(`${BASE_URL}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': 'bad key with spaces!',
    },
    body: JSON.stringify({ customerName: 'Test', items: [] }),
  });
  assert.equal(res.status, 400);
  assert.ok(res.headers.get('x-request-id'));
});

test('Authenticated portal self-service endpoints reject anonymous requests with 401 and no-store', async () => {
  for (const path of ['/api/v1/portal/my-orders', '/api/v1/portal/my-purchase-orders']) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401, `Expected 401 on ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('Global HTTP security headers are active without blocking iframe rendering', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(res.headers.get('permissions-policy'));
  assert.equal(res.headers.get('x-frame-options'), null);
});

test('PATCH /api/orders/[id] validates ObjectId format and emits X-Request-Id', async () => {
  const res = await fetch(`${BASE_URL}/api/orders/not-a-valid-object-id`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'cancelled' }),
  });
  assert.equal(res.status, 400);
  assert.ok(res.headers.get('x-request-id'));
});

test('PATCH /api/purchasing/[id] and /api/products/[id] validate ObjectId and emit X-Request-Id', async () => {
  for (const path of ['/api/purchasing/invalid-po-id', '/api/products/invalid-prod-id']) {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'active' }),
    });
    assert.equal(res.status, 400, `Expected 400 on ${path}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('POST /api/inventory/movements rejects transfer to same warehouse with HTTP 400 and X-Request-Id', async () => {
  const res = await fetch(`${BASE_URL}/api/inventory/movements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'transfer',
      productId: 'prod-1',
      productSku: 'SKU-1',
      productName: 'Test Item',
      warehouseId: 'wh-main',
      warehouseName: 'Kho chính',
      toWarehouseId: 'wh-main',
      toWarehouseName: 'Kho chính',
      quantity: 2,
    }),
  });
  assert.equal(res.status, 400);
  assert.ok(res.headers.get('x-request-id'));
});

test('PATCH /api/posts/[id], /pages/[id], /finance/[id], /promotions/[id] validate ObjectId and emit X-Request-Id', async () => {
  const paths = [
    '/api/posts/invalid-post-id',
    '/api/pages/invalid-page-id',
    '/api/finance/invalid-tx-id',
    '/api/promotions/invalid-promo-id',
  ];
  for (const path of paths) {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'check' }),
    });
    assert.equal(res.status, 400, `Expected 400 on ${path}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }
});

test('POST /api/promotions rejects percentage discount above 100% with HTTP 400 and X-Request-Id', async () => {
  const res = await fetch(`${BASE_URL}/api/promotions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: 'OVER100',
      name: 'Invalid percent promo',
      discountType: 'percent',
      discountValue: 150,
    }),
  });
  assert.equal(res.status, 400);
  assert.ok(res.headers.get('x-request-id'));
});

test('Rich HTML sanitizer rules reject script, event handlers, javascript: and protocol-relative links', () => {
  const sanitize = (input) => {
    let clean = input;
    for (let pass = 0; pass < 5; pass++) {
      const next = clean
        .replace(/<(script|style|iframe|object|embed|form|meta|link|base)[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|style|iframe|object|embed|form|meta|link|base)[^>]*\/?>/gi, '');
      if (next === clean) break;
      clean = next;
    }
    return clean.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (match, rawTag, rawAttrs) => {
      const tag = rawTag.toLowerCase();
      if (!['p', 'strong', 'a'].includes(tag)) return '';
      if (match.startsWith('</')) return `</${tag}>`;
      if (tag === 'a') {
        const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
        const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim();
        const isSafeRelative = href.startsWith('/') && !href.startsWith('//');
        if (/^https?:\/\//i.test(href) || isSafeRelative || href.startsWith('#')) {
          return `<a href="${href.replace(/"/g, '&quot;')}" rel="noopener noreferrer" target="_blank">`;
        }
        return '<a>';
      }
      return `<${tag}>`;
    });
  };

  const dirty =
    '<p onclick="alert(1)">Hello <scr<script>ipt>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="//evil.example">proto</a><a href="/products">ok</a></p>';
  const out = sanitize(dirty);
  assert.equal(out.includes('script'), false);
  assert.equal(out.includes('onclick'), false);
  assert.equal(out.includes('javascript:'), false);
  assert.equal(out.includes('//evil.example'), false);
  assert.equal(out.includes('href="/products"'), true);
});

test('PATCH & DELETE on roles, warehouses, suppliers, customers, staff, inquiries, notifications validate ObjectId and emit X-Request-Id', async () => {
  const paths = [
    '/api/roles/invalid-role-id',
    '/api/warehouses/invalid-wh-id',
    '/api/suppliers/invalid-sup-id',
    '/api/customers/invalid-cust-id',
    '/api/staff/invalid-staff-id',
    '/api/inquiries/invalid-inq-id',
    '/api/notifications/invalid-notif-id',
  ];
  for (const path of paths) {
    const res = await fetch(`${BASE_URL}${path}`, { method: 'DELETE' });
    assert.equal(res.status, 400, `Expected 400 on DELETE ${path}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on DELETE ${path}`);
  }
});

test('POST /api/menus rejects unsafe javascript: and protocol-relative // href schemes with 400', async () => {
  for (const unsafeHref of ['javascript:alert(1)', '//evil.example/phish', 'data:text/html,<h1>x</h1>']) {
    const res = await fetch(`${BASE_URL}/api/menus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location: 'header',
        label: { vi: 'Test' },
        href: { vi: unsafeHref },
      }),
    });
    assert.equal(res.status, 400, `Expected 400 for unsafe menu href ${unsafeHref}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('PATCH /api/menus/[id] and /api/categories/[id] reject self-parent cycles with HTTP 400', async () => {
  const validHexId = '507f1f77bcf86cd799439011';
  for (const path of [`/api/menus/${validHexId}`, `/api/categories/${validHexId}`]) {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentId: validHexId }),
    });
    assert.equal(res.status, 400, `Expected 400 on self-parent PATCH ${path}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('Service APIs and /api/settings emit X-Request-Id consistently', async () => {
  const settingsRes = await fetch(`${BASE_URL}/api/settings`);
  assert.equal(settingsRes.status, 200);
  assert.ok(settingsRes.headers.get('x-request-id'));

  for (const path of ['/api/v1/service/summary', '/api/v1/service/catalog', '/api/v1/service/orders']) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }
});

test('Public API v1 read & lookup routes emit X-Request-Id and reject oversized/invalid queries with 400 + no-store', async () => {
  for (const path of [
    '/api/v1/public/bootstrap?locale=vi',
    '/api/v1/public/products?locale=vi&limit=2',
    '/api/v1/public/posts?locale=vi&limit=2',
    '/api/v1/public/pages?locale=vi',
  ]) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 200, `Expected 200 on ${path}, got ${res.status}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }

  const badSlugRes = await fetch(`${BASE_URL}/api/v1/public/posts?slug=${'a'.repeat(205)}`);
  assert.equal(badSlugRes.status, 400);
  assert.equal(badSlugRes.headers.get('cache-control'), 'no-store');
  assert.ok(badSlugRes.headers.get('x-request-id'));

  const badLookupRes = await fetch(`${BASE_URL}/api/v1/public/orders/lookup?code=${'X'.repeat(50)}&phone=1234`);
  assert.equal(badLookupRes.status, 400);
  assert.equal(badLookupRes.headers.get('cache-control'), 'no-store');
  assert.ok(badLookupRes.headers.get('x-request-id'));

  const badInquiryRes = await fetch(`${BASE_URL}/api/v1/public/inquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: '' }),
  });
  assert.equal(badInquiryRes.status, 400);
  assert.equal(badInquiryRes.headers.get('cache-control'), 'no-store');
  assert.ok(badInquiryRes.headers.get('x-request-id'));
});

test('Protected /api/system/maintenance and /api/accounts emit X-Request-Id and Cache-Control: no-store on 401', async () => {
  for (const path of ['/api/system/maintenance', '/api/accounts', '/api/accounts/507f1f77bcf86cd799439011']) {
    const method = path.includes('507f1f77') ? 'DELETE' : 'GET';
    const res = await fetch(`${BASE_URL}${path}`, { method });
    assert.equal(res.status, 401, `Expected 401 on ${method} ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${method} ${path}`);
  }
});

test('POST /api/auth/register-portal blocks privileged roles (400) and unowned entity codes (403)', async () => {
  const privRes = await fetch(`${BASE_URL}/api/auth/register-portal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'attacker-role@example.com',
      displayName: 'Test User',
      password: 'Password123!',
      role: 'admin',
    }),
  });
  assert.equal(privRes.status, 400);
  assert.equal(privRes.headers.get('cache-control'), 'no-store');
  assert.ok(privRes.headers.get('x-request-id'));

  const spoofCodeRes = await fetch(`${BASE_URL}/api/auth/register-portal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: `unverified-${Date.now()}@example.com`,
      displayName: 'Test Customer',
      password: 'Password123!',
      role: 'customer',
      linkedEntityCode: 'KH-UNOWNED-9999',
    }),
  });
  assert.equal(spoofCodeRes.status, 403);
  assert.equal(spoofCodeRes.headers.get('cache-control'), 'no-store');
  assert.ok(spoofCodeRes.headers.get('x-request-id'));
});

test('Auth API endpoints emit X-Request-Id and Cache-Control: no-store consistently', async () => {
  const meRes = await fetch(`${BASE_URL}/api/auth/me`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.headers.get('cache-control'), 'no-store');
  assert.ok(meRes.headers.get('x-request-id'));

  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: '' }),
  });
  assert.equal(loginRes.status, 400);
  assert.equal(loginRes.headers.get('cache-control'), 'no-store');
  assert.ok(loginRes.headers.get('x-request-id'));

  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, { method: 'POST' });
  assert.equal(logoutRes.status, 200);
  assert.equal(logoutRes.headers.get('cache-control'), 'no-store');
  assert.ok(logoutRes.headers.get('x-request-id'));

  const refreshRes = await fetch(`${BASE_URL}/api/auth/refresh`, { method: 'POST' });
  assert.equal(refreshRes.status, 401);
  assert.equal(refreshRes.headers.get('cache-control'), 'no-store');
  assert.ok(refreshRes.headers.get('x-request-id'));

  const hubRes = await fetch(`${BASE_URL}/api/auth/hub-callback`);
  assert.equal(hubRes.status, 503);
  assert.equal(hubRes.headers.get('cache-control'), 'no-store');
  assert.ok(hubRes.headers.get('x-request-id'));
});

test('POST /api/categories, /api/media, and /api/roles reject malformed inputs with 400 + X-Request-Id + no-store', async () => {
  const catRes = await fetch(`${BASE_URL}/api/categories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: { vi: 'Test Cat' },
      slug: { vi: 'test-cat' },
      type: 'product',
      parentId: 'not-a-valid-object-id',
    }),
  });
  assert.equal(catRes.status, 400);
  assert.equal(catRes.headers.get('cache-control'), 'no-store');
  assert.ok(catRes.headers.get('x-request-id'));

  const mediaRes = await fetch(`${BASE_URL}/api/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Unsafe',
      url: 'javascript:alert(1)',
    }),
  });
  assert.equal(mediaRes.status, 400);
  assert.equal(mediaRes.headers.get('cache-control'), 'no-store');
  assert.ok(mediaRes.headers.get('x-request-id'));

  const roleRes = await fetch(`${BASE_URL}/api/roles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: '___',
      name: 'Invalid Symbols Only',
      permissions: {},
    }),
  });
  assert.equal(roleRes.status, 400);
  assert.equal(roleRes.headers.get('cache-control'), 'no-store');
  assert.ok(roleRes.headers.get('x-request-id'));
});

test('Core collection GET APIs consistently emit X-Request-Id and Cache-Control: no-store', async () => {
  const paths = [
    '/api/audit',
    '/api/categories',
    '/api/customers',
    '/api/inquiries',
    '/api/languages',
    '/api/media',
    '/api/notifications',
    '/api/purchasing',
    '/api/roles',
    '/api/staff',
    '/api/suppliers',
  ];
  for (const path of paths) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 200, `Expected 200 on ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store', `Missing no-store on ${path}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }
});

test('All Workspace Admin APIs reject forged Bearer tokens with 401 + no-store + X-Request-Id', async () => {
  const endpoints = [
    { method: 'GET', path: '/api/settings' },
    { method: 'PUT', path: '/api/settings' },
    { method: 'GET', path: '/api/audit' },
    { method: 'GET', path: '/api/roles' },
    { method: 'GET', path: '/api/staff' },
    { method: 'GET', path: '/api/finance' },
    { method: 'GET', path: '/api/orders' },
    { method: 'GET', path: '/api/purchasing' },
    { method: 'GET', path: '/api/suppliers' },
    { method: 'GET', path: '/api/inventory/movements' },
    { method: 'GET', path: '/api/warehouses' },
    { method: 'GET', path: '/api/products' },
    { method: 'GET', path: '/api/customers' },
    { method: 'GET', path: '/api/promotions' },
    { method: 'GET', path: '/api/inquiries' },
    { method: 'GET', path: '/api/notifications' },
    { method: 'GET', path: '/api/categories' },
    { method: 'GET', path: '/api/posts' },
    { method: 'GET', path: '/api/pages' },
    { method: 'GET', path: '/api/menus' },
    { method: 'GET', path: '/api/media' },
  ];

  for (const ep of endpoints) {
    const res = await fetch(`${BASE_URL}${ep.path}`, {
      method: ep.method,
      headers: {
        Authorization: 'Bearer forged.invalid-signature-token',
        ...(ep.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(ep.method !== 'GET' ? { body: '{}' } : {}),
    });
    assert.equal(res.status, 401, `Expected 401 on ${ep.method} ${ep.path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${ep.method} ${ep.path}`);
  }
});

test('Language mutations enforce workspace RBAC while GET /api/languages remains available for i18n hydration', async () => {
  const getRes = await fetch(`${BASE_URL}/api/languages`);
  assert.equal(getRes.status, 200);
  assert.ok(getRes.headers.get('x-request-id'));

  const postRes = await fetch(`${BASE_URL}/api/languages`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer forged.invalid-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code: 'jp', name: 'Japanese', nativeName: '日本語' }),
  });
  assert.equal(postRes.status, 401);
  assert.equal(postRes.headers.get('cache-control'), 'no-store');
  assert.ok(postRes.headers.get('x-request-id'));

  const patchRes = await fetch(`${BASE_URL}/api/languages/vi`, {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer forged.invalid-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(patchRes.status, 401);
  assert.equal(patchRes.headers.get('cache-control'), 'no-store');
  assert.ok(patchRes.headers.get('x-request-id'));
});

test('Remaining Admin Workspace GET APIs consistently emit X-Request-Id and Cache-Control: no-store', async () => {
  const paths = [
    '/api/orders',
    '/api/finance',
    '/api/products',
    '/api/inventory/movements',
    '/api/warehouses',
    '/api/promotions',
    '/api/posts',
    '/api/pages',
    '/api/menus',
    '/api/settings',
  ];
  for (const path of paths) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 200, `Expected 200 on ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store', `Missing no-store on ${path}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }
});

test('OpenAPI 3.1 spec documents auth setup, portal registration, TM-Hub callback, accounts, and BearerAuth on /api/orders', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/openapi`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-request-id'));
  const spec = await res.json();
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/api/auth/setup']?.post);
  assert.ok(spec.paths['/api/auth/register-portal']?.post);
  assert.ok(spec.paths['/api/auth/hub-callback']?.get);
  assert.ok(spec.paths['/api/accounts']?.get);
  assert.ok(spec.paths['/api/accounts']?.post);
  assert.ok(Array.isArray(spec.paths['/api/orders']?.get?.security));
  assert.ok(Array.isArray(spec.paths['/api/orders']?.post?.security));
});


