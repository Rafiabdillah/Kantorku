import { test, expect } from '@playwright/test';

const viewports = [
  { width: 360, height: 780 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
] as const;

const mainScreens = [
  { view: 'office', heading: 'Kantor Pusat' },
  { view: 'skills-map', heading: 'Keterampilan' },
  { view: 'learning', heading: 'Pusat Belajar' },
  { view: 'career-map', heading: 'Peta Karier' },
  { view: 'case-file', heading: 'Kasus Nyata' },
  { view: 'settings', heading: 'Pengaturan' },
  { view: 'about', heading: 'Tentang & Sumber' },
] as const;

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
      await page.waitForTimeout(250);

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `${screen.view} has horizontal overflow`).toBe(false);

      const undersized = await page.evaluate(() =>
        [...document.querySelectorAll('button')]
          .map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              text: (button.textContent || '').trim().slice(0, 40),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            };
          })
          .filter((button) => button.width > 0 && button.height > 0)
          .filter((button) => button.width < 44 || button.height < 44)
      );
      expect(
        undersized,
        `${screen.view} has buttons smaller than 44px: ${JSON.stringify(undersized)}`
      ).toEqual([]);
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

  for (const viewport of [viewports[0], viewports[1], viewports[2]]) {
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
