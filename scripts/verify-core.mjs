import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { assertNoPrivatePublicFields } from '@tuanmjnh/tm-admin-contracts/common';
import {
  PublicBootstrapResponseSchema,
  PublicBrandingResponseSchema,
  PublicPagesResponseSchema,
  PublicPostsResponseSchema,
  PublicProductsResponseSchema,
  PublicPushConfigResponseSchema,
  PublicRedirectListResponseSchema,
  PublicRedirectLookupResponseSchema,
} from '@tuanmjnh/tm-admin-contracts/public/v1';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

async function isLiveDbConnected() {
  const res = await fetch(`${BASE_URL}/api/health`);
  if (!res.ok) return false;
  const data = await res.json();
  return data?.database === 'connected';
}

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
  assert.ok(data.database === 'connected' || data.database === 'unconfigured');
});

test('Auth status endpoint returns standalone public metadata without leaking secrets', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/me`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(res.headers.get('x-request-id'));
  const data = await res.json();
  assert.equal(data.authenticated, false);
  assert.equal(data.authMode, 'standalone');
  assert.equal('setupRequired' in data, false);
  assert.equal('passwordHash' in data, false);
});

test('Only the four standalone auth routes are served; setup/registration/TM-Hub routes stay absent', async () => {
  const absentRoutes = [
    { method: 'GET', path: '/register' },
    { method: 'POST', path: '/api/auth/register-portal' },
    { method: 'POST', path: '/api/auth/setup' },
    { method: 'POST', path: '/api/auth/totp' },
    { method: 'GET', path: '/api/auth/hub-callback' },
  ];
  for (const ep of absentRoutes) {
    const res = await fetch(`${BASE_URL}${ep.path}`, {
      method: ep.method,
      ...(ep.method === 'POST'
        ? { headers: { 'Content-Type': 'application/json' }, body: '{}' }
        : {}),
    });
    assert.equal(res.status, 404, `Expected 404 on absent ${ep.method} ${ep.path}, got ${res.status}`);
  }

  // /api/auth/login is POST-only; a GET must not be treated as a login attempt.
  const loginGet = await fetch(`${BASE_URL}/api/auth/login`);
  assert.equal(loginGet.status, 405);
});

test('Standalone auth endpoints validate payloads and emit X-Request-Id + Cache-Control: no-store', async () => {
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '', password: '' }),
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
});

test('Protected Accounts, Maintenance & Service APIs reject unauthenticated requests with 401', async () => {
  const endpoints = [
    { method: 'GET', path: '/api/accounts' },
    { method: 'POST', path: '/api/accounts' },
    { method: 'DELETE', path: '/api/accounts/507f1f77bcf86cd799439011' },
    { method: 'GET', path: '/api/system/maintenance' },
    { method: 'GET', path: '/api/system/migrate' },
    { method: 'GET', path: '/api/settings/modules' },
    { method: 'PATCH', path: '/api/settings/modules' },
    { method: 'GET', path: '/api/system/seed' },
    { method: 'POST', path: '/api/system/seed' },
    { method: 'GET', path: '/api/v1/service/summary' },
    { method: 'GET', path: '/api/v1/service/catalog' },
    { method: 'GET', path: '/api/v1/service/orders' },
  ];
  for (const ep of endpoints) {
    const res = await fetch(`${BASE_URL}${ep.path}`, {
      method: ep.method,
      ...(ep.method !== 'GET' && ep.method !== 'DELETE'
        ? { headers: { 'Content-Type': 'application/json' }, body: '{}' }
        : {}),
    });
    assert.equal(res.status, 401, `Expected 401 on ${ep.method} ${ep.path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${ep.method} ${ep.path}`);
  }
});

test('Protected Service API rejects invalid X-Service-Key with 401', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/service/summary`, {
    headers: { 'X-Service-Key': 'invalid-key-attempt-123456' },
  });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(res.headers.get('x-request-id'));
});

