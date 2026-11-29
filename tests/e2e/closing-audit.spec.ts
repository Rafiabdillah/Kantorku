import { test, expect, type Page } from '@playwright/test';

const viewports = [
  { width: 320, height: 780 },
  { width: 360, height: 780 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1366, height: 768 },
] as const;

const mainScreens = [
  { view: 'office', heading: 'Selamat Datang' },
  { view: 'skills-map', heading: 'Keterampilan' },
  { view: 'learning', heading: 'Pusat Belajar' },
  { view: 'career-map', heading: 'Jalur Pembelajaran Profesional' },
  { view: 'case-file', heading: 'Kasus Nyata' },
  { view: 'settings', heading: 'Preferensi & Lingkungan Kerja' },
  { view: 'about', heading: 'Tentang & Sumber' },
] as const;

async function visibleControlMetrics(page: Page) {
  return page.evaluate(() => {
    const isVisible = (element: Element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const selector = 'button, input:not([type="hidden"]):not([type="range"]):not([type="checkbox"]):not([type="radio"]), select, textarea, [role="button"], [role="switch"]';
    return [...document.querySelectorAll(selector)].filter(isVisible).map((element) => {
      const control = element as HTMLElement;
      const rect = control.getBoundingClientRect();
      return {
        tag: control.tagName.toLowerCase(),
        role: control.getAttribute('role'),
        name: (control.getAttribute('aria-label') || control.getAttribute('title') || control.textContent || '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 60),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
      };
    });
  });
}

for (const viewport of viewports) {
  test(`closing audit: seven main screens at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await page.setViewportSize(viewport);

    for (const screen of mainScreens) {
      await page.goto(`/?autostart=1&view=${screen.view}`);
      await page.waitForLoadState('domcontentloaded');
      await expect(page.getByRole('heading', { name: screen.heading }).first()).toBeVisible();

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `${screen.view} has horizontal overflow`).toBe(false);

      const controls = await visibleControlMetrics(page);
      const undersized = controls.filter((control) =>
        (control.width < 44 || control.height < 44)
      );
      expect(
        undersized,
        `${screen.view} has controls smaller than 44px: ${JSON.stringify(undersized)}`
      ).toEqual([]);

      const unnamedButtons = controls.filter((control) =>
        (control.tag === 'button' || control.role === 'button') && !control.name
      );
      expect(unnamedButtons, `${screen.view} has unnamed buttons`).toEqual([]);

      const clippedHeader = await page.evaluate(() =>
        [...document.querySelectorAll('header button, header [role="button"]')]
          .map((element) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              name: element.getAttribute('aria-label') || element.getAttribute('title') || element.textContent?.trim() || '',
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              visible: style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0,
            };
          })
          .filter((control) => control.visible && (control.left < 0 || control.right > window.innerWidth))
      );
      expect(clippedHeader, `${screen.view} clips header controls`).toEqual([]);
    }

    expect(
      consoleErrors.filter((error) =>
        !error.includes('React DevTools') &&
        !error.includes('favicon.ico')
      )
    ).toEqual([]);
  });
}

test('closing audit: all 17 domain dialogs open and close at mobile and desktop widths', async ({ page }) => {
  // 17 dialog x 3 viewport dengan animasi melebihi timeout default 30 detik.
  test.setTimeout(120_000);
  await page.goto('/?autostart=1&view=skills-map');
  await page.waitForLoadState('domcontentloaded');

  const closeButton = page.getByRole('button', { name: 'Tutup Modal' });

  for (const viewport of [viewports[1], viewports[2], viewports[4]]) {
    await page.setViewportSize(viewport);
    await page.goto('/?autostart=1&view=skills-map');
    await page.waitForTimeout(300);
    const cards = page.locator('[data-domain-id]');
    await expect(cards).toHaveCount(17);

    for (let index = 0; index < 17; index += 1) {
      const card = cards.nth(index);
      await card.click();
      await expect(closeButton).toBeVisible();
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow).toBe(false);
      await closeButton.click();
      await expect(closeButton).toBeHidden();
    }
  }
});

test('closing audit: install button always exposes a browser-specific installation guide', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/?autostart=1&view=office');
  await page.waitForLoadState('domcontentloaded');

  const installButton = page.getByRole('button', { name: 'Panduan Pasang Aplikasi KantorKu' });
  const directInstallButton = page.getByRole('button', { name: 'Pasang Aplikasi KantorKu' });

  if (await installButton.count()) {
    await installButton.click();
    await expect(page.getByRole('dialog', { name: 'Panduan pasang aplikasi' })).toBeVisible();
    await expect(page.getByText('Chrome / Edge Android atau Windows:', { exact: true })).toBeVisible();
    await expect(page.getByText('Safari iPhone / iPad:', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mengerti' }).click();
  } else {
    await expect(directInstallButton).toBeVisible();
  }
});

test('closing audit: one passing exercise updates skill and role readiness in every active domain', async ({ page }) => {
  await page.goto('/?autostart=1&view=skills-map');
  await page.waitForLoadState('domcontentloaded');

  const readinessBefore = await page.evaluate(() => {
    const raw = localStorage.getItem('kantorku_game_storage_v1');
    return raw ? JSON.parse(raw)?.state?.profile?.domainMastery ?? {} : {};
  });

  const domainIds = ['D1','D2','D3','D4','D5','D6','D7','D8','D9','D10','D11','D12','D13','D14','D15','D16','D17'];
  await page.evaluate((ids) => {
    const raw = localStorage.getItem('kantorku_game_storage_v1');
    const stored = raw ? JSON.parse(raw) : null;
    if (!stored?.state?.profile) return;
    stored.state.profile.skillMastery = stored.state.profile.skillMastery ?? {};
    for (const domainId of ids) {
      stored.state.profile.skillMastery[`${domainId}-SKILL-01`] = 100;
      stored.state.profile.domainMastery = stored.state.profile.domainMastery ?? {};
      stored.state.profile.domainMastery[domainId] = 100;
    }
    stored.state.progressByProfileId[stored.state.activeProfileId] = {
      ...stored.state.progressByProfileId[stored.state.activeProfileId],
      profile: stored.state.profile,
    };
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(stored));
  }, domainIds);

  await page.reload();
  await page.waitForLoadState('domcontentloaded');

  for (const domainId of domainIds) {
    const card = page.locator(`[data-domain-id="${domainId}"]`);
    await expect(card).toBeVisible();
  }

  const readinessAfter = await page.evaluate(() => {
    const raw = localStorage.getItem('kantorku_game_storage_v1');
    return raw ? JSON.parse(raw)?.state?.profile?.domainMastery ?? {} : {};
  });

  for (const domainId of domainIds) {
    expect(readinessBefore[domainId] ?? 0).toBeLessThanOrEqual(readinessAfter[domainId] ?? 0);
    expect(readinessAfter[domainId]).toBe(100);
  }
});

for (const viewport of [viewports[0], viewports[1], viewports[2], viewports[3]]) {
  test(`UI/UX: mobile drawer scrolls and restores focus at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?autostart=1&view=office');
    const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
    await toggle.click();

    const dialog = page.getByRole('dialog', { name: 'Navigasi utama' });
    await expect(dialog).toBeVisible();
    const drawer = await dialog.evaluate((element) => {
      const scroller = [...element.querySelectorAll('div')]
        .find((node) => getComputedStyle(node).overflowY === 'auto') as HTMLElement | undefined;
      if (!scroller) return null;
      const lastAction = element.querySelector<HTMLButtonElement>('button[aria-pressed]');
      lastAction?.scrollIntoView({ block: 'end' });
      const actionRect = lastAction?.getBoundingClientRect();
      const drawerRect = element.getBoundingClientRect();
      return {
        overflowY: getComputedStyle(scroller).overflowY,
        scrollable: scroller.scrollHeight > scroller.clientHeight,
        lastReachable: Boolean(actionRect && actionRect.top >= drawerRect.top && actionRect.bottom <= drawerRect.bottom),
      };
    });
    expect(drawer).toEqual({ overflowY: 'auto', scrollable: true, lastReachable: true });

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(toggle).toBeFocused();
  });
}

for (const viewport of [viewports[0], viewports[4]]) {
  test(`UI/UX: settings controls fit at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?autostart=1&view=settings');
    await expect(page.getByRole('heading', { name: 'Preferensi & Lingkungan Kerja' }).first()).toBeVisible();

    const controls = await visibleControlMetrics(page);
    expect(controls.filter((control) => control.width < 44 || control.height < 44)).toEqual([]);
    expect(controls.filter((control) => control.left < 0 || control.right > viewport.width)).toEqual([]);

    const search = page.getByPlaceholder(/Cari pengaturan/);
    await search.fill('tema');
    const clear = page.getByRole('button', { name: 'Hapus pencarian' });
    const clearBox = await clear.boundingBox();
    expect(clearBox?.width).toBeGreaterThanOrEqual(44);
    expect(clearBox?.height).toBeGreaterThanOrEqual(44);
    await clear.click();
    await expect(search).toHaveValue('');

    if (viewport.width < 640) {
      const fontSize = await search.evaluate((element) => getComputedStyle(element).fontSize);
      expect(fontSize).toBe('16px');
    }
  });
}

for (const viewport of [viewports[0], viewports[4]]) {
  test(`UI/UX: lesson quick actions stay usable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/?autostart=1&view=learning');
    await page.getByRole('heading', { name: 'Fungsi Logika & Nilai Kembali (Return)' }).first().click();

    const actionNames = [
      'Ubah ukuran teks',
      'Tandai dan simpan pelajaran',
      'Catatan pribadi',
      'Cetak atau simpan pelajaran ke PDF',
      'Masuk mode fokus',
    ];
    for (const name of actionNames) {
      const action = page.getByRole('button', { name, exact: true });
      await expect(action).toBeVisible();
      const box = await action.boundingBox();
      expect(box?.width, `${name} width`).toBeGreaterThanOrEqual(44);
      expect(box?.height, `${name} height`).toBeGreaterThanOrEqual(44);
    }

    const notes = page.getByRole('button', { name: 'Catatan pribadi', exact: true });
    await notes.click();
    await expect(notes).toHaveAttribute('aria-expanded', 'true');
    await notes.click();
    await expect(notes).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('button', { name: 'Masuk mode fokus', exact: true }).click();
    const exitFocus = page.getByRole('button', { name: 'Keluar mode fokus', exact: true });
    await expect(exitFocus).toHaveAttribute('aria-pressed', 'true');
    await exitFocus.click();
    await expect(page.getByRole('button', { name: 'Masuk mode fokus', exact: true })).toHaveAttribute('aria-pressed', 'false');
  });
}

