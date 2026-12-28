import { lazy, Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { VoxelTicketPayload } from '@/services/voxelTicketService';
import type { CreateVoxelClientOptions, VoxelClient } from '@/voxel/createVoxelClient';

interface LearningCommunityPageProps {
  onExit?: () => void;
  /** Optional overrides used by unit / Playwright E2E harnesses. */
  fetchTicket?: () => Promise<VoxelTicketPayload>;
  createClient?: (options?: CreateVoxelClientOptions) => VoxelClient;
}

const VoxelWorld = lazy(() => import('@/voxel/VoxelWorld'));

const RULES_COPY =
  'Build only inside colored Build Zones. You can only remove blocks you placed. Use WASD and mouse on desktop (Esc to release), or touch controls on iPad.';

export function LearningCommunityPage({
  onExit,
  fetchTicket,
  createClient,
}: LearningCommunityPageProps) {
  const { user } = useAuth();

  const canAccess =
    !!user &&
    (user.role === 'admin' ||
      user.role === 'class_staff' ||
      user.can_access_learning_hub === true);

  if (!user) {
    return (
      <div className="p-6 md:p-10 max-w-3xl mx-auto" data-testid="lc-signed-out">
        <p className="text-slate-600">Sign in to enter My Learning Community.</p>
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div
        className="p-6 md:p-10 max-w-3xl mx-auto space-y-4"
        data-testid="lc-access-denied"
      >
        <h1 className="text-2xl font-semibold text-slate-900">My Learning Community</h1>
        <p className="text-slate-600">
          Your account does not have Learning Community access yet. Ask a teacher or admin to enable it.
        </p>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 text-sm text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="p-6 md:p-10 max-w-5xl mx-auto space-y-6 pb-24"
      data-testid="lc-world-shell"
    >
      <div className="space-y-2">
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            data-testid="lc-exit"
            className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        )}
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          My Learning Community
        </h1>
        <p className="text-slate-600 max-w-xl">
          Explore the shared 3D build world in your browser.
        </p>
      </div>

      <div
        className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm"
        role="region"
        aria-label="World rules"
      >
        <h2 className="text-sm font-medium uppercase tracking-wide text-slate-500">
          Rules
        </h2>
        <p className="mt-2 text-slate-800">{RULES_COPY}</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-900 overflow-hidden min-h-[360px] h-[min(70vh,720px)]">
        <Suspense fallback={<div className="p-6 text-slate-200">Loading 3D world…</div>}>
          <VoxelWorld fetchTicket={fetchTicket} createClient={createClient} />
        </Suspense>
      </div>
    </div>
  );
}

export default LearningCommunityPage;