test('Public portal lookup routes validate inputs and prevent CastError 500s', async () => {
  const badSupplier = await fetch(`${BASE_URL}/api/v1/public/supplier/orders`);
  assert.equal(badSupplier.status, 400);
  assert.ok(badSupplier.headers.get('x-request-id'));

  const dbConnected = await isLiveDbConnected();
  const missingSupplier = await fetch(
    `${BASE_URL}/api/v1/public/supplier/orders?code=PN-DOES-NOT-EXIST&phone=9999`
  );
  if (dbConnected) {
    assert.ok(
      missingSupplier.status === 404 || missingSupplier.status === 403,
      `Expected 404 or 403 when DB connected, got ${missingSupplier.status}`
    );
  } else {
    assert.equal(missingSupplier.status, 503);
  }
  assert.ok(missingSupplier.headers.get('x-request-id'));

  const badOrder = await fetch(`${BASE_URL}/api/v1/public/orders/lookup`);
  assert.equal(badOrder.status, 400);
  assert.ok(badOrder.headers.get('x-request-id'));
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
  const healthBody = await health.json();

  const ready = await fetch(`${BASE_URL}/api/ready`);
  assert.equal(ready.status, healthBody.database === 'connected' ? 200 : 503);
  assert.ok(ready.headers.get('x-request-id'));
  const body = await ready.json();
  assert.equal(typeof body.ready, 'boolean');
  assert.equal('uri' in body, false);
});

