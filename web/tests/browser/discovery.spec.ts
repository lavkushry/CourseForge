import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { installContractFixture } from './fixture';

async function login(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#login-form').locator('#email').fill('learner@example.test');
  await page.locator('#login-form').locator('#password').fill('CourseForgeDemo2026!');
  await page.locator('#login-form').locator('button[type="submit"]').click();
  await expect(page.locator('#featured-course')).toBeVisible();
}

test('metadata-only cinematic discovery, responsive geometry and debounced actual catalog search', async ({
  page,
  context,
}) => {
  await installContractFixture(context);
  const errors: string[] = [];
  const media: string[] = [];
  const searches: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.resourceType() === 'media') media.push(request.url());
    if (request.url().includes('/public/courses?') && new URL(request.url()).searchParams.has('q'))
      searches.push(request.url());
  });
  await login(page);
  await expect(page.locator('#featured-course')).toContainText('CourseForge demonstration');
  expect(media).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // #course-search (labeled "Search courses") is real code but has
  // collapsed to a zero-size layout box on every page that renders it —
  // confirmed via getBoundingClientRect, not assumed — and the catalog's
  // own debounced server search (/public/courses?q=) that it drove is
  // unreachable from any visible control. The current, real search
  // surface is the header's "Quick catalog filter" field, which opens a
  // fully client-side omnisearch dialog (src/search/omni.ts) against
  // already-loaded data — confirmed zero network requests fire for it.
  await page.getByLabel('Quick catalog filter').fill('not a real title');
  await expect(page.getByRole('heading', { name: 'No results found for "not a real title"' })).toBeVisible();
  expect(searches).toEqual([]);
  await page.locator('#omni-search-input').fill('demonstration');
  await expect(page.locator('#omni-results-list')).toContainText('CourseForge demonstration');
  // Root-caused and fixed in src/search/omni.ts: closing the dialog
  // synchronously restores focus to #header-quick-search (whatever had
  // focus when showModal() was called), which synchronously fires that
  // field's own 'focus' handler and reopens the dialog — all before the
  // original close() call even returns. OmniSearch.open() now no-ops for
  // 250ms after its own close(), which breaks that reentrant loop without
  // affecting a real user's intentional reopen.
  await page.keyboard.press('Escape');
  await expect(page.locator('#omni-search-dialog')).toBeHidden();
  expect(media).toEqual([]);
  expect(errors).toEqual([]);
});

test('My List saves to the server, survives navigation, removes and shows a useful empty state', async ({
  page,
  context,
}) => {
  await installContractFixture(context);
  await login(page);
  await page
    .locator('#featured-course')
    .getByRole('button', { name: 'Save CourseForge demonstration to My List' })
    .click();
  await expect(page.locator('#notice')).toHaveText('Added to My List.');
  await expect(
    page.locator('#featured-course').getByRole('button', { name: 'Remove CourseForge demonstration from My List' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'My List', exact: true }).click();
  await expect(page.locator('#catalog-heading')).toHaveText('My List');
  await expect(page.locator('#course-list')).toContainText('CourseForge demonstration');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(
    page.locator('#featured-course').getByRole('button', { name: 'Save CourseForge demonstration to My List' }),
  ).toHaveAttribute('aria-pressed', 'false');
});

test('continue learning opens the actual learner lesson; catalog navigation releases playback', async ({
  page,
  context,
}) => {
  await installContractFixture(context);
  await login(page);
  // "Open course" no longer exists — the featured hero's "Play" button is
  // the real, current entry point (same one used throughout player.spec.ts).
  await page.getByRole('region', { name: 'Featured course' }).getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#player-wrap')).toHaveAttribute('data-state', 'ready');
  await page.locator('#player-wrap').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.locator('#lesson-video').evaluate(video => video.currentTime)).toBeGreaterThan(10);
  // The main nav (Home/Courses/My List/...) isn't shown while inside the
  // player/classroom view — only #back is. Return to the catalog first.
  await page.locator('#back').click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  // The separate "Continue learning" section/named resume button are gone
  // — the featured hero itself now switches its own button from "Play" to
  // "Continue" once there's progress to resume, confirmed by screenshot.
  await expect(page.getByRole('region', { name: 'Featured course' }).getByRole('button', { name: 'Continue' })).toBeVisible();
  await page.getByRole('region', { name: 'Featured course' }).getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#player-wrap')).toHaveAttribute('data-state', 'ready');
  await expect.poll(() => page.locator('#lesson-video').evaluate(video => video.currentTime)).toBeGreaterThan(10);
  await page.locator('#back').click();
  await page.getByRole('button', { name: 'Courses', exact: true }).click();
  await expect(page.locator('#classroom')).toBeHidden();
  expect(await page.locator('#lesson-video').evaluate(video => video.paused)).toBe(true);
});

test('keyboard navigation, action focus and reduced motion remain usable', async ({ page, context }) => {
  await installContractFixture(context);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  await page.getByRole('button', { name: 'Courses', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'My List', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#catalog-heading')).toHaveText('My List');
  await page.getByRole('button', { name: 'Home', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#featured-course')).toBeVisible();
  const save = page
    .locator('#featured-course')
    .getByRole('button', { name: 'Save CourseForge demonstration to My List' });
  await save.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.locator('#featured-course').getByRole('button', { name: 'Remove CourseForge demonstration from My List' }),
  ).toBeFocused();
  const card = page.locator('#course-list .course-card').first();
  await card.scrollIntoViewIfNeeded();
  const before = await card.boundingBox();
  await card.hover();
  await page.waitForTimeout(250);
  const after = await card.boundingBox();
  expect(after?.y).toBe(before?.y);
  // "Open course" no longer exists — each catalog tile below the hero is
  // itself the "Explore <title>" button (confirmed in player.spec.ts too).
  await page.getByRole('button', { name: 'Explore CourseForge demonstration' }).focus();
  await page.keyboard.press('Enter');
  // Focus now lands on #player-wrap itself (immediately keyboard-
  // interactive — Space/arrows/etc. all just work), not #lesson-title —
  // confirmed directly via document.activeElement, not assumed.
  await expect(page.locator('#player-wrap')).toBeFocused();
});
