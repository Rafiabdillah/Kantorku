import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { canRegisterServiceWorker } from '../../src/components/pwa/serviceWorker';

const appUrl = (relative = '') => new URL(relative, process.env.PWA_BASE_URL || 'http://127.0.0.1:4173/').href;

async function openApp(page: Page, relative = '?autostart=1&view=office') {
  await page.goto(appUrl(relative), { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#root > *').first()).toBeVisible();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), undefined, { timeout: 30000 });
}

async function waitForPrecache(page: Page) {
  await page.waitForFunction(async () => {
    const names = await caches.keys();
    const entries = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return entries.some((cacheEntries) => cacheEntries.some((request) => request.url.endsWith('/index.html')));
  }, undefined, { timeout: 30000 });
}

test.describe('PWA update, offline, and CSP audit', () => {
  test('keeps an updated worker waiting and reloads only after explicit acceptance', async ({ page, context }) => {
    await openApp(page);
    await waitForPrecache(page);

    const workerUrl = appUrl('sw.js');
    const updateUrl = `${workerUrl}?audit-update=1`;
    const source = await (await page.request.get(workerUrl)).text();
    expect(source).toContain('SKIP_WAITING');
    expect(source.match(/self\.skipWaiting\(\)/g)).toHaveLength(1);
    expect(source).toMatch(/message[\s\S]*SKIP_WAITING[\s\S]*self\.skipWaiting\(\)/);

    let serveUpdate = true;
    await context.route('**/sw.js*', async (route) => {
      if (!serveUpdate) {
        await route.continue();
        return;
      }
      serveUpdate = false;
      await route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        headers: { 'Cache-Control': 'no-store' },
        body: `${source}\n// audit-task-78 explicit update\n`,
      });
    });
    await page.evaluate(async (url) => navigator.serviceWorker.register(url), updateUrl);

    const prompt = page.getByTestId('pwa-update-prompt');
    await expect(prompt).toBeVisible({ timeout: 30000 });
    await expect(prompt.getByRole('button', { name: 'Perbarui sekarang' })).toBeEnabled();

    const waitingState = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return {
        hasWaiting: registration.waiting?.state === 'installed',
        controller: Boolean(navigator.serviceWorker.controller),
      };
    });
    expect(waitingState).toEqual({ hasWaiting: true, controller: true });

    // A waiting/active transition alone must never navigate the current page.
    await page.evaluate(() => {
      (window as unknown as { __auditNoReload: boolean }).__auditNoReload = true;
      sessionStorage.setItem('audit-update-accepted', 'pending');
    });
    await page.waitForTimeout(750);
    expect(await page.evaluate(() => (window as unknown as { __auditNoReload?: boolean }).__auditNoReload)).toBe(true);

    const navigation = page.waitForEvent('framenavigated');
    await prompt.getByRole('button', { name: 'Perbarui sekarang' }).click();
    await navigation;
    await expect(page.locator('#root > *').first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('audit-update-accepted'))).toBe('pending');
    await expect.poll(() => page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active === navigator.serviceWorker.controller
        && registration.active?.scriptURL === navigator.serviceWorker.controller?.scriptURL;
    })).toBe(true);
    const activeScript = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL);
    expect(activeScript).toBe(updateUrl);
  });

  test('applies a cross-tab activation only after the stale tab explicitly accepts', async ({ page, context }) => {
    await openApp(page);
    await waitForPrecache(page);
    // Open every tab before the update so neither tab's normal registration
    // can compete with the synthetic versioned-worker update below.
    const secondPage = await context.newPage();
    await openApp(secondPage);

    const workerUrl = appUrl('sw.js');
    const updateUrl = `${workerUrl}?audit-cross-tab=1`;
    const source = await (await page.request.get(workerUrl)).text();
    await context.route('**/sw.js*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        headers: { 'Cache-Control': 'no-store' },
        body: `${source}\n// audit-task-78 cross-tab update\n`,
      });
    });
    await page.evaluate(async (url) => navigator.serviceWorker.register(url), updateUrl);
    const firstPrompt = page.getByTestId('pwa-update-prompt');
    await expect(firstPrompt).toBeVisible({ timeout: 30000 });

    const secondPrompt = secondPage.getByTestId('pwa-update-prompt');
    await expect(secondPrompt).toBeVisible({ timeout: 30000 });

    await page.evaluate(() => {
      (window as unknown as { __auditCrossTabNoReload: boolean }).__auditCrossTabNoReload = true;
    });
    await secondPage.evaluate(() => {
      (window as unknown as { __auditCrossTabNoReload: boolean }).__auditCrossTabNoReload = true;
    });
    // Simulate acceptance in another tab without using its prompt, so neither
    // tab reloads as part of the test setup.
    await secondPage.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
    });

    // Both tabs receive the new controller but must not reload or apply it
    // until the first tab's own visible prompt is accepted.
    await expect(firstPrompt).toBeVisible();
    await expect(secondPrompt).toBeVisible();
    for (const candidate of [page, secondPage]) {
      await expect.poll(() => candidate.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        return registration.waiting === null && registration.active === navigator.serviceWorker.controller;
      })).toBe(true);
      expect(await candidate.evaluate(() =>
        (window as unknown as { __auditCrossTabNoReload?: boolean }).__auditCrossTabNoReload
      )).toBe(true);
    }
    await page.evaluate(() => sessionStorage.setItem('audit-cross-tab-accepted', 'pending'));

    const firstNavigation = page.waitForEvent('framenavigated');
    await firstPrompt.getByRole('button', { name: 'Perbarui sekarang' }).click();
    await firstNavigation;
    await expect(page.locator('#root > *').first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('audit-cross-tab-accepted'))).toBe('pending');
  });

  test('registers at the configured base and precaches the manifest and SQL WASM', async ({ page }) => {
    await openApp(page);
    await waitForPrecache(page);

    const registration = await page.evaluate(async () => {
      const current = await navigator.serviceWorker.ready;
      const names = await caches.keys();
      const entries = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
      return {
        scriptUrl: current.active?.scriptURL,
        scope: current.scope,
        cachedUrls: entries.flat().map((request) => request.url),
      };
    });

    expect(registration.scriptUrl).toBe(appUrl('sw.js'));
    expect(registration.scope).toBe(new URL('.', appUrl()).href);
    expect(registration.cachedUrls.some((url) =>
      new URL(url).pathname === new URL(appUrl('manifest.webmanifest')).pathname
    )).toBe(true);
    expect(registration.cachedUrls.some((url) => url.endsWith('.wasm'))).toBe(true);
  });

  test('reloads and navigates to a lazy view while offline', async ({ page, context }) => {
    await openApp(page);
    await waitForPrecache(page);
    await context.setOffline(true);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Denah Interaktif Kantor')).toBeVisible();

    await page.goto(appUrl('?autostart=1&view=learning'), { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Pusat Belajar').first()).toBeVisible();
  });

  test('CSP allows the Blob-worker code runner and sandboxed inline preview without violations', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(event.violatedDirective);
      });
    });
    await openApp(page);

    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain('blob:');
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain('ws: wss:');

    const workerResult = await page.evaluate(async () => {
      const source = `
        const factory = new Function('return function solution(value) { return value * 2; };');
        const solution = factory();
        self.onmessage = (event) => self.postMessage(solution(event.data));
      `;
      const url = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }));
      let worker: Worker | undefined;
      try {
        worker = new Worker(url);
        const activeWorker = worker;
        return await new Promise<number>((resolve, reject) => {
          activeWorker.onmessage = (event) => resolve(event.data);
          activeWorker.onerror = (event) => reject(new Error(event.message));
          activeWorker.postMessage(21);
        });
      } finally {
        worker?.terminate();
        URL.revokeObjectURL(url);
      }
    });
    expect(workerResult).toBe(42);

    await page.evaluate(() => {
      const frame = document.createElement('iframe');
      frame.sandbox.add('allow-scripts');
      frame.setAttribute('data-audit-preview', 'true');
      frame.srcdoc = '<!doctype html><body><script>document.body.dataset.ready = "yes";</script></body>';
      document.body.append(frame);
    });
    const previewBody = page.frameLocator('iframe[data-audit-preview="true"]').locator('body');
    await expect(previewBody).toHaveAttribute('data-ready', 'yes');
    expect(await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations)).toEqual([]);
  });
});

