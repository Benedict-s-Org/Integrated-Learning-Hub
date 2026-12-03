import { describe, expect, it } from 'vitest';

/** Mirrors AuthContext isAdmin = sessionAdmin && !isUserView. */
function isAdminView(sessionRole: string | undefined, isUserView: boolean): boolean {
  return sessionRole === 'admin' && !isUserView;
}

/** Mirrors UnifiedNavigation Assignments gate (desktop sidebar): !isAdmin. */
function shouldShowAssignmentsNav(sessionRole: string | undefined, isUserView: boolean): boolean {
  return !isAdminView(sessionRole, isUserView);
}

/** Mirrors NavigationSettingsContext admin short-circuit. */
function isItemVisibleAdminShortCircuit(
  targetRole: string | undefined,
  isUserView: boolean,
): boolean {
  return targetRole === 'admin' && !isUserView;
}

describe('Switch to User — Assignments nav gate', () => {
  it('hides Assignments for admin while not in user view', () => {
    expect(shouldShowAssignmentsNav('admin', false)).toBe(false);
  });

  it('shows Assignments while Switch to User is on', () => {
    expect(shouldShowAssignmentsNav('admin', true)).toBe(true);
  });

  it('shows Assignments for real students', () => {
    expect(shouldShowAssignmentsNav('user', false)).toBe(true);
    expect(shouldShowAssignmentsNav('user', true)).toBe(true);
  });
});

describe('Switch to User — nav visibility short-circuit', () => {
  it('admin view still sees everything via short-circuit', () => {
    expect(isItemVisibleAdminShortCircuit('admin', false)).toBe(true);
  });

  it('does not short-circuit while Switch to User is on even if role string is admin', () => {
    expect(isItemVisibleAdminShortCircuit('admin', true)).toBe(false);
  });

  it('spoofed student role never short-circuits', () => {
    expect(isItemVisibleAdminShortCircuit('user', true)).toBe(false);
  });
});
