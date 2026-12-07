import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT_DIR = fs.realpathSync.native(path.resolve(import.meta.dirname, '..'));

function loadEnvMap() {
  const env = { ...process.env };
  for (const filename of ['.env', '.env.local']) {
    const full = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!env[key]) env[key] = val;
    }
  }
  return env;
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttpReady(url, timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`CDP ${msg.error.message || 'error'}`));
        } else {
          resolve(msg.result);
        }
      } else if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) {
          for (const cb of set) cb(msg.params);
        }
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(cb);
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'Runtime evaluation exception'
      );
    }
    return res.result?.value;
  }

  async setViewport(width, height, isMobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: isMobile,
    });
  }

  async goto(url, waitSelector = null, timeoutMs = 45_000) {
    await this.send('Page.navigate', { url });
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const ready = await this.eval('document.readyState');
      if (ready === 'complete') {
        if (!waitSelector) {
          await new Promise((r) => setTimeout(r, 350));
          return;
        }
        const found = await this.eval(
          `Boolean(document.querySelector(${JSON.stringify(waitSelector)}))`
        );
        if (found) {
          await new Promise((r) => setTimeout(r, 250));
          return;
        }
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    const diag = await this.eval(`(() => ({
      href: window.location.href,
      ready: document.readyState,
      text: (document.body?.innerText || '').slice(0, 260),
      htmlLen: document.body?.innerHTML?.length || 0
    }))()`).catch((e) => ({ evalErr: String(e) }));
    throw new Error(`Timed out navigating to ${url}: ${JSON.stringify(diag)}`);
  }

  async waitFor(fnExpr, timeoutMs = 15_000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const ok = await this.eval(`Boolean(${fnExpr})`);
      if (ok) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // Ignore
    }
  }
}

function killProcessTree(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Ignore
  }
}

