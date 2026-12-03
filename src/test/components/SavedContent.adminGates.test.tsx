import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SavedContent from '../../components/SavedContent/SavedContent';

const authState = {
  isAdmin: false,
  user: { id: 'student-1', role: 'user', username: '4atest' },
};

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { getSession: vi.fn(), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) },
  },
}));

vi.mock('../../integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { getSession: vi.fn(), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) },
  },
}));

vi.mock('../../components/MemorizationAssignment/MemorizationAssignment', () => ({
  default: () => null,
}));

vi.mock('../../context/AppContext', () => ({
  useAppContext: () => ({
    savedContents: [
      {
        id: 'c1',
        title: 'RD7 Part C',
        originalText: 'Hello world',
        selectedWordIndices: [0],
        createdAt: new Date('2026-12-01T00:00:00Z'),
        isPublished: false,
        practiceMode: 'memorization,shuffledGame,dictation',
        practiceModes: ['memorization', 'shuffledGame', 'dictation'],
      },
    ],
    updateSavedContentTitle: vi.fn(),
    deleteSavedContent: vi.fn(),
    publishSavedContent: vi.fn(),
    saveLimit: null,
    currentSaveCount: 1,
  }),
}));

describe('SavedContent Switch to User admin gates', () => {
  it('hides Create New / Edit / Assign / Publish / Delete in student view', () => {
    authState.isAdmin = false;
    render(
      <SavedContent
        onLoadContent={vi.fn()}
        onCreateNew={vi.fn()}
        onEditContent={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: /create new/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /assign/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /publish/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /classic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /game/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dictation/i })).toBeInTheDocument();
  });

  it('shows admin management actions when isAdmin', () => {
    authState.isAdmin = true;
    render(
      <SavedContent
        onLoadContent={vi.fn()}
        onCreateNew={vi.fn()}
        onEditContent={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /create new/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^edit$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /assign/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /publish/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
  });
});
