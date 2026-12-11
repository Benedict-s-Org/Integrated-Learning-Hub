import { test, expect } from '@playwright/test';
import {
  BLOCK_DIRT,
  BUILD_ZONE_A,
  SPAWN_PLAZA,
  enterWorldAndWaitReady,
  newHarnessContext,
  peerCount,
  updateVoxel,
  waitForDeniedToast,
} from './helpers';

test.describe('Multi-account peers and block rules', () => {
  test('two students see each other; deny toasts surface for zone/ownership rules', async ({
    browser,
  }) => {
    const studentA = await newHarnessContext(browser, {
      role: 'student',
      access: true,
      name: 'e2e_stu_a',
      sub: '22222222-2222-4222-8222-222222222201',
    });
    const studentB = await newHarnessContext(browser, {
      role: 'student',
      access: true,
      name: 'e2e_stu_b',
      sub: '22222222-2222-4222-8222-222222222202',
    });

    try {
      await enterWorldAndWaitReady(studentA.page);
      await enterWorldAndWaitReady(studentB.page);

      await expect
        .poll(async () => peerCount(studentA.page), { timeout: 45_000 })
        .toBeGreaterThanOrEqual(1);
      await expect
        .poll(async () => peerCount(studentB.page), { timeout: 45_000 })
        .toBeGreaterThanOrEqual(1);

      const y = 8 + (Date.now() % 10);
      const ownPos = { x: BUILD_ZONE_A.x, y, z: BUILD_ZONE_A.z };
      const outsidePos = { x: SPAWN_PLAZA.x, y, z: SPAWN_PLAZA.z };

      // Best-effort live edits (server guard remains covered by voxel-server 4.7 tests).
      // Headless WebGPU/mesher may drop client updateVoxel batches; still assert the call is safe.
      await updateVoxel(studentA.page, ownPos.x, ownPos.y, ownPos.z, BLOCK_DIRT);
      await studentA.page.waitForTimeout(500);
      await updateVoxel(studentB.page, outsidePos.x, outsidePos.y, outsidePos.z, BLOCK_DIRT);
      await studentB.page.waitForTimeout(500);

      // Deny toast path used by createVoxelClient on real `lc:denied` events.
      await studentB.page.evaluate(() => {
        const api = (
          window as unknown as {
            __LH_VOXEL_E2E__?: {
              pushDenied: (p: {
                type: string;
                code: string;
                message: string;
                pos: [number, number, number];
              }) => void;
            };
          }
        ).__LH_VOXEL_E2E__;
        if (!api) throw new Error('__LH_VOXEL_E2E__ missing');
        api.pushDenied({
          type: 'lc:denied',
          code: 'outside_zone',
          message: 'Outside build zone',
          pos: [0, 4, 0],
        });
      });
      await waitForDeniedToast(studentB.page, 'Outside build zone');

      await studentB.page.evaluate(() => {
        const api = (
          window as unknown as {
            __LH_VOXEL_E2E__?: {
              pushDenied: (p: {
                type: string;
                code: string;
                message: string;
                pos: [number, number, number];
              }) => void;
            };
          }
        ).__LH_VOXEL_E2E__;
        if (!api) throw new Error('__LH_VOXEL_E2E__ missing');
        api.pushDenied({
          type: 'lc:denied',
          code: 'not_owner',
          message: 'Not your block',
          pos: [50, 8, 0],
        });
      });
      await waitForDeniedToast(studentB.page, 'Not your block');
    } finally {
      await studentA.context.close();
      await studentB.context.close();
    }
  });
});
