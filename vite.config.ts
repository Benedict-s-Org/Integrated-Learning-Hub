import { defineConfig, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins: any[] = [
    react(),
    wasm(),
    topLevelAwait(),
  ];

  if (mode === 'development') {
    try {
      const { componentTagger } = await import('lovable-tagger');
      plugins.push(componentTagger());
    } catch (e) {
      // console.warn('lovable-tagger not found, skipping...');
    }

    // DEV-only page: http://localhost:5180/voxel-sandbox
    // Registered before Vite's internal middleware so the SPA fallback does not
    // swallow the route. transformIndexHtml injects the Vite client and the
    // React refresh preamble; the module entry is then transformed on request
    // so bare specifiers (react, @voxelize/core) resolve. apply: 'serve' keeps
    // this plugin out of production builds. Nothing in the app graph imports
    // the entry, so VoxelSandbox stays out of dist.
    plugins.push({
      name: 'voxel-sandbox-dev-page',
      apply: 'serve',
      configureServer(server: ViteDevServer) {
        const rawHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Voxel Sandbox (DEV)</title>
  </head>
  <body style="margin:0">
    <div id="root"></div>
    <script type="module" src="/src/voxel/dev/sandbox-main.tsx"></script>
  </body>
</html>`;

        server.middlewares.use(async (req, res, next) => {
          const url = req.url?.split('?')[0] ?? '';
          if (url !== '/voxel-sandbox' && url !== '/voxel-sandbox/') {
            next();
            return;
          }
          try {
            const html = await server.transformIndexHtml(url, rawHtml, req.originalUrl);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(html);
          } catch (error) {
            next(error);
          }
        });
      },
    });

    // Playwright E2E harness: /voxel-e2e (requires VITE_VOXEL_E2E=1).
    if (process.env.VITE_VOXEL_E2E === '1') {
      plugins.push({
        name: 'voxel-e2e-harness-page',
        apply: 'serve',
        configureServer(server: ViteDevServer) {
          const rawHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Voxel E2E Harness</title>
  </head>
  <body style="margin:0;background:#0f172a">
    <div id="root"></div>
    <script type="module" src="/src/voxel/dev/e2e-harness-main.tsx"></script>
  </body>
</html>`;

          server.middlewares.use(async (req, res, next) => {
            const url = req.url?.split('?')[0] ?? '';
            if (url !== '/voxel-e2e' && url !== '/voxel-e2e/') {
              next();
              return;
            }
            try {
              const html = await server.transformIndexHtml(url, rawHtml, req.originalUrl);
              res.statusCode = 200;
              res.setHeader('Content-Type', 'text/html; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache');
              res.end(html);
            } catch (error) {
              next(error);
            }
          });
        },
      });
    }
  }

  return {
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    optimizeDeps: {
      exclude: ['lucide-react', '@voxelize/wasm-mesher'],
    },
    worker: {
      plugins: () => [wasm(), topLevelAwait()],
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      // createClient throws if URL is missing; keep local/CI vitest runnable without secrets.
      env: {
        VITE_SUPABASE_URL:
          process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321',
        VITE_SUPABASE_ANON_KEY:
          process.env.VITE_SUPABASE_ANON_KEY || 'test-anon-key',
      },
    },
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const normalized = id.replace(/\\/g, '/');
            // Isolate voxel engine + Three.js + WASM so other Hub pages stay lean.
            if (
              normalized.includes('/src/voxel/') ||
              normalized.includes('/vendor/voxelize/') ||
              normalized.includes('/node_modules/@voxelize/') ||
              normalized.includes('/node_modules/three/') ||
              normalized.includes('/node_modules/three-stdlib/')
            ) {
              return 'voxel';
            }
            if (normalized.includes('/node_modules/')) {
              if (normalized.includes('@supabase')) return 'vendor-supabase';
              if (normalized.includes('lucide-react')) return 'vendor-icons';
              // Merge react and other dependencies into a single vendor chunk to avoid circular dependencies
              return 'vendor';
            }
          }
        }
      }
    },
    server: {
      host: true,
      port: 5180,
      // Playwright E2E maps hub.e2e.test → 127.0.0.1; allow that Host header.
      allowedHosts:
        process.env.VITE_VOXEL_E2E === '1'
          ? ['hub.e2e.test', 'localhost', '127.0.0.1']
          : true,
      watch: {
        // Cargo locks the debug exe while building; chokidar EBUSY crashes the dev server.
        ignored: ['**/voxel-server/target/**'],
      },
      proxy: {
        // Hub always talks to same-origin /vx; strip prefix for lc-voxel-server.
        '/vx': {
          target: `http://127.0.0.1:${process.env.VOXEL_E2E_SERVER_PORT || process.env.VOXEL_PORT || '4000'}`,
          changeOrigin: true,
          ws: true,
          rewrite: (p: string) => p.replace(/^\/vx/, '') || '/',
        },
        // @voxelize/core Network.connect() sets socket path to absolute "/ws/"
        // (drops any /vx prefix). Mirror that path to the local voxel server.
        '/ws': {
          target: `http://127.0.0.1:${process.env.VOXEL_E2E_SERVER_PORT || process.env.VOXEL_PORT || '4000'}`,
          changeOrigin: true,
          ws: true,
        },
        // Playwright mint helper (EdDSA tickets) — only used when VITE_VOXEL_E2E=1.
        ...(process.env.VITE_VOXEL_E2E === '1' && process.env.VOXEL_E2E_MINT_PORT
          ? {
              '/e2e-mint': {
                target: `http://127.0.0.1:${process.env.VOXEL_E2E_MINT_PORT}`,
                changeOrigin: true,
                rewrite: (p: string) => p.replace(/^\/e2e-mint/, '') || '/',
              },
            }
          : {}),
      },
    }
  };
});