test('OpenAPI 3.1 spec documents current platform routes and retired auth endpoints accurately', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/openapi`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-request-id'));
  const spec = await res.json();
  assert.equal(spec.openapi, '3.1.0');

  // Core v1 & standalone auth routes (zero public self-registration)
  assert.ok(spec.paths['/api/auth/login']?.post);
  assert.ok(spec.paths['/api/accounts']?.post);
  assert.notEqual(spec.paths['/api/accounts']?.post?.deprecated, true);
  assert.equal(spec.paths['/api/auth/setup'], undefined);
  assert.equal(spec.paths['/api/auth/register-portal'], undefined);
  assert.equal(spec.paths['/api/auth/totp'], undefined);
  assert.equal(spec.paths['/api/auth/hub-callback'], undefined);

  // Expanded domain routes
  assert.ok(spec.paths['/api/analytics/dashboard']?.get);
  assert.ok(spec.paths['/api/quotations']?.get);
  assert.ok(spec.paths['/api/quotations/{id}/convert']?.post);
  assert.ok(spec.paths['/api/shipping/carriers']?.get);
  assert.ok(spec.paths['/api/shipping/calculate']?.post);
  assert.ok(spec.paths['/api/shipping/shipments']?.get);
  assert.ok(spec.paths['/api/v1/webhooks/shipping/{carrierCode}']?.post);
  assert.ok(spec.paths['/api/hr/attendances']?.get);
  assert.ok(spec.paths['/api/hr/payrolls']?.get);
  assert.ok(spec.paths['/api/customer-segments']?.get);
  assert.ok(spec.paths['/api/providers']?.get);
  assert.ok(spec.paths['/api/providers/models']?.post);
  assert.ok(spec.paths['/api/providers/test']?.post);
  assert.ok(spec.paths['/api/v1/portal/my-quotations']?.get);
  assert.ok(spec.paths['/api/v1/public/bootstrap']?.get);
  assert.ok(spec.paths['/api/v1/service/summary']?.get);
  assert.ok(spec.paths['/api/v1/service/catalog']?.get);
  assert.ok(spec.paths['/api/v1/service/orders']?.get);
  assert.ok(spec.paths['/api/settings/modules']?.get);
  assert.ok(spec.paths['/api/settings/modules']?.patch);
  assert.ok(spec.paths['/api/system/maintenance']?.get);
  assert.ok(spec.paths['/api/system/seed']?.get);
  assert.ok(spec.paths['/api/system/seed']?.post);
  assert.ok(Array.isArray(spec.paths['/api/orders']?.get?.security));
  assert.ok(Array.isArray(spec.paths['/api/orders']?.post?.security));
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
    '/tenants/default/logo.svg',
    '/tenants/default/apple-touch-icon.png',
    '/tenants/default/pwa-192.png',
    '/tenants/default/pwa-512.png',
    '/tenants/default/pwa-maskable-512.png',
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

test('Authenticated portal self-service endpoints reject anonymous requests with 401 and no-store', async () => {
  for (const path of [
    '/api/v1/portal/my-orders',
    '/api/v1/portal/my-quotations',
    '/api/v1/portal/my-purchase-orders',
  ]) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401, `Expected 401 on ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('Shipping webhook endpoint validates carrier code and rejects unsigned requests', async () => {
  const badCodeRes = await fetch(`${BASE_URL}/api/v1/webhooks/shipping/invalid!carrier`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingNumber: 'TRK-1', status: 'delivering' }),
  });
  assert.equal(badCodeRes.status, 400);
  assert.equal(badCodeRes.headers.get('cache-control'), 'no-store');
  assert.ok(badCodeRes.headers.get('x-request-id'));

  const unsignedRes = await fetch(`${BASE_URL}/api/v1/webhooks/shipping/ghn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingNumber: 'TRK-1', status: 'delivering' }),
  });
  assert.ok(
    [401, 404, 503].includes(unsignedRes.status),
    `Expected 401/404/503 on unsigned webhook, got ${unsignedRes.status}`
  );
  assert.equal(unsignedRes.headers.get('cache-control'), 'no-store');
  assert.ok(unsignedRes.headers.get('x-request-id'));
});

test('Global HTTP security headers are active without blocking iframe rendering', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(res.headers.get('permissions-policy'));
  const csp = res.headers.get('content-security-policy') || '';
  assert.ok(csp.includes("default-src 'self'"), 'Missing CSP default-src');
  assert.ok(csp.includes("object-src 'none'"), 'Missing CSP object-src none');
  assert.ok(csp.includes("base-uri 'self'"), 'Missing CSP base-uri self');
  assert.ok(csp.includes('frame-ancestors'), 'Missing CSP frame-ancestors');
  assert.equal(res.headers.get('x-frame-options'), null);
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

test('Public API v1 read routes emit X-Request-Id and reject oversized/invalid queries with 400 + no-store', async () => {
  const dbConnected = await isLiveDbConnected();
  for (const path of [
    '/api/v1/public/bootstrap?locale=vi',
    '/api/v1/public/products?locale=vi&limit=2',
    '/api/v1/public/posts?locale=vi&limit=2',
    '/api/v1/public/pages?locale=vi',
  ]) {
    const res = await fetch(`${BASE_URL}${path}`);
    if (dbConnected) {
      assert.ok(
        res.status === 200 || res.status === 404,
        `Expected 200 or 404 on ${path} with live DB, got ${res.status}`
      );
    } else {
      assert.equal(res.status, 503, `Expected 503 on ${path} when DB offline, got ${res.status}`);
    }
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${path}`);
  }

  const badSlugRes = await fetch(`${BASE_URL}/api/v1/public/posts?slug=${'a'.repeat(205)}`);
  assert.equal(badSlugRes.status, 400);
  assert.equal(badSlugRes.headers.get('cache-control'), 'no-store');
  assert.ok(badSlugRes.headers.get('x-request-id'));

  const badLookupRes = await fetch(
    `${BASE_URL}/api/v1/public/orders/lookup?code=${'X'.repeat(50)}&phone=1234`
  );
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

