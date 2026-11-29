import { test, expect, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../../src/content/levels';

function watchErrors(page: Page, ignored: string[] = []): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`[PageError]: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (ignored.some((fragment) => text.includes(fragment))) return;
    errors.push(`[ConsoleError]: ${text}`);
  });
  return errors;
}

async function replaceCodeMirror(page: Page, editor: Locator, source: string): Promise<void> {
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(source);
}

async function fillCell(page: Page, address: string, value: string): Promise<void> {
  await page.locator(`td[data-cell="${address}"]`).click();
  const formulaBar = page.getByRole('textbox', { name: 'Formula bar' });
  await formulaBar.fill(value);
  await formulaBar.press('Enter');
}

test.describe('KantorKu sandbox runtime verification', () => {
  test('real browser Worker executes valid code while constructors and network capabilities stay blocked', async ({ page }) => {
    const errors = watchErrors(page);
    const level = LEVELS.find((item) => item.id === 'code-t1-01')!;
    await page.goto('/?autostart=1&view=mission&level=code-t1-01');

    const editor = page.locator('.cm-content').first();
    await expect(editor).toBeVisible();
    const importRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('dynamic-import-egress')) importRequests.push(request.url());
    });
    await replaceCodeMirror(page, editor, 'function sapaKaryawan(nama) { return import("https://example.com/dynamic-import-egress.js"); }');
    await page.getByRole('button', { name: 'Jalankan & Tes' }).click();
    await expect(page.getByText(/Dynamic import tidak diizinkan/)).toBeVisible();
    expect(importRequests).toEqual([]);

    await replaceCodeMirror(page, editor, `
      function sapaKaryawan(nama) {
        const functionConstructor = (function () {}).constructor;
        const asyncConstructor = (async function () {}).constructor;
        const generatorConstructor = (function* () {}).constructor;
        console.log(JSON.stringify([
          typeof Function,
          typeof functionConstructor,
          typeof asyncConstructor,
          typeof generatorConstructor,
          typeof fetch,
          typeof WebSocket,
          typeof navigator.sendBeacon,
          typeof indexedDB,
          typeof localStorage,
        ]));
        return "Halo, " + nama + "! Selamat datang.";
      }
    `);

    await page.getByRole('button', { name: 'Jalankan & Tes' }).click();
    await expect(page.getByText('Hasil Uji Coba (3/3 Lolos):')).toBeVisible();
    await expect(page.getByText('["undefined","undefined","undefined","undefined","undefined","undefined","undefined","undefined","undefined"]', { exact: true }).first()).toBeVisible();
    await expect(editor).toContainText('return "Halo, " + nama');

    await page.getByRole('button', { name: /Kirim & Periksa Jawaban/ }).click();
    await expect(page.getByText('Misi Berhasil Diselesaikan!')).toBeVisible();
    expect(level.testCases).toHaveLength(3);
    expect(errors).toEqual([]);
  });

  test('leaving a mission invalidates a pending validation before rewards are recorded', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?autostart=1&view=mission&level=code-t1-01');
    const editor = page.locator('.cm-content').first();
    await expect(editor).toBeVisible();
    const before = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}').state;
      return { xp: state.profile.xp, coins: state.profile.coins, completed: state.profile.completedLevelIds };
    });
    await replaceCodeMirror(page, editor, `
      function sapaKaryawan(nama) {
        const finishAt = Date.now() + 1200;
        while (Date.now() < finishAt) {}
        return "Halo, " + nama + "! Selamat datang.";
      }
    `);
    await page.getByRole('button', { name: /Kirim & Periksa Jawaban/ }).click();
    await page.getByRole('button', { name: 'Kembali ke Kantor', exact: true }).click();
    await expect(page.getByTestId('task-brief')).toHaveCount(0);
    await page.waitForTimeout(1800);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const after = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}').state;
      return { xp: state.profile.xp, coins: state.profile.coins, completed: state.profile.completedLevelIds };
    });
    expect(after).toEqual(before);
    expect(errors).toEqual([]);
  });

  test('web preview renders HTML but blocks scripts, remote assets, and navigation', async ({ page }) => {
    const errors = watchErrors(page, [
      'Content Security Policy',
      'Refused to load',
      'frame is sandboxed',
      'document is sandboxed',
    ]);
    const completedAuditRequests: string[] = [];
    page.on('requestfinished', (request) => {
      if (request.url().includes('audit-egress') || request.url().includes('audit-navigation')) {
        completedAuditRequests.push(request.url());
      }
    });
    page.on('response', (response) => {
      if (response.url().includes('audit-egress') || response.url().includes('audit-navigation')) {
        completedAuditRequests.push(response.url());
      }
    });
    await page.goto('/?autostart=1&view=mission&level=web-t1-01');

    const editor = page.locator('.cm-content').first();
    await expect(editor).toBeVisible();
    await replaceCodeMirror(page, editor, `
      <header>
        <h1>PT Maju Sejahtera</h1>
        <script>document.body.dataset.previewExecuted = "yes"; fetch("https://example.com/audit-egress");</script>
        <img src="https://example.com/audit-egress.png" alt="Aset terblokir">
        <meta http-equiv="refresh" content="0;url=https://example.com/audit-navigation">
      </header>
      <main><p>Profil usaha digital dan operasional kantor.</p></main>
      <footer><p>&copy; 2026 PT Maju Sejahtera</p></footer>
    `);

    const preview = page.frameLocator('iframe[title="Web Sandbox Preview"]');
    await expect(page.getByText(/Pratinjau statis: JavaScript, aset remote, dan navigasi sengaja diblokir/)).toBeVisible();
    await expect(preview.getByRole('heading', { name: 'PT Maju Sejahtera' })).toBeVisible();
    await expect(preview.locator('body')).not.toHaveAttribute('data-preview-executed', 'yes');
    const previewFrame = page.frames().find((frame) => frame.url() === 'about:srcdoc');
    expect(previewFrame).toBeDefined();
    const previewCsp = await previewFrame!.evaluate(() =>
      document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')
    );
    expect(previewCsp).toContain("script-src 'none'");
    expect(previewCsp).toContain("connect-src 'none'");
    expect(previewCsp).toContain("form-action 'none'");
    expect(previewCsp).not.toContain('navigate-to');
    await page.waitForTimeout(500);
    expect(completedAuditRequests).toEqual([]);

    await replaceCodeMirror(page, editor, '<header><h1>Profil Usaha Final</h1></header><main><p>PT Maju Sejahtera menyediakan solusi digital dan kemitraan UMKM terpercaya.</p></main><footer><p>&copy; 2026</p></footer>');
    await expect(preview.getByRole('heading', { name: 'Profil Usaha Final' })).toBeVisible();
    await page.getByRole('button', { name: /Kirim & Periksa Jawaban/ }).click();
    await expect(page.getByText('Misi Berhasil Diselesaikan!')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Word formatting survives reload and the exported document keeps content and page settings', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?autostart=1&view=mission&level=word-t1-01');

    const editor = page.getByRole('textbox', { name: 'Isi dokumen Word' });
    const documentText = 'Undangan Rapat Koordinasi PT Maju Sejahtera kepada seluruh kepala divisi pada Senin 2 November 2026 pukul 09.00 sampai 11.30 WIB di Ruang Meeting Utama Lantai 2. Mohon hadir tepat waktu.';
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(documentText);
    await page.keyboard.press('Control+A');
    await page.getByRole('button', { name: 'Judul Heading 1' }).click();
    await page.keyboard.press('Control+A');
    await page.getByTitle('Tebal (Bold Ctrl+B)').click();
    await page.getByRole('combobox', { name: 'Jenis huruf' }).selectOption('Georgia');
    await page.getByRole('combobox', { name: 'Spasi baris' }).selectOption('2.0');
    await page.getByRole('combobox', { name: 'Preset margin kertas' }).selectOption('standard_254');
    await page.getByRole('combobox', { name: 'Ukuran kertas' }).selectOption('letter');
    await page.getByRole('combobox', { name: 'Watermark dokumen' }).selectOption('DRAFT');

    await page.reload();
    await expect(editor).toBeVisible();
    await expect(page.locator('.tiptap-doc-wrapper h1')).toHaveText(documentText);
    await expect(page.locator('.tiptap-doc-wrapper h1 strong')).toHaveText(documentText);
    await expect(page.getByRole('combobox', { name: 'Jenis huruf' })).toHaveValue('Georgia');
    await expect(page.getByRole('combobox', { name: 'Spasi baris' })).toHaveValue('2.0');
    await expect(page.getByRole('combobox', { name: 'Preset margin kertas' })).toHaveValue('standard_254');
    await expect(page.getByRole('combobox', { name: 'Ukuran kertas' })).toHaveValue('letter');
    await expect(page.getByRole('combobox', { name: 'Watermark dokumen' })).toHaveValue('DRAFT');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Ekspor DOC' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('dokumen_pt_maju_sejahtera.doc');
    const downloadPath = await download.path();
    expect(downloadPath).not.toBeNull();
    const exported = readFileSync(downloadPath!, 'utf8');
    expect(exported).toContain('size:21.59cm 27.94cm;margin:2.54cm');
    expect(exported).toContain("font-family:'Georgia';line-height:2.0");
    expect(exported).toContain('<h1><strong>Undangan Rapat Koordinasi PT Maju Sejahtera');
    expect(exported).toContain('DRAFT');
    expect(exported).not.toContain('kantorku-word-document');

    await page.getByRole('button', { name: /Kirim & Periksa Jawaban/ }).click();
    await expect(page.getByText('Misi Berhasil Diselesaikan!')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('spreadsheet fill keeps its source, shifts relative formulas, and undoes as one batch', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/?autostart=1&view=mission&level=excel-t1-01');
    await fillCell(page, 'C2', '10');
    await fillCell(page, 'C3', '20');
    await fillCell(page, 'C4', '30');
    await fillCell(page, 'D2', '=C2+1');

    await expect(page.locator('td[data-cell="D2"]')).toHaveText('11');
    const fillHandle = page.locator('td[data-cell="D2"] div[title*="Tarik untuk salin formula"]');
    const handleBox = await fillHandle.boundingBox();
    const targetBox = await page.locator('td[data-cell="D4"]').boundingBox();
    expect(handleBox).not.toBeNull();
    expect(targetBox).not.toBeNull();
    await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(targetBox!.x + targetBox!.width / 2, targetBox!.y + targetBox!.height / 2, { steps: 12 });
    await page.mouse.up();

    await expect(page.locator('td[data-cell="D2"]')).toHaveText('11');
    await expect(page.locator('td[data-cell="D3"]')).toHaveText('21');
    await expect(page.locator('td[data-cell="D4"]')).toHaveText('31');
    await page.locator('td[data-cell="D3"]').click();
    await expect(page.getByRole('textbox', { name: 'Formula bar' })).toHaveValue('=C3+1');

    await page.getByRole('button', { name: 'Urungkan' }).click();
    await expect(page.locator('td[data-cell="D2"]')).toHaveText('11');
    await expect(page.locator('td[data-cell="D3"]')).toHaveText('');
    await expect(page.locator('td[data-cell="D4"]')).toHaveText('');
    await page.getByRole('button', { name: 'Ulangi', exact: true }).click();
    await expect(page.locator('td[data-cell="D2"]')).toHaveText('11');
    await expect(page.locator('td[data-cell="D3"]')).toHaveText('21');
    await expect(page.locator('td[data-cell="D4"]')).toHaveText('31');
    expect(errors).toEqual([]);
  });
});