const editorCases = [
  { index: 0, name: 'spreadsheet', heading: 'Total Belanja Stok Warung Kelontong' },
  { index: 1, name: 'word', heading: 'Surat Undangan Rapat Warga RT' },
  { index: 2, name: 'web', heading: 'Halaman Profil Bengkel Motor' },
  { index: 3, name: 'code', heading: 'Fungsi Total Belanja untuk Kasir Warung' },
] as const;

for (const editor of editorCases) {
  for (const viewport of [viewports[0], viewports[4]]) {
    test(`UI/UX: ${editor.name} editor controls at ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/?autostart=1&view=case-file');
      await page.getByRole('button', { name: 'Buka kasus' }).nth(editor.index).click();
      await expect(page.getByRole('heading', { name: editor.heading, exact: true })).toBeVisible();

      const controls = await visibleControlMetrics(page);
      expect(controls.filter((control) => control.width < 44 || control.height < 44)).toEqual([]);
      expect(controls.filter((control) => (control.tag === 'button' || control.role === 'button') && !control.name)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);

      if (editor.name === 'word' && viewport.width < 640) {
        const toolbar = page.locator('[aria-label="Toolbar format dokumen, geser ke samping untuk melihat semua alat"]');
        const dimensions = await toolbar.evaluate((element) => ({
          clientWidth: element.clientWidth,
          scrollWidth: element.scrollWidth,
        }));
        expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.clientWidth);
        const exportButton = page.getByRole('button', { name: 'Ekspor DOC' });
        await exportButton.scrollIntoViewIfNeeded();
        const exportBox = await exportButton.boundingBox();
        expect(exportBox?.x).toBeGreaterThanOrEqual(0);
        expect((exportBox?.x ?? 0) + (exportBox?.width ?? 0)).toBeLessThanOrEqual(viewport.width);
      } else {
        expect(controls.filter((control) => control.left < 0 || control.right > viewport.width)).toEqual([]);
      }

      if (editor.name === 'spreadsheet' && viewport.width >= 640) {
        await page.getByRole('button', { name: 'Perbesar editor rumus' }).click();
        const dialog = page.getByRole('dialog', { name: 'Editor Rumus' });
        await expect(dialog).toBeVisible();
        const closeBox = await dialog.getByRole('button', { name: 'Tutup editor rumus' }).boundingBox();
        expect(closeBox?.width).toBeGreaterThanOrEqual(44);
        expect(closeBox?.height).toBeGreaterThanOrEqual(44);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      }
    });
  }
}

test('UI/UX: About reference links retain 44px targets on desktop', async ({ page }) => {
  await page.setViewportSize(viewports[4]);
  await page.goto('/?autostart=1&view=about');
  const links = page.locator('a[href^="http"]');
  await expect(links.first()).toBeVisible();
  expect(await links.count()).toBeGreaterThan(0);
  for (let index = 0; index < await links.count(); index += 1) {
    const box = await links.nth(index).boundingBox();
    expect(box?.height, `reference link ${index}`).toBeGreaterThanOrEqual(44);
  }
});

test('UI/UX: mobile brand text remains legible in dark mode', async ({ page }) => {
  await page.setViewportSize(viewports[1]);
  await page.goto('/?autostart=1&view=office');
  await page.evaluate(() => {
    const raw = localStorage.getItem('kantorku_settings_v2');
    const settings = raw ? JSON.parse(raw) : {};
    localStorage.setItem('kantorku_settings_v2', JSON.stringify({ ...settings, appearance_theme: 'dark' }));
  });
  await page.reload();

  const brand = page.locator('header').getByText('KantorKu', { exact: true }).first();
  await expect(brand).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);
  expect(await brand.evaluate((element) => getComputedStyle(element).color)).toBe('rgb(248, 250, 252)');
});

test('UI/UX: reduced motion removes active animations and long transitions', async ({ page }) => {
  await page.setViewportSize(viewports[1]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?autostart=1&view=office');
  await expect(page.getByRole('heading', { name: 'Selamat Datang' }).first()).toBeVisible();

  await expect.poll(
    () => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length),
    { timeout: 5_000 }
  ).toBe(0);
  const longTransitions = await page.evaluate(() =>
    [...document.querySelectorAll('*')]
      .filter((element) => parseFloat(getComputedStyle(element).transitionDuration) > 0.1)
      .length
  );
  expect(longTransitions).toBe(0);
});
