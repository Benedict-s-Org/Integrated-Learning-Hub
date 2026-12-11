/**
 * DEV / Playwright-only Learning Community harness.
 * Served at /voxel-e2e when `VITE_VOXEL_E2E=1` (see vite.config.ts).
 *
 * Query params:
 *   signedIn=0|1 (default 1)
 *   role=student|class_staff|admin|user (default student)
 *   access=0|1   (can_access_learning_hub; default 1 for student, ignored for staff/admin)
 *   sub=<uuid>   (stable user id for ticket minting / session replace)
 *   name=<name>  (display / ticket name, sanitized server-side)
 */
import { useCallback, useMemo } from 'react';
import { LearningCommunityPage } from '@/pages/LearningCommunityPage';
import type { AuthContextType, UserProfile } from '@/types';
import { AuthContext } from '@/context/AuthContext';
import type { VoxelTicketPayload } from '@/services/voxelTicketService';

type TicketRole = 'student' | 'class_staff' | 'admin';

function readParams() {
  const q = new URLSearchParams(window.location.search);
  const signedIn = q.get('signedIn') !== '0';
  const roleRaw = (q.get('role') || 'student').toLowerCase();
  const role: UserProfile['role'] =
    roleRaw === 'admin'
      ? 'admin'
      : roleRaw === 'class_staff'
        ? 'class_staff'
        : 'user';
  const ticketRole: TicketRole =
    roleRaw === 'admin' ? 'admin' : roleRaw === 'class_staff' ? 'class_staff' : 'student';
  const accessDefault = role === 'admin' || role === 'class_staff' ? true : true;
  const access = q.get('access') == null ? accessDefault : q.get('access') !== '0';
  const sub =
    q.get('sub') ||
    `00000000-0000-4000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`;
  const name = (q.get('name') || `e2e_${ticketRole}`).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 20);
  return { signedIn, role, ticketRole, access, sub, name };
}

function buildProfile(p: ReturnType<typeof readParams>): UserProfile {
  return {
    id: p.sub,
    username: p.name,
    role: p.role,
    email: `${p.name}@e2e.test`,
    display_name: p.name,
    force_password_change: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    can_access_learning_hub: p.access,
  };
}

async function mintTicket(body: {
  sub: string;
  name: string;
  role: TicketRole;
}): Promise<VoxelTicketPayload> {
  const res = await fetch('/e2e-mint/mint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`E2E mint failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as VoxelTicketPayload;
}

export function E2eHarness() {
  const params = useMemo(() => readParams(), []);
  const user = useMemo(
    () => (params.signedIn ? buildProfile(params) : null),
    [params],
  );

  const fetchTicket = useCallback(async () => {
    return mintTicket({
      sub: params.sub,
      name: params.name,
      role: params.ticketRole,
    });
  }, [params]);

  const authValue = useMemo<AuthContextType>(() => {
    const noopAsync = async () => undefined;
    const noopResult = async () => ({ error: null as Error | null });
    return {
      user,
      profile: user,
      session: null,
      loading: false,
      isLoading: false,
      profileLoaded: true,
      signIn: async () => ({ error: null }),
      signOut: noopAsync,
      changePassword: noopResult,
      isAdmin: user?.role === 'admin',
      isClassStaff: user?.role === 'class_staff',
      isStaff: user?.role === 'admin' || user?.role === 'class_staff',
      isUserView: false,
      toggleViewMode: () => undefined,
      refreshUserViewTarget: noopAsync,
      applyUserViewPermissions: () => undefined,
      isMobileEmulator: false,
      setIsMobileEmulator: () => undefined,
      accentPreference: 'en-GB',
      voicePreference: null,
      updateAccentPreference: noopAsync,
      updateVoicePreference: noopAsync,
      impersonatedAdminId: null,
      setImpersonatedAdminId: () => undefined,
      isImpersonating: false,
      realUser: user,
      realIsAdmin: user?.role === 'admin',
      realIsSuperAdmin: false,
      realIsSuperAdminLoading: false,
    };
  }, [user]);

  return (
    <AuthContext.Provider value={authValue}>
      <div data-testid="voxel-e2e-harness" data-role={params.ticketRole} data-sub={params.sub}>
        <LearningCommunityPage
          fetchTicket={fetchTicket}
          forceDesktopPlay
          onExit={() => {
            window.location.assign('/voxel-e2e?signedIn=0');
          }}
        />
      </div>
    </AuthContext.Provider>
  );
}

export default E2eHarness;
