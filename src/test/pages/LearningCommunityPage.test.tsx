import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const authState: { user: Record<string, unknown> | null } = { user: null };

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../../voxel/VoxelWorld', () => ({
  default: function MockVoxelWorld() {
    return <div data-testid="voxel-world">Mock Voxel World</div>;
  },
  VoxelWorld: function MockVoxelWorldNamed() {
    return <div data-testid="voxel-world">Mock Voxel World</div>;
  },
}));

import {
  LearningCommunityPage,
  supportsDesktopVoxelPlay,
} from '../../pages/LearningCommunityPage';

function stubMatchMedia(overrides: { fine?: boolean; hover?: boolean }) {
  const fine = overrides.fine ?? true;
  const hover = overrides.hover ?? true;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches:
        query.includes('pointer: fine')
          ? fine
          : query.includes('hover: hover')
            ? hover
            : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

describe('supportsDesktopVoxelPlay', () => {
  afterEach(() => {
    stubMatchMedia({ fine: true, hover: true });
  });

  it('returns true when fine pointer and hover are available', () => {
    stubMatchMedia({ fine: true, hover: true });
    expect(supportsDesktopVoxelPlay()).toBe(true);
  });

  it('returns false on touch-only / coarse pointer devices', () => {
    stubMatchMedia({ fine: false, hover: false });
    expect(supportsDesktopVoxelPlay()).toBe(false);
  });
});

describe('LearningCommunityPage', () => {
  beforeEach(() => {
    authState.user = null;
    stubMatchMedia({ fine: true, hover: true });
  });

  it('shows signed-out message when there is no user', () => {
    render(<LearningCommunityPage />);
    expect(screen.getByText('Sign in to enter My Learning Community.')).toBeInTheDocument();
    expect(screen.queryByTestId('voxel-world')).not.toBeInTheDocument();
  });

  it('shows access-denied view when user lacks Learning Community access', () => {
    authState.user = {
      id: 'u1',
      role: 'student',
      can_access_learning_hub: false,
    };
    render(<LearningCommunityPage />);
    expect(
      screen.getByText(
        /Your account does not have Learning Community access yet/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('voxel-world')).not.toBeInTheDocument();
    expect(screen.queryByText(/Join credentials/i)).not.toBeInTheDocument();
  });

  it('allows admin without can_access_learning_hub flag', async () => {
    authState.user = {
      id: 'admin1',
      role: 'admin',
      can_access_learning_hub: false,
    };
    render(<LearningCommunityPage />);
    expect(await screen.findByTestId('voxel-world')).toBeInTheDocument();
  });

  it('allows class_staff without can_access_learning_hub flag', async () => {
    authState.user = {
      id: 'staff1',
      role: 'class_staff',
      can_access_learning_hub: false,
    };
    render(<LearningCommunityPage />);
    expect(await screen.findByTestId('voxel-world')).toBeInTheDocument();
  });

  it('allows students with can_access_learning_hub and shows rules + VoxelWorld', async () => {
    authState.user = {
      id: 's1',
      role: 'student',
      can_access_learning_hub: true,
    };
    render(<LearningCommunityPage />);

    expect(
      screen.getByText(
        'Build only inside colored Build Zones. You can only remove blocks you placed. Press Esc to release the mouse.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByTestId('voxel-world')).toBeInTheDocument();
    expect(screen.queryByText(/Join credentials/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/one-time password/i)).not.toBeInTheDocument();
    // Legacy native-client mint UI must be gone (Route B embed).
    expect(screen.queryByText(/native client credentials/i)).not.toBeInTheDocument();
  });

  it('shows computer required message instead of VoxelWorld on touch-only devices', async () => {
    stubMatchMedia({ fine: false, hover: false });
    authState.user = {
      id: 's1',
      role: 'student',
      can_access_learning_hub: true,
    };
    render(<LearningCommunityPage />);

    expect(
      screen.getByText('Please use a computer with a keyboard and mouse.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('voxel-world')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText(/Loading 3D world/i)).not.toBeInTheDocument();
    });
  });

  it('renders Back when onExit is provided for access-denied', () => {
    authState.user = {
      id: 'u1',
      role: 'student',
      can_access_learning_hub: false,
    };
    const onExit = vi.fn();
    render(<LearningCommunityPage onExit={onExit} />);
    expect(screen.getByRole('button', { name: /back/i })).toBeInTheDocument();
  });
});
