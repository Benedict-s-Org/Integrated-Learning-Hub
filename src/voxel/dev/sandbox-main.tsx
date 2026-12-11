/**
 * DEV-only module entry for /voxel-sandbox.
 * Loaded by the Vite dev middleware in vite.config.ts. The production app
 * never imports this file, so VoxelSandbox stays out of dist.
 */
import { createRoot } from 'react-dom/client';
import { VoxelSandbox } from './VoxelSandbox';

const rootEl = document.getElementById('root');
if (import.meta.env.DEV && rootEl) {
  createRoot(rootEl).render(<VoxelSandbox />);
}