test('service worker registration is disabled for Electron and file contexts', () => {
  expect(canRegisterServiceWorker('http:', 'Mozilla/5.0')).toBe(true);
  expect(canRegisterServiceWorker('https:', 'Mozilla/5.0')).toBe(true);
  expect(canRegisterServiceWorker('file:', 'Mozilla/5.0')).toBe(false);
  expect(canRegisterServiceWorker('http:', 'Mozilla/5.0 Electron/38.0.0')).toBe(false);
  expect(canRegisterServiceWorker('https:', 'KantorKu Electron/38.0.0')).toBe(false);
});

type ElectronHarness = {
  options: Record<string, unknown>;
  loadedFile: string;
  openHandler: (details: { url: string }) => { action: string };
  navigationHandlers: Map<string, (event: { preventDefault: () => void }, url: string) => void>;
  openedExternally: string[];
  permissionRequestHandler: (_contents: unknown, _permission: string, callback: (allowed: boolean) => void) => void;
  permissionCheckHandler: (_contents: unknown, permission: string) => boolean;
};

async function loadElectronMain(): Promise<ElectronHarness> {
  const projectRoot = path.resolve('.');
  const nodeRequire = createRequire(import.meta.url);
  const navigationHandlers = new Map();
  const openedExternally: string[] = [];
  let options: Record<string, unknown> = {};
  let loadedFile = '';
  let openHandler: ElectronHarness['openHandler'] = () => ({ action: 'allow' });
  let permissionRequestHandler: ElectronHarness['permissionRequestHandler'] = () => {};
  let permissionCheckHandler: ElectronHarness['permissionCheckHandler'] = () => false;

  class FakeBrowserWindow {
    webContents = {
      setWindowOpenHandler(handler: ElectronHarness['openHandler']) { openHandler = handler; },
      on(event: string, handler: ElectronHarness['navigationHandlers'] extends Map<string, infer H> ? H : never) {
        navigationHandlers.set(event, handler);
      },
    };
    constructor(windowOptions: Record<string, unknown>) { options = windowOptions; }
    loadFile(file: string) { loadedFile = file; }
    static getAllWindows() { return []; }
  }

  const electron = {
    app: {
      whenReady: () => Promise.resolve(),
      on() {},
      quit() {},
    },
    BrowserWindow: FakeBrowserWindow,
    shell: {
      openExternal: async (url: string) => { openedExternally.push(url); },
    },
    session: {
      defaultSession: {
        setPermissionRequestHandler(handler: ElectronHarness['permissionRequestHandler']) {
          permissionRequestHandler = handler;
        },
        setPermissionCheckHandler(handler: ElectronHarness['permissionCheckHandler']) {
          permissionCheckHandler = handler;
        },
      },
    },
  };

  vm.runInNewContext(readFileSync(path.join(projectRoot, 'electron-main.cjs'), 'utf8'), {
    require: (id: string) => {
      if (id === 'electron') return electron;
      if (id === 'path' || id === 'url') return nodeRequire(id);
      throw new Error(`Unexpected require: ${id}`);
    },
    __dirname: projectRoot,
    process: { platform: process.platform },
    URL,
    console,
  });
  await new Promise<void>((resolve) => setImmediate(resolve));

  return {
    options,
    loadedFile,
    openHandler,
    navigationHandlers,
    openedExternally,
    permissionRequestHandler,
    permissionCheckHandler,
  };
}