test('All Workspace Admin GET APIs fail closed (401 + no-store + X-Request-Id) when unauthenticated', async () => {
  const paths = [
    '/api/analytics/dashboard',
    '/api/audit',
    '/api/categories',
    '/api/customer-segments',
    '/api/customers',
    '/api/finance',
    '/api/hr/attendances',
    '/api/hr/payrolls',
    '/api/inquiries',
    '/api/inventory/movements',
    '/api/media',
    '/api/menus',
    '/api/notifications',
    '/api/orders',
    '/api/pages',
    '/api/posts',
    '/api/products',
    '/api/promotions',
    '/api/providers',
    '/api/purchasing',
    '/api/quotations',
    '/api/roles',
    '/api/settings',
    '/api/shipping/carriers',
    '/api/shipping/shipments',
    '/api/staff',
    '/api/suppliers',
    '/api/warehouses',
  ];
  for (const path of paths) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 401, `Expected fail-closed 401 on GET ${path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store', `Missing no-store on GET ${path}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on GET ${path}`);
  }
});

test('All Workspace Admin mutation APIs fail closed (401 + no-store + X-Request-Id) before mutating or validating', async () => {
  const mutations = [
    { method: 'POST', path: '/api/orders', body: { customerName: 'Test', items: [] } },
    { method: 'PATCH', path: '/api/orders/not-a-valid-object-id', body: { status: 'cancelled' } },
    { method: 'PATCH', path: '/api/purchasing/invalid-po-id', body: { status: 'ordered' } },
    { method: 'PATCH', path: '/api/products/invalid-prod-id', body: { status: 'active' } },
    { method: 'POST', path: '/api/inventory/movements', body: { type: 'transfer' } },
    { method: 'PATCH', path: '/api/posts/invalid-post-id', body: { note: 'check' } },
    { method: 'PATCH', path: '/api/pages/invalid-page-id', body: { note: 'check' } },
    { method: 'PATCH', path: '/api/finance/invalid-tx-id', body: { note: 'check' } },
    { method: 'POST', path: '/api/promotions', body: { code: 'TEST', discountValue: 150 } },
    { method: 'PATCH', path: '/api/promotions/invalid-promo-id', body: { note: 'check' } },
    { method: 'POST', path: '/api/menus', body: { location: 'header' } },
    { method: 'PATCH', path: '/api/menus/507f1f77bcf86cd799439011', body: { parentId: '507f1f77bcf86cd799439011' } },
    { method: 'POST', path: '/api/categories', body: { type: 'product' } },
    { method: 'PATCH', path: '/api/categories/507f1f77bcf86cd799439011', body: { parentId: '507f1f77bcf86cd799439011' } },
    { method: 'POST', path: '/api/media', body: { name: 'Unsafe', url: 'javascript:alert(1)' } },
    { method: 'POST', path: '/api/roles', body: { code: 'test', name: 'Test' } },
    { method: 'DELETE', path: '/api/roles/invalid-role-id' },
    { method: 'DELETE', path: '/api/warehouses/invalid-wh-id' },
    { method: 'DELETE', path: '/api/suppliers/invalid-sup-id' },
    { method: 'DELETE', path: '/api/customers/invalid-cust-id' },
    { method: 'DELETE', path: '/api/staff/invalid-staff-id' },
    { method: 'DELETE', path: '/api/inquiries/invalid-inq-id' },
    { method: 'DELETE', path: '/api/notifications/invalid-notif-id' },
    { method: 'PUT', path: '/api/settings', body: {} },
    { method: 'PUT', path: '/api/providers', body: {} },
  ];

  for (const ep of mutations) {
    const res = await fetch(`${BASE_URL}${ep.path}`, {
      method: ep.method,
      headers: ep.body ? { 'Content-Type': 'application/json' } : undefined,
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 on ${ep.method} ${ep.path}, got ${res.status}`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${ep.method} ${ep.path}`);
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
    { method: 'GET', path: '/api/analytics/dashboard' },
    { method: 'GET', path: '/api/quotations' },
    { method: 'GET', path: '/api/providers' },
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

test('Seed CLI & .env.example separate Root (SEED_ROOT_*) and Admin (SEED_ADMIN_*) without hardcoded secrets', async () => {
  const { readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');

  const envExample = readFileSync('.env.example', 'utf8');
  assert.match(envExample, /^SEED_ROOT_EMAIL=$/m);
  assert.match(envExample, /^SEED_ROOT_PASSWORD=$/m);
  assert.match(envExample, /^SEED_ADMIN_EMAIL=$/m);
  assert.match(envExample, /^SEED_ADMIN_PASSWORD=$/m);

  const helpOut = execFileSync(process.execPath, ['scripts/seed.mjs', '--help'], {
    encoding: 'utf8',
  });
  assert.ok(helpOut.includes('SEED_ROOT_EMAIL'));
  assert.ok(helpOut.includes('SEED_ROOT_PASSWORD'));
  assert.ok(helpOut.includes('SEED_ADMIN_EMAIL'));
  assert.ok(helpOut.includes('SEED_ADMIN_PASSWORD'));
  assert.ok(helpOut.includes('--root-email='));
  assert.ok(helpOut.includes('--admin-email='));
});

test('Phase A3: Settled /api/v1/public/* responses conform to @tuanmjnh/tm-admin-contracts@0.2.0 and never leak private fields', async () => {
  const dbConnected = await isLiveDbConnected();
  const checks = [
    { path: '/api/v1/public/branding', schema: PublicBrandingResponseSchema, requiresDb: false },
    { path: '/api/v1/public/push-config', schema: PublicPushConfigResponseSchema, requiresDb: false },
    { path: '/api/v1/public/bootstrap?locale=vi', schema: PublicBootstrapResponseSchema, requiresDb: true },
    { path: '/api/v1/public/products?locale=vi&limit=5', schema: PublicProductsResponseSchema, requiresDb: true },
    { path: '/api/v1/public/pages?locale=vi', schema: PublicPagesResponseSchema, requiresDb: true },
    { path: '/api/v1/public/posts?locale=vi&limit=5', schema: PublicPostsResponseSchema, requiresDb: true },
    { path: '/api/v1/public/redirects', schema: PublicRedirectListResponseSchema, requiresDb: true },
    { path: '/api/v1/public/redirects?path=/non-existent-contract-probe', schema: PublicRedirectLookupResponseSchema, requiresDb: true },
  ];

  for (const check of checks) {
    if (check.requiresDb && !dbConnected) continue;
    const res = await fetch(`${BASE_URL}${check.path}`);
    assert.ok(res.headers.get('x-request-id'), `Missing X-Request-Id on ${check.path}`);
    if (check.requiresDb && res.status === 404) {
      // publishToWebsite === false is a valid intentional disable state
      continue;
    }
    assert.equal(res.status, 200, `Expected 200 on ${check.path}, got ${res.status}`);
    const payload = await res.json();
    const parsed = check.schema.safeParse(payload);
    assert.equal(
      parsed.success,
      true,
      `Contract schema mismatch on ${check.path}: ${parsed.success ? '' : JSON.stringify(parsed.error.issues)}`
    );
    assert.doesNotThrow(
      () => assertNoPrivatePublicFields(payload),
      `Forbidden private field leaked on ${check.path}`
    );
  }
});

test('F-10: Local media file route rejects path traversal, encoded dots, backslashes, and disallowed extensions', async () => {
  const traversalPayloads = [
    '/api/media/file/..%2f..%2fpackage.json',
    '/api/media/file/%2e%2e/%2e%2e/.env',
    '/api/media/file/products/..%5c..%5cpackage.json',
    '/api/media/file/products/2026-01/evil.svg',
    '/api/media/file/products/2026-01/evil.html',
    '/api/media/file/products/2026-01/secret.ts',
    '/api/media/file/a/b/c/d/e/f/too-deep.png',
  ];

  for (const path of traversalPayloads) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.ok(
      res.status === 400 || res.status === 404,
      `Expected 400 or 404 on traversal probe ${path}, got ${res.status}`
    );
    const body = await res.text();
    assert.equal(body.includes('"name": "tm-admin"'), false, `Leaked package.json on ${path}`);
    assert.equal(body.includes('MONGODB_URI'), false, `Leaked env content on ${path}`);
  }
});


