import { test, expect } from '@playwright/test';
import { LEVELS } from '../../src/content/levels';
import { CASE_FILES } from '../../src/content/caseFiles';
import { ALL_LESSONS } from '../../src/content/lessons';

async function visualBriefText(page: import('@playwright/test').Page): Promise<string> {
  return page.getByTestId('task-brief').first().locator('p[aria-hidden="true"]').innerText();
}

test('desktop keeps the worksheet clear without the transient top brief', async ({ page }) => {
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');

  await expect(page.getByTestId('task-brief')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Formula bar' })).toBeVisible();
});

test('mobile brief types progressively, skips without regression, and replays', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('kantorku_settings_v2', JSON.stringify({ story_text_speed: 'slow' }));
  });
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');

  const brief = page.getByTestId('task-brief').first();
  await expect(brief).toBeVisible();
  await expect(brief).toHaveAttribute('data-typing', 'true');
  await expect.poll(() => visualBriefText(page).then((text) => text.length)).toBeGreaterThan(0);

  const fullText = await brief.locator('p.sr-only').innerText();
  expect((await visualBriefText(page)).length).toBeLessThan(fullText.length);

  await page.getByRole('button', { name: 'Tampilkan seluruh Brief Tugas' }).click();
  await expect(brief).toHaveAttribute('data-typing', 'false');
  expect(await visualBriefText(page)).toBe(fullText);

  await page.getByRole('button', { name: 'Ulangi animasi Brief Tugas' }).click();
  await expect(brief).toHaveAttribute('data-typing', 'true');
  expect((await visualBriefText(page)).length).toBeLessThan(fullText.length);
});

test('mobile brief dismisses itself and leaves the worksheet usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');

  const brief = page.getByTestId('task-brief').first();
  await expect(brief).toBeVisible();
  await expect(brief).toHaveCount(0, { timeout: 12000 });
  await expect(page.getByRole('textbox', { name: 'Formula bar' })).toBeVisible();
});

test('reduced motion shows the complete mobile brief with only a close control', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('kantorku_settings_v2', JSON.stringify({ story_text_speed: 'slow' }));
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');

  const brief = page.getByTestId('task-brief').first();
  await expect(brief).toHaveAttribute('data-typing', 'false');
  expect(await visualBriefText(page)).toBe(await brief.locator('p.sr-only').innerText());
  await expect(brief.getByRole('button', { name: 'Tutup Brief Tugas' })).toBeVisible();
  await expect(brief.getByRole('button')).toHaveCount(1);
});

test('instant text disables typing controls and supports manual dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('kantorku_settings_v2', JSON.stringify({ story_text_speed: 'instant' }));
  });
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');

  const brief = page.getByTestId('task-brief').first();
  await expect(brief).toHaveAttribute('data-typing', 'false');
  expect(await visualBriefText(page)).toBe(await brief.locator('p.sr-only').innerText());
  await expect(brief.getByRole('button')).toHaveCount(1);
  await brief.getByRole('button', { name: 'Tutup Brief Tugas' }).click();
  await expect(brief).toHaveCount(0);
});

test('mobile mission, case, and lesson entries show their brief immediately', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const level = LEVELS.find((item) => item.id === 'excel-t1-01')!;
  const caseFile = CASE_FILES.find((item) => item.id === 'case-t1-01-warung')!;
  const lesson = ALL_LESSONS.find((item) => item.id === 'les-excel-data-entry')!;

  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');
  await expect(page.getByTestId('task-brief').first()).toBeVisible();
  await expect(page.getByTestId('task-brief').first().locator('p.sr-only')).toHaveText(level.dialogue[0].text);

  await page.goto('/?autostart=1&case=case-t1-01-warung');
  await expect(page.getByTestId('task-brief').first()).toBeVisible();
  await expect(page.getByTestId('task-brief').first().locator('p.sr-only')).toHaveText(caseFile.summary);

  await page.goto('/?autostart=1&view=learning');
  await page.evaluate((lessonId) => {
    const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
    envelope.state.activeLearningLessonId = lessonId;
    envelope.state.currentView = 'learning';
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
  }, lesson.id);
  await page.reload();
  await expect(page.getByTestId('task-brief').first()).toBeVisible();
  await expect(page.getByTestId('task-brief').first().locator('p.sr-only')).toHaveText(
    lesson.characterIntro?.dialogue || lesson.objectives[0],
  );
});

test('mobile mission brief stays above the editor tab without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('kantorku_settings_v2', JSON.stringify({ story_text_speed: 'slow' }));
  });
  await page.goto('/?autostart=1&view=mission&level=excel-t1-01');
  const brief = page.getByTestId('task-brief').first();

  await expect(brief).toBeVisible();
  const initialBox = await brief.boundingBox();
  expect(initialBox).not.toBeNull();
  expect(initialBox!.y).toBeGreaterThanOrEqual(0);
  expect(initialBox!.y).toBeLessThan(300);

  await page.getByRole('button', { name: 'Editor', exact: true }).first().click();
  await expect(brief).toBeVisible();
  const editorBox = await brief.boundingBox();
  expect(editorBox).not.toBeNull();
  expect(editorBox!.y).toBeGreaterThanOrEqual(0);
  expect(editorBox!.y).toBeLessThan(300);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