test('Electron uses the packaged icon, isolates navigation, and grants only clipboard permissions', async () => {
  const desktop = await loadElectronMain();
  const projectRoot = path.resolve('.');
  const indexPath = path.join(projectRoot, 'dist', 'index.html');
  const indexUrl = pathToFileURL(indexPath).href;

  expect(desktop.options.icon).toBe(path.join(projectRoot, 'dist', 'pwa-512x512.png'));
  expect(desktop.loadedFile).toBe(indexPath);
  expect(desktop.options.webPreferences).toMatchObject({
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  });

  for (const url of ['javascript:alert(1)', 'file:///tmp/payload.html', 'data:text/html,payload', 'blob:https://kantorku.test/id', 'mailto:test@example.com', 'not a url']) {
    expect(desktop.openHandler({ url }), url).toEqual({ action: 'deny' });
  }
  expect(desktop.openedExternally).toEqual([]);
  for (const url of ['https://example.com', 'http://example.com']) {
    expect(desktop.openHandler({ url })).toEqual({ action: 'deny' });
  }
  expect(desktop.openedExternally).toEqual(['https://example.com', 'http://example.com']);

  const allowedUrls = [
    indexUrl,
    pathToFileURL(path.join(projectRoot, 'dist', 'assets', 'app.js')).href,
  ];
  for (const url of allowedUrls) {
    for (const eventName of ['will-navigate', 'will-redirect']) {
      let prevented = false;
      desktop.navigationHandlers.get(eventName)?.({ preventDefault: () => { prevented = true; } }, url);
      expect(prevented, `${eventName}: ${url}`).toBe(false);
    }
  }

  for (const url of ['https://example.com/path', 'http://localhost:3000/preview']) {
    let navigationPrevented = false;
    desktop.navigationHandlers.get('will-navigate')?.({ preventDefault: () => { navigationPrevented = true; } }, url);
    expect(navigationPrevented, `will-navigate: ${url}`).toBe(true);
    let redirectPrevented = false;
    desktop.navigationHandlers.get('will-redirect')?.({ preventDefault: () => { redirectPrevented = true; } }, url);
    expect(redirectPrevented, `will-redirect: ${url}`).toBe(true);
  }
  expect(desktop.openedExternally).toEqual([
    'https://example.com',
    'http://example.com',
    'https://example.com/path',
    'http://localhost:3000/preview',
  ]);

  const deniedUrls = [
    pathToFileURL(path.join(projectRoot, 'public', 'icon.svg')).href,
    pathToFileURL(path.join(projectRoot, 'dist', '..', 'public', 'icon.svg')).href,
    pathToFileURL(path.join(projectRoot, 'dist-other', 'payload.html')).href,
    'javascript:alert(1)',
    'data:text/html,payload',
    'blob:https://kantorku.test/id',
    'mailto:test@example.com',
  ];
  for (const url of deniedUrls) {
    for (const eventName of ['will-navigate', 'will-redirect']) {
      let prevented = false;
      desktop.navigationHandlers.get(eventName)?.({ preventDefault: () => { prevented = true; } }, url);
      expect(prevented, `${eventName}: ${url}`).toBe(true);
    }
  }

  expect(desktop.openedExternally).toHaveLength(4);
  for (const permission of ['camera', 'microphone', 'geolocation', 'notifications']) {
    let requestDecision: boolean | undefined;
    desktop.permissionRequestHandler({}, permission, (allowed) => { requestDecision = allowed; });
    expect(requestDecision, permission).toBe(false);
    expect(desktop.permissionCheckHandler({}, permission), permission).toBe(false);
  }
  for (const permission of ['clipboard-read', 'clipboard-sanitized-write']) {
    let requestDecision: boolean | undefined;
    desktop.permissionRequestHandler({}, permission, (allowed) => { requestDecision = allowed; });
    expect(requestDecision, permission).toBe(true);
    expect(desktop.permissionCheckHandler({}, permission), permission).toBe(true);
  }
});
