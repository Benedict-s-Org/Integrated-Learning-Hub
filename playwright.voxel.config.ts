import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const E2E_HOST = process.env.VOXEL_E2E_HOST || 'hub.e2e.test';
const E2E_PORT = process.env.VOXEL_E2E_PORT || '5180';
const BASE_URL = `http://${E2E_HOST}:${E2E_PORT}`;

const msPlaywright = process.env.LOCALAPPDATA
  ? join(process.env.LOCALAPPDATA, 'ms-playwright')
  : '';

/** Prefer an already-extracted Chromium when `playwright install` hangs on Windows. */
function resolveChromiumExecutable(): string | undefined {
  if (process.env.VOXEL_E2E_CHROME) return process.env.VOXEL_E2E_CHROME;
  const candidates = [
    join(msPlaywright, 'chromium-1194', 'chrome-win64', 'chrome.exe'),
    join(msPlaywright, 'chromium-1248', 'chrome-win64', 'chrome.exe'),
    join(msPlaywright, 'chromium-1234', 'chrome-win64', 'chrome.exe'),
    join(msPlaywright, 'chromium-1228', 'chrome-win64', 'chrome.exe'),
    join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  return candidates.find((p) => p && existsSync(p));
}

const chromiumPath = resolveChromiumExecutable();

/**
 * PLAN 5.1 / C5.1 — Learning Community voxel Playwright suite.
 * Headless Chromium with ANGLE/SwiftShader so WebGL/WebGPU can run in CI/Windows.
 */
export default defineConfig({
  testDir: './e2e/voxel',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 45_000 },
  reporter: [['list']],
  outputDir: 'test-results/voxel-e2e',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
    launchOptions: {
      ...(chromiumPath ? { executablePath: chromiumPath } : {}),
      args: [
        `--host-resolver-rules=MAP ${E2E_HOST} 127.0.0.1`,
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
        '--enable-unsafe-webgpu',
        '--enable-features=Vulkan,UseSkiaRenderer',
        '--disable-gpu-sandbox',
      ],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node scripts/voxel-e2e-serve.mjs',
    url: `http://127.0.0.1:${E2E_PORT}/voxel-e2e`,
    reuseExistingServer: !process.env.CI && process.env.VOXEL_E2E_REUSE === '1',
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
