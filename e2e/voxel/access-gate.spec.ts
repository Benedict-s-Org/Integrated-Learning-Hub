import { test, expect } from '@playwright/test';
import { enterWorldAndWaitReady, openHarness } from './helpers';

test.describe('Learning Community access gate & entry', () => {
  test('unsigned-in user is blocked', async ({ page }) => {
    await openHarness(page, { signedIn: false });
    await expect(page.getByTestId('lc-signed-out')).toBeVisible();
    await expect(page.getByText('Sign in to enter My Learning Community.')).toBeVisible();
    await expect(page.getByTestId('voxel-world')).toHaveCount(0);
  });

  test('student without Learning Community access is blocked', async ({ page }) => {
    await openHarness(page, {
      role: 'student',
      access: false,
      name: 'e2e_noaccess',
      sub: '11111111-1111-4111-8111-111111111101',
    });
    await expect(page.getByTestId('lc-access-denied')).toBeVisible();
    await expect(
      page.getByText(/does not have Learning Community access yet/i),
    ).toBeVisible();
    await expect(page.getByTestId('voxel-world')).toHaveCount(0);
  });

  test('authorized student enters world and reaches ready', async ({ page }) => {
    await openHarness(page, {
      role: 'student',
      access: true,
      name: 'e2e_student',
      sub: '11111111-1111-4111-8111-111111111201',
    });
    await enterWorldAndWaitReady(page);
  });

  test('authorized class_staff enters world and reaches ready', async ({ page }) => {
    await openHarness(page, {
      role: 'class_staff',
      name: 'e2e_staff',
      sub: '11111111-1111-4111-8111-111111111202',
    });
    await enterWorldAndWaitReady(page);
  });

  test('authorized admin enters world and reaches ready', async ({ page }) => {
    await openHarness(page, {
      role: 'admin',
      name: 'e2e_admin',
      sub: '11111111-1111-4111-8111-111111111203',
    });
    await enterWorldAndWaitReady(page);
  });
});
