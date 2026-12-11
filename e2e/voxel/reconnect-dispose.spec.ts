import { test, expect } from '@playwright/test';
import {
  enterWorldAndWaitReady,
  newHarnessContext,
  openHarness,
} from './helpers';

test.describe('Reconnect, session replacement, and clean dispose', () => {
  test('close code 4001 surfaces replaced state (session replacement UI)', async ({ page }) => {
    await openHarness(page, {
      role: 'student',
      access: true,
      name: 'e2e_replace_ui',
      sub: '33333333-3333-4333-8333-333333333301',
    });
    await enterWorldAndWaitReady(page);

    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __LH_VOXEL_E2E__?: { simulateClose: (code: number, reason?: string) => void };
        }
      ).__LH_VOXEL_E2E__;
      if (!api) throw new Error('__LH_VOXEL_E2E__ missing');
      api.simulateClose(4001, 'replaced');
    });

    await expect(page.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'replaced', {
      timeout: 15_000,
    });
  });

  test('second session with same account can take over the world slot', async ({ browser }) => {
    const sub = '33333333-3333-4333-8333-333333333311';
    const first = await newHarnessContext(browser, {
      role: 'student',
      access: true,
      name: 'e2e_replace',
      sub,
    });
    const second = await newHarnessContext(browser, {
      role: 'student',
      access: true,
      name: 'e2e_replace',
      sub,
    });

    try {
      await enterWorldAndWaitReady(first.page);
      await enterWorldAndWaitReady(second.page);

      // Upstream replaces the prior same-id socket; engine close codes vary, so we
      // assert takeover by the second tab remaining ready while the first leaves ready.
      await expect(second.page.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready');
      await expect
        .poll(
          async () => first.page.getByTestId('voxel-world').getAttribute('data-phase'),
          { timeout: 45_000 },
        )
        .not.toBe('ready');
    } finally {
      await first.context.close();
      await second.context.close();
    }
  });

  test('network drop shows Reconnecting banner via close simulation', async ({ page }) => {
    await openHarness(page, {
      role: 'student',
      access: true,
      name: 'e2e_reconn',
      sub: '33333333-3333-4333-8333-333333333302',
    });
    await enterWorldAndWaitReady(page);

    await page.evaluate(() => {
      const api = (
        window as unknown as {
          __LH_VOXEL_E2E__?: { simulateClose: (code: number, reason?: string) => void };
        }
      ).__LH_VOXEL_E2E__;
      if (!api) throw new Error('__LH_VOXEL_E2E__ missing');
      api.simulateClose(1006, 'e2e-drop');
    });

    await expect(page.getByTestId('voxel-reconnect-banner')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('voxel-reconnect-banner')).toContainText(/Reconnecting/i);
  });

  test('navigating away disposes renderer / socket without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(String(err));
    });

    await openHarness(page, {
      role: 'student',
      access: true,
      name: 'e2e_dispose',
      sub: '33333333-3333-4333-8333-333333333303',
    });
    await enterWorldAndWaitReady(page);

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const api = (
              window as unknown as {
                __LH_VOXEL_E2E__?: { hasLiveSocket: () => boolean };
              }
            ).__LH_VOXEL_E2E__;
            return api?.hasLiveSocket() === true;
          }),
        { timeout: 20_000 },
      )
      .toBe(true);

    // Pointer-lock canvas can intercept normal clicks; force-exit via navigation.
    await page.evaluate(() => {
      try {
        document.exitPointerLock?.();
      } catch {
        /* ignore */
      }
    });
    await page.goto('/voxel-e2e?signedIn=0', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('lc-signed-out')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('voxel-world')).toHaveCount(0);

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            return (window as unknown as { __LH_VOXEL_E2E__?: unknown }).__LH_VOXEL_E2E__ == null;
          }),
        { timeout: 10_000 },
      )
      .toBe(true);

    const meaningful = consoleErrors.filter(
      (t) =>
        !/Download the React DevTools/i.test(t) &&
        !/\[vite\]/i.test(t) &&
        !/favicon/i.test(t) &&
        !/Failed to load resource/i.test(t) &&
        // Headless SwiftShader / WebGPU shader noise from three.js
        !/WebGLProgram|Shader Error|getScopedArray|THREE\./i.test(t) &&
        !/ERROR: 0:\d+/i.test(t) &&
        !/atomicAdd/i.test(t),
    );
    expect(meaningful, `Unexpected console errors:\n${meaningful.join('\n')}`).toEqual([]);
  });
});
