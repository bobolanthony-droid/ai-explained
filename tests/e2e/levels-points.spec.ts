import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

/** Start as a returning user. Only set once, so progress made in the test survives navigation. */
async function returningUser(page: Page, progress: object = {}, locale = 'en') {
  await page.addInitScript(
    ([p, l]) => {
      if (localStorage.getItem('ai-explained:progress')) return;
      localStorage.setItem('ai-explained:settings', JSON.stringify({ state: { locale: l, languageSuggestionDismissed: true }, version: 1 }));
      localStorage.setItem('ai-explained:progress', JSON.stringify({ state: { welcome: { done: true }, ...(p as object) }, version: 1 }));
    },
    [progress, locale] as const,
  );
}

test('levels open one after the other, and can be opened early', async ({ page }) => {
  // Finishing lesson 2 completes level 1, so level 2 opens.
  await returningUser(page, { completed: { 'not-late': '2026-01-01' } });
  await page.goto('/');
  await expect(page.getByText('Finish level 1 to open this one.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Everyday work wins/ })).toHaveCount(0);

  await page.goto('/learn/how-chatbots-think');
  await page.getByRole('button', { name: /It predicts which words/ }).click();
  await expect(page.getByText('+10 points')).toBeVisible();
  await page.getByRole('button', { name: 'Finish the lesson' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Well done!');
  await expect(page.getByText('+30 points')).toBeVisible();
  await expect(page.getByText('Level 2 is open')).toBeVisible();
  await page.getByRole('link', { name: 'Start the lesson' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('how to write a good prompt');

  // A lesson in a locked level explains itself, and can be opened early.
  await page.goto('/learn/keeping-up');
  await expect(page.getByText('This lesson is in level 4')).toBeVisible();
  await page.getByRole('button', { name: /I know this already/ }).click();
  await expect(page.getByRole('button', { name: 'Finish the lesson' })).toBeVisible();
});

test('in a lesson, "Try it" comes after the takeaways and the quick check', async ({ page }) => {
  await returningUser(page);
  await page.goto('/learn/not-late');
  const titles = await page.getByRole('heading', { level: 2 }).allTextContents();
  const at = (title: string) => titles.indexOf(title);
  expect(at('Key takeaways')).toBeGreaterThan(-1);
  expect(at('Quick check')).toBeGreaterThan(at('Key takeaways'));
  expect(at('Try it')).toBeGreaterThan(at('Quick check'));
});

test('the exercise corrects each tap, in French, and awards points', async ({ page }) => {
  await returningUser(page, {}, 'fr');
  await page.goto('/practice/summarise-email');
  // A line that is right: a kind explanation, nothing lost.
  await page.getByRole('button', { name: /20 places/ }).click();
  await expect(page.getByText("Pas d’erreur ici")).toBeVisible();
  // The first find after a wrong tap is worth 5, then 10 each.
  await page.getByRole('button', { name: /lundi 7/ }).click();
  await expect(page.getByText('+5 points')).toBeVisible();
  await page.getByRole('button', { name: /déjeuner est offert/ }).click();
  await expect(page.getByText('Erreurs trouvées : 2 sur 3')).toBeVisible();
  await page.getByRole('button', { name: /16 h le jeudi 10/ }).click();
  await expect(page.getByText(/Vous avez trouvé toutes les erreurs/)).toBeVisible();

  await page.getByRole('link', { name: 'Moi', exact: true }).click();
  await expect(page.getByText('45 points', { exact: true })).toBeVisible(); // 5 + 10 + 10 + 20
});

test('the other tabs remind you of the lessons left, in the new tab order', async ({ page }) => {
  await returningUser(page, { completed: { 'not-late': '2026-01-01' }, lastLesson: 'not-late' }, 'fr');
  await page.goto('/');
  const tabs = page.getByRole('navigation').getByRole('link');
  await expect(tabs).toHaveText(['Apprendre', 'Pratique', 'Prompts', 'Glossaire', 'Moi']);
  for (const tab of ['Pratique', 'Prompts', 'Glossaire', 'Moi']) {
    await page.getByRole('navigation').getByRole('link', { name: tab, exact: true }).click();
    await expect(page.getByRole('link', { name: /Il vous reste 7 leçons/ })).toBeVisible();
  }
  await page.getByRole('link', { name: /Il vous reste 7 leçons/ }).click();
  await expect(page).toHaveURL(/how-chatbots-think$/);
});

test('exported data can be imported again, and a wrong file changes nothing', async ({ page }) => {
  await returningUser(page, { completed: { 'not-late': '2026-01-01' }, notes: { 'not-late': 'My note' } });
  await page.goto('/me/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export my data' }).click()]);
  const file = { name: 'data.json', mimeType: 'application/json', buffer: readFileSync(await download.path()) };

  // A clean device.
  await page.evaluate(() => localStorage.setItem('ai-explained:progress', JSON.stringify({ state: { welcome: { done: true } }, version: 1 })));
  await page.reload();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('not ours') });
  await expect(page.getByRole('alert')).toContainText('could not be read');

  await input.setInputFiles(file);
  await page.getByRole('button', { name: 'Yes, import' }).click();
  await expect(page.getByText('1 of 8 lessons done')).toBeVisible();
  await page.goto('/me');
  await expect(page.getByText('My note')).toBeVisible();
});
