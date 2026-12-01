import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { installContractFixture } from './fixture';

/**
 * Design audit tool, not a pass/fail gate — not wired into CI (ci.yml only runs
 * `npx vitest run`, never `test:browser`). Run manually:
 *
 *   AUDIT_OUT=docs/design/evidence/before npx playwright test player-audit --project=chromium
 *
 * Re-run with AUDIT_OUT=docs/design/evidence/after once the redesign lands, for
 * the PR's before/after comparison.
 */

const BREAKPOINTS = [
  { name: '320', width: 320, height: 690 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1024', width: 1024, height: 768 },
  { name: '1440', width: 1440, height: 900 },
];

const outDir = process.env.AUDIT_OUT || 'docs/design/evidence/before';

async function openLesson(page: Page): Promise<void> {
  await page.goto('/');
  const loginForm = page.locator('#login-form');
  await loginForm.locator('#email').fill('learner@example.test');
  await loginForm.locator('#password').fill('CourseForgeDemo2026!');
  await loginForm.locator('button[type="submit"]').click();
  await page.getByRole('region', { name: 'Featured course' }).getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#player-wrap')).toHaveAttribute('data-state', 'ready', { timeout: 15_000 });
}

for (const bp of BREAKPOINTS) {
  test(`player chrome @ ${bp.name}px`, async ({ page, context }) => {
    mkdirSync(outDir, { recursive: true });
    await page.setViewportSize({ width: bp.width, height: bp.height });
    await installContractFixture(context);

    const navStart = Date.now();
    await openLesson(page);
    const readyAt = Date.now();

    // Time-to-first-frame: wait for the video element to report decoded frames.
    await expect
      .poll(() => page.locator('#lesson-video').evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0);
    const firstFrameAt = Date.now();

    await page.screenshot({ path: `${outDir}/${bp.name}-paused.png` });

    // Interaction latency: play tap -> playing state.
    const playStart = Date.now();
    await page.getByRole('button', { name: 'Play lesson' }).click();
    await expect.poll(() => page.locator('#lesson-video').evaluate(v => !v.paused)).toBe(true);
    const playLatencyMs = Date.now() - playStart;

    await page.waitForTimeout(400);
    await page.screenshot({ path: `${outDir}/${bp.name}-playing.png` });

    // Reveal chrome (controls) explicitly for a controls-visible shot.
    await page.locator('#player-wrap').hover();
    await page.mouse.move(bp.width / 2, bp.height / 2);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${outDir}/${bp.name}-controls.png` });

    // Cumulative Layout Shift from navigation to settled playing state.
    const cls = await page.evaluate(
      () =>
        new Promise<number>(resolve => {
          let total = 0;
          try {
            const po = new PerformanceObserver(list => {
              for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
                if (!entry.hadRecentInput) total += entry.value;
              }
            });
            po.observe({ type: 'layout-shift', buffered: true });
          } catch {
            // layout-shift unsupported in this engine; report 0 rather than throwing.
          }
          setTimeout(() => resolve(total), 50);
        })
    );

    test.info().annotations.push(
      { type: 'breakpoint', description: bp.name },
      { type: 'nav-to-ready-ms', description: String(readyAt - navStart) },
      { type: 'ready-to-first-frame-ms', description: String(firstFrameAt - readyAt) },
      { type: 'play-tap-to-playing-ms', description: String(playLatencyMs) },
      { type: 'cumulative-layout-shift', description: cls.toFixed(4) }
    );
    console.log(
      `[audit] ${bp.name}px nav→ready=${readyAt - navStart}ms ready→firstFrame=${firstFrameAt - readyAt}ms ` +
        `playTap→playing=${playLatencyMs}ms CLS=${cls.toFixed(4)}`
    );
  });
}
