import { describe, expect, it } from 'vitest';

/** Mirrors UnifiedNavigation Assignments gate (desktop sidebar). */
function shouldShowAssignmentsNav(isUserView: boolean, role: string | undefined): boolean {
  return Boolean(isUserView || role !== 'admin');
}

describe('Switch to User — Assignments nav gate', () => {
  it('hides Assignments for admin while not in user view', () => {
    expect(shouldShowAssignmentsNav(false, 'admin')).toBe(false);
  });

  it('shows Assignments while Switch to User is on even if spoof role is still admin', () => {
    expect(shouldShowAssignmentsNav(true, 'admin')).toBe(true);
  });

  it('shows Assignments for spoofed or real student', () => {
    expect(shouldShowAssignmentsNav(true, 'user')).toBe(true);
    expect(shouldShowAssignmentsNav(false, 'user')).toBe(true);
  });
});
