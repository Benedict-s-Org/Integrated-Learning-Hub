import { describe, expect, it } from 'vitest';

/** Mirrors AuthContext effectiveUser Switch-to-User spoof rules. */
function buildEffectiveUser(args: {
  sessionRole: 'admin' | 'user';
  isUserView: boolean;
  testUserId: string | null;
  sessionUsername: string;
}) {
  const sessionUser = {
    id: 'admin-id',
    username: args.sessionUsername,
    role: args.sessionRole,
    display_name: args.sessionUsername,
  };

  if (sessionUser.role === 'admin' && args.isUserView) {
    return {
      ...sessionUser,
      ...(args.testUserId ? { id: args.testUserId } : {}),
      username: '4atest',
      display_name: 'test',
      role: 'user' as const,
    };
  }
  return sessionUser;
}

describe('Switch to User effective role spoof', () => {
  it('forces role=user and 4atest identity even before testUserId loads', () => {
    const user = buildEffectiveUser({
      sessionRole: 'admin',
      isUserView: true,
      testUserId: null,
      sessionUsername: 'benedictcftsang',
    });
    expect(user.role).toBe('user');
    expect(user.username).toBe('4atest');
    expect(user.id).toBe('admin-id'); // id waits for prefetch
  });

  it('applies student id once prefetch completes', () => {
    const user = buildEffectiveUser({
      sessionRole: 'admin',
      isUserView: true,
      testUserId: 'student-uuid',
      sessionUsername: 'benedictcftsang',
    });
    expect(user.role).toBe('user');
    expect(user.id).toBe('student-uuid');
  });

  it('keeps admin identity when not in user view', () => {
    const user = buildEffectiveUser({
      sessionRole: 'admin',
      isUserView: false,
      testUserId: 'student-uuid',
      sessionUsername: 'benedictcftsang',
    });
    expect(user.role).toBe('admin');
    expect(user.username).toBe('benedictcftsang');
  });
});