test('Real Chromium UI E2E & Responsive Visual Suite (Step UI 3)', async (t) => {
  const browserPath = findBrowserExecutable();
  assert.ok(browserPath, 'Expected Chrome or Edge binary installed for headless E2E');

  const env = loadEnvMap();
  const loginEmail = env.SEED_ROOT_EMAIL || env.SEED_ADMIN_EMAIL || '';
  const loginPassword = env.SEED_ROOT_PASSWORD || env.SEED_ADMIN_PASSWORD || '';
  assert.ok(
    loginEmail && loginPassword,
    'SEED_ROOT_EMAIL/SEED_ROOT_PASSWORD (or SEED_ADMIN_*) must be configured in env to run E2E UI suite'
  );

  let baseUrl = process.env.TEST_BASE_URL || '';
  let nextProc = null;
  const nextStderr = [];

  if (!baseUrl) {
    const appPort = await getFreePort();
    baseUrl = `http://127.0.0.1:${appPort}`;
    const nextCli = path.join(ROOT_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');
    nextProc = spawn(process.execPath, [nextCli, 'dev', '-p', String(appPort), '-H', '127.0.0.1'], {
      cwd: ROOT_DIR,
      env: { ...env, PORT: String(appPort), HOSTNAME: '127.0.0.1' },
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    nextProc.stderr?.on('data', (chunk) => {
      if (nextStderr.length < 40) nextStderr.push(String(chunk));
    });
    t.after(() => killProcessTree(nextProc));
    await waitForHttpReady(`${baseUrl}/api/health`, 90_000);
  }

  const cdpPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-admin-e2e-'));
  const chromeProc = spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1440,900',
      'about:blank',
    ],
    {
      stdio: 'ignore',
      windowsHide: true,
    }
  );
  t.after(() => {
    killProcessTree(chromeProc);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore locked temp cleanup errors on Windows
    }
  });

  await waitForHttpReady(`http://127.0.0.1:${cdpPort}/json/version`, 20_000);
  const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const pageTarget = targets.find((item) => item.type === 'page') ?? targets[0];
  assert.ok(pageTarget?.webSocketDebuggerUrl, 'Missing CDP page WebSocket target');

  const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  t.after(() => cdp.close());
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('DOM.enable');

  const pageErrors = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    const text =
      params?.exceptionDetails?.exception?.description ||
      params?.exceptionDetails?.text ||
      'Uncaught exception';
    pageErrors.push(text);
  });
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params?.type === 'error') {
      const argsText = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      if (argsText) pageErrors.push(`console.error: ${argsText}`);
    }
  });

  const assertNoOverflow = async (label) => {
    const metrics = await cdp.eval(`(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth
    }))()`);
    assert.ok(
      metrics.scrollWidth <= metrics.innerWidth + 2,
      `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.innerWidth})`
    );
  };

  // 1. Login page & UI authentication flow
  await cdp.setViewport(1440, 900, false);
  try {
    await cdp.goto(`${baseUrl}/login`, 'form input[type="password"]');
  } catch (err) {
    throw new Error(
      `${err.message} | pageErrors=${JSON.stringify(pageErrors)} | nextStderr=${JSON.stringify(nextStderr.slice(-10))}`
    );
  }
  await assertNoOverflow('Login desktop 1440');

  await cdp.eval(`(() => {
    const setReactInput = (el, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const emailInput = document.querySelector('input[type="email"], input[type="text"]');
    const passInput = document.querySelector('input[type="password"]');
    setReactInput(emailInput, ${JSON.stringify(loginEmail)});
    setReactInput(passInput, ${JSON.stringify(loginPassword)});
    const form = passInput.closest('form');
    if (form) form.requestSubmit();
  })()`);

  const loggedIn = await cdp.waitFor(
    `window.location.pathname === '/' && !document.querySelector('form input[type="password"]')`,
    60_000
  );
  if (!loggedIn) {
    const diag = await cdp.eval(`(() => ({
      pathname: window.location.pathname,
      error: document.querySelector('form p.text-rose-500')?.innerText || null,
      snippet: (document.body.innerText || '').slice(0, 220)
    }))()`);
    assert.fail(`Expected UI login form to authenticate and load dashboard /: ${JSON.stringify(diag)}`);
  }

  // 2. Dashboard responsive checks across 1440px, 820px, 375px
  await assertNoOverflow('Dashboard 1440');
  await cdp.setViewport(820, 1180, true);
  await cdp.waitFor('document.body.innerText.length > 0');
  await assertNoOverflow('Dashboard tablet 820');
  await cdp.setViewport(375, 812, true);
  await assertNoOverflow('Dashboard mobile 375');
  await cdp.setViewport(1440, 900, false);

  // 3. POS Touch View: barcode/SKU scan input, Hold Order & Split Payment UI
  await cdp.goto(`${baseUrl}/pos`, 'input');
  const posReady = await cdp.waitFor(
    `Boolean(Array.from(document.querySelectorAll('button')).find((b) => /Split Pay|Tách thanh toán/i.test(b.innerText)))`,
    20_000
  );
  assert.equal(posReady, true, 'POS should render Split Payment button');
  await assertNoOverflow('POS desktop 1440');

  // Click first available in-stock product card + verify cart updates, then Hold Order & Resume
  const addedProduct = await cdp.eval(`(() => {
    const cards = Array.from(document.querySelectorAll('button:not([disabled])')).filter((b) =>
      b.querySelector('h3') && b.innerText.includes('×') === false && /\\d/.test(b.innerText)
    );
    if (cards.length > 0) {
      cards[0].click();
      return true;
    }
    return false;
  })()`);

  if (addedProduct) {
    const cartUpdated = await cdp.waitFor(
      `Boolean(Array.from(document.querySelectorAll('button')).find((b) => /Hold Order|Lưu tạm đơn/i.test(b.innerText) && !b.disabled))`,
      5_000
    );
    assert.equal(cartUpdated, true, 'Adding POS product should enable Hold Order button');

    await cdp.eval(`(() => {
      const holdBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Hold Order|Lưu tạm đơn/i.test(b.innerText) && !b.disabled
      );
      if (holdBtn) holdBtn.click();
    })()`);

    const heldChipVisible = await cdp.waitFor(
      `document.body.innerText.includes('Held Orders') || document.body.innerText.includes('Đơn lưu tạm')`,
      5_000
    );
    assert.equal(heldChipVisible, true, 'Holding POS order should render held orders strip');

    // Resume held order cleanly & clean up localStorage after verification
    await cdp.eval(`(() => {
      const chips = Array.from(document.querySelectorAll('button')).filter((b) =>
        /SP|items/.test(b.innerText) && /\\(/.test(b.innerText)
      );
      if (chips.length > 0) chips[0].click();
      window.localStorage.removeItem('tm-admin-pos-held-orders-v1');
    })()`);
  }

  // Switch to Split Payment & verify 3 tender inputs appear
  await cdp.eval(`(() => {
    const splitBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      /Split Pay|Tách thanh toán/i.test(b.innerText)
    );
    if (splitBtn) splitBtn.click();
  })()`);
  const splitPanelOk = await cdp.waitFor(
    `(document.body.innerText.includes('Remaining') || document.body.innerText.includes('Còn thiếu') || document.body.innerText.includes('Tiền thừa') || document.body.innerText.includes('Change'))`,
    5_000
  );
  assert.equal(splitPanelOk, true, 'Split payment should reveal tender allocation breakdown');

  // Verify POS mobile sticky bar & zero overflow
  await cdp.setViewport(375, 812, true);
  await assertNoOverflow('POS mobile 375');
  await cdp.setViewport(1440, 900, false);

  // 4. Orders: Saved Views + Server Pagination + Kanban mode toggle
  await cdp.goto(`${baseUrl}/orders`, 'button');
  const ordersToolbarReady = await cdp.waitFor(
    `Boolean(document.querySelector('button[aria-label="Kanban"]'))`,
    20_000
  );
  assert.equal(ordersToolbarReady, true, 'Orders view should expose Kanban toggle button');

  await cdp.eval(`document.querySelector('button[aria-label="Kanban"]').click()`);
  const ordersKanbanReady = await cdp.waitFor(
    `Boolean(document.querySelector('section[aria-label]'))`,
    8_000
  );
  assert.equal(ordersKanbanReady, true, 'Orders Kanban columns should render');
  await assertNoOverflow('Orders Kanban desktop 1440');

  // Verify Saved Views custom preset persists across reload on /orders
  await cdp.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) =>
      /Save view|Lưu view/i.test(b.innerText)
    );
    if (btn) btn.click();
  })()`);
  const svFormReady = await cdp.waitFor(
    `Boolean(document.querySelector('#saved-view-form-orders input'))`,
    5_000
  );
  assert.equal(svFormReady, true, 'Saved Views modal should open on /orders');
  await cdp.eval(`(() => {
    const input = document.querySelector('#saved-view-form-orders input');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'E2E Saved Preset');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('#saved-view-form-orders').requestSubmit();
  })()`);
  const svAdded = await cdp.waitFor(
    `document.body.innerText.includes('E2E Saved Preset')`,
    5_000
  );
  assert.equal(svAdded, true, 'Saved view preset pill should render after saving');
  await cdp.goto(`${baseUrl}/orders`, 'button');
  const svPersisted = await cdp.waitFor(
    `document.body.innerText.includes('E2E Saved Preset')`,
    15_000
  );
  assert.equal(svPersisted, true, 'Saved view preset should persist in localStorage after reload');
  await cdp.eval(`(() => {
    const delBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      (b.getAttribute('aria-label') || '').includes('E2E Saved Preset')
    );
    if (delBtn) delBtn.click();
    window.localStorage.removeItem('tm-admin-saved-views-v1:orders');
  })()`);

  await cdp.setViewport(375, 812, true);
  await assertNoOverflow('Orders Kanban mobile 375');
  await cdp.setViewport(1440, 900, false);

  // 5. Quotations & Posts Kanban toggles + Settings Diagnostics
  for (const route of ['/quotations', '/posts']) {
    await cdp.goto(`${baseUrl}${route}`, 'button');
    const hasKanban = await cdp.waitFor(
      `Boolean(document.querySelector('button[aria-label="Kanban"]'))`,
      20_000
    );
    assert.equal(hasKanban, true, `${route} should render Kanban mode toggle`);
    await cdp.eval(`document.querySelector('button[aria-label="Kanban"]').click()`);
    const colsRendered = await cdp.waitFor(`Boolean(document.querySelector('section[aria-label]'))`, 5_000);
    assert.equal(colsRendered, true, `${route} Kanban columns should render`);
    await assertNoOverflow(`${route} Kanban desktop 1440`);
  }

  await cdp.goto(`${baseUrl}/settings`, 'button');
  await cdp.waitFor(`document.body.innerText.length > 50`, 15_000);
  await assertNoOverflow('Settings desktop 1440');

  assert.equal(
    pageErrors.length,
    0,
    `Unexpected browser Runtime exceptions: ${pageErrors.join(' | ')}`
  );
});
