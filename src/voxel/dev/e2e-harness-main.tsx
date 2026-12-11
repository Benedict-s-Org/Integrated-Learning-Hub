import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { E2eHarness } from './E2eHarness';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing #root for voxel E2E harness');
}

createRoot(root).render(
  <StrictMode>
    <E2eHarness />
  </StrictMode>,
);
