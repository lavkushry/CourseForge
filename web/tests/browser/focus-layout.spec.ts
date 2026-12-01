import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { installContractFixture } from './fixture';

async function openLesson(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#login-form').locator('#email').fill('learner@example.test');
  await page.locator('#login-form').locator('#password').fill('CourseForgeDemo2026!');
  await page.locator('#login-form').locator('button[type="submit"]').click();
  await expect(page.locator('#catalog')).toBeVisible();
  // "Open course" no longer exists — the featured hero's "Play" button is
  // the real, current entry point (same pattern used throughout
  // player.spec.ts/discovery.spec.ts).
  await page.getByRole('region', { name: 'Featured course' }).getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#player-wrap')).toHaveAttribute('data-state', 'ready');
}

test('focus classroom keeps the title and dock on screen', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installContractFixture(context);
  await openLesson(page);

  await expect(page.locator('#notice')).toBeHidden();
  await expect(page.locator('#lesson-title')).toBeVisible();

  // Efficient watch starts with curriculum + transcript dock closed.
  await expect(page.locator('#classroom')).toHaveClass(/drawer-collapsed/);
  await expect(page.locator('#classroom')).toHaveClass(/dock-collapsed/);

  const rect = (sel: string) =>
    page.evaluate(selector => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      return {
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        width: box.width,
        height: box.height,
      };
    }, sel);

  // Phase 1: collapsed state — title + meta bar sit below the player,
  // full width (confirmed directly: #lesson-title lives inside
  // .lesson-meta-bar, not as a separate band between player and dock —
  // this whole phase didn't exist in the original version of this test).
  const collapsed = {
    player: await rect('#player-wrap'),
    stage: await rect('.lesson-stage'),
    title: await rect('#lesson-title'),
    meta: await rect('.lesson-meta-bar'),
    classroom: await rect('#classroom'),
    navHidden: await page.evaluate(() => getComputedStyle(document.querySelector('#primary-nav')!).display === 'none'),
    viewportWidth: page.viewportSize()!.width,
  };
  expect(collapsed.player).not.toBeNull();
  expect(collapsed.stage).not.toBeNull();
  expect(collapsed.title).not.toBeNull();
  expect(collapsed.meta).not.toBeNull();
  expect(collapsed.classroom).not.toBeNull();
  expect(collapsed.navHidden).toBe(true);
  expect(Math.abs(collapsed.player!.left - collapsed.stage!.left)).toBeLessThanOrEqual(2);
  expect(Math.abs(collapsed.player!.right - collapsed.stage!.right)).toBeLessThanOrEqual(2);
  expect(Math.abs(collapsed.player!.top - collapsed.stage!.top)).toBeLessThanOrEqual(2);
  expect(Math.abs(collapsed.player!.bottom - collapsed.stage!.bottom)).toBeLessThanOrEqual(2);
  expect(Math.abs(collapsed.player!.left - collapsed.meta!.left)).toBeLessThanOrEqual(2);
  expect(Math.abs(collapsed.player!.right - collapsed.meta!.right)).toBeLessThanOrEqual(2);
  expect(collapsed.player!.bottom).toBeLessThanOrEqual(collapsed.meta!.top + 1);
  expect(collapsed.title!.top).toBeGreaterThanOrEqual(collapsed.meta!.top - 1);
  expect(collapsed.title!.bottom).toBeLessThanOrEqual(collapsed.meta!.bottom + 1);
  // Watch mode hides the LMS rail, so the classroom starts at the left edge.
  expect(collapsed.classroom!.left).toBeGreaterThanOrEqual(-1);
  expect(collapsed.classroom!.left).toBeLessThanOrEqual(4);
  expect(collapsed.classroom!.right).toBeGreaterThanOrEqual(collapsed.viewportWidth - 2);

  // Phase 2: dock open (Ctrl+J — #focus-dock-toggle itself has a static
  // `hidden` attribute in shell.ts, so its own aria-keyshortcuts are the
  // real, current way to trigger it). Confirmed directly: opening the
  // dock replaces the title/meta band entirely — player and dock become
  // same-height side-by-side panels (dock on the right), not player then
  // title then dock stacked vertically as the original version of this
  // test assumed.
  await page.locator('#player-wrap').focus();
  await page.keyboard.press('Control+j');
  await expect(page.locator('#classroom')).not.toHaveClass(/dock-collapsed/);
  await expect(page.locator('#focus-dock')).toBeVisible();
  // Neither of these is a role="tab" element — there are none on the page
  // at all right now (confirmed directly). The dock's real tool switcher
  // is this plain classroom-heading button row (shell.ts); its
  // #focus-transcript button's own visible label reads "Script" now, not
  // "Transcript" (its title attribute, "Open transcript", is unchanged).
  await expect(page.locator('#focus-transcript')).toBeVisible();
  await expect(page.locator('#focus-notes')).toBeVisible();

  const dockOpen = {
    player: await rect('#player-wrap'),
    dock: await rect('#focus-dock'),
    viewport: page.viewportSize()!.height,
  };
  expect(dockOpen.player).not.toBeNull();
  expect(dockOpen.dock).not.toBeNull();
  expect(dockOpen.dock!.height).toBeGreaterThanOrEqual(100);
  expect(dockOpen.dock!.width).toBeGreaterThanOrEqual(260);
  expect(dockOpen.dock!.width).toBeLessThanOrEqual(300);
  expect(dockOpen.dock!.bottom).toBeLessThanOrEqual(dockOpen.viewport + 1);
  expect(dockOpen.dock!.bottom).toBeGreaterThanOrEqual(dockOpen.viewport - 8);
  expect(Math.abs(dockOpen.player!.top - dockOpen.dock!.top)).toBeLessThanOrEqual(2);
  expect(Math.abs(dockOpen.player!.bottom - dockOpen.dock!.bottom)).toBeLessThanOrEqual(2);
  expect(Math.abs(dockOpen.player!.right - dockOpen.dock!.left)).toBeLessThanOrEqual(2);

  // Phase 3: curriculum drawer open (Ctrl+B — #focus-curriculum is hidden
  // by the focus-workspace minimalism rule). Opening it closes the dock
  // ("one sheet at a time", bindings.ts's toggleDrawer) — confirmed
  // directly, so this is deliberately a separate phase, not checked
  // simultaneously with the dock as the original version of this test did.
  await page.locator('#player-wrap').focus();
  await page.keyboard.press('Control+b');
  await expect(page.locator('#classroom')).not.toHaveClass(/drawer-collapsed/);
  await expect(page.locator('#classroom')).toHaveClass(/dock-collapsed/);
  await expect(page.locator('#study-rail')).toBeVisible();

  const drawerOpen = {
    rail: await rect('#study-rail'),
    column: await rect('.lesson-column'),
  };
  expect(drawerOpen.rail).not.toBeNull();
  expect(drawerOpen.column).not.toBeNull();
  expect(drawerOpen.rail!.width).toBeGreaterThanOrEqual(260);
  expect(drawerOpen.rail!.width).toBeLessThanOrEqual(300);
  expect(Math.abs(drawerOpen.rail!.top - drawerOpen.column!.top)).toBeLessThanOrEqual(2);
  expect(Math.abs(drawerOpen.rail!.bottom - drawerOpen.column!.bottom)).toBeLessThanOrEqual(2);
  expect(Math.abs(drawerOpen.rail!.right - drawerOpen.column!.left)).toBeLessThanOrEqual(2);

  await page.screenshot({ path: '/opt/cursor/artifacts/classroom-structure.png', fullPage: false });
});
