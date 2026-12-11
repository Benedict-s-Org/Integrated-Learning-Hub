import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

export type HarnessRole = 'student' | 'class_staff' | 'admin' | 'user';

export type HarnessOptions = {
  role?: HarnessRole;
  access?: boolean;
  signedIn?: boolean;
  sub?: string;
  name?: string;
};

export function harnessPath(opts: HarnessOptions = {}): string {
  const q = new URLSearchParams();
  if (opts.signedIn === false) q.set('signedIn', '0');
  if (opts.role) q.set('role', opts.role);
  if (opts.access === false) q.set('access', '0');
  if (opts.access === true) q.set('access', '1');
  if (opts.sub) q.set('sub', opts.sub);
  if (opts.name) q.set('name', opts.name);
  const qs = q.toString();
  return qs ? `/voxel-e2e?${qs}` : '/voxel-e2e';
}

export async function openHarness(
  page: Page,
  opts: HarnessOptions = {},
): Promise<void> {
  await page.goto(harnessPath(opts), { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('voxel-e2e-harness')).toBeVisible({ timeout: 60_000 });
}

export async function enterWorldAndWaitReady(page: Page): Promise<void> {
  await expect(page.getByTestId('lc-world-shell')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enter World' })).toBeVisible({
    timeout: 60_000,
  });
  await page.getByRole('button', { name: 'Enter World' }).click();
  await expect(page.getByTestId('voxel-world')).toHaveAttribute('data-phase', 'ready', {
    timeout: 90_000,
  });
  await expect(page.getByTestId('voxel-canvas-host').locator('canvas')).toBeVisible({
    timeout: 30_000,
  });
}

export async function newHarnessContext(
  browser: Browser,
  opts: HarnessOptions = {},
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openHarness(page, opts);
  return { context, page };
}

export async function e2eApi(page: Page) {
  return page.evaluate(() => {
    const api = (window as unknown as { __LH_VOXEL_E2E__?: Record<string, unknown> })
      .__LH_VOXEL_E2E__;
    if (!api) throw new Error('__LH_VOXEL_E2E__ missing — is VITE_VOXEL_E2E=1 set?');
    return api;
  });
}

export async function peerCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    const api = (window as unknown as { __LH_VOXEL_E2E__?: { peerCount: () => number } })
      .__LH_VOXEL_E2E__;
    return api?.peerCount() ?? 0;
  });
}

export async function updateVoxel(
  page: Page,
  vx: number,
  vy: number,
  vz: number,
  type: number,
): Promise<void> {
  await page.evaluate(
    ({ vx, vy, vz, type }) => {
      const api = (
        window as unknown as {
          __LH_VOXEL_E2E__?: {
            updateVoxel: (x: number, y: number, z: number, t: number) => void;
          };
        }
      ).__LH_VOXEL_E2E__;
      if (!api) throw new Error('__LH_VOXEL_E2E__ missing');
      api.updateVoxel(vx, vy, vz, type);
    },
    { vx, vy, vz, type },
  );
}

export async function waitForDeniedToast(page: Page, message: string): Promise<void> {
  await expect(page.getByTestId('voxel-denied-toast').filter({ hasText: message })).toBeVisible({
    timeout: 15_000,
  });
}

/** Build Zone A interior (air above floor) — see voxel-server/config/zones.json */
export const BUILD_ZONE_A = { x: 50, y: 4, z: 0 } as const;
/** Spawn Plaza (protected) */
export const SPAWN_PLAZA = { x: 0, y: 4, z: 0 } as const;
/** Student-placeable dirt id from shared/voxel/blocks.json */
export const BLOCK_DIRT = 1;
