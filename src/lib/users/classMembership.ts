/**
 * Equal multi-class membership helpers (users.classes text[]).
 * Aligns with users.ecas[] — no primary/secondary class.
 * Accepts legacy `class` string for pre-migration compatibility.
 */

export type ClassCarrier = {
  classes?: string[] | null;
  class?: string | null;
  class_name?: string | null;
};

/** Trim, drop empties, dedupe (order preserved by first occurrence). */
export function normalizeClasses(
  input?: string | string[] | null,
): string[] {
  const raw = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? [input]
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const name = (item || '').trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

/** Prefer `classes[]`; fall back to legacy single `class` / `class_name`. */
export function getUserClasses(user: ClassCarrier | null | undefined): string[] {
  if (!user) return [];
  const fromArray = normalizeClasses(user.classes);
  if (fromArray.length > 0) return fromArray;
  return normalizeClasses(user.class ?? user.class_name ?? null);
}

export function userBelongsToClass(
  user: ClassCarrier | null | undefined,
  className: string | null | undefined,
): boolean {
  const target = (className || '').trim();
  if (!target) return false;
  return getUserClasses(user).includes(target);
}

export function userClassesOverlap(
  user: ClassCarrier | null | undefined,
  classNames: string[] | null | undefined,
): boolean {
  if (!classNames || classNames.length === 0) return false;
  const set = new Set(normalizeClasses(classNames));
  return getUserClasses(user).some((c) => set.has(c));
}

export function formatClassesLabel(
  userOrClasses: ClassCarrier | string[] | null | undefined,
  emptyLabel = 'Unassigned',
): string {
  const list = Array.isArray(userOrClasses)
    ? normalizeClasses(userOrClasses)
    : getUserClasses(userOrClasses);
  return list.length > 0 ? list.join(', ') : emptyLabel;
}

/** True when every class name looks archived (or list empty with archived-only legacy). */
export function allUserClassesArchived(
  user: ClassCarrier | null | undefined,
  isArchived: (name: string, archivedList?: string[]) => boolean,
  archivedList?: string[],
): boolean {
  const list = getUserClasses(user);
  if (list.length === 0) return false;
  return list.every((name) => isArchived(name, archivedList));
}

export function anyUserClassArchived(
  user: ClassCarrier | null | undefined,
  isArchived: (name: string, archivedList?: string[]) => boolean,
  archivedList?: string[],
): boolean {
  return getUserClasses(user).some((name) => isArchived(name, archivedList));
}

/** Active (non-archived) class names for a user. */
export function getActiveUserClasses(
  user: ClassCarrier | null | undefined,
  isArchived: (name: string, archivedList?: string[]) => boolean,
  archivedList?: string[],
): string[] {
  return getUserClasses(user).filter((name) => !isArchived(name, archivedList));
}

/** Unique class names across many user rows (for roster / filter dropdowns). */
export function distinctClassNamesFromUsers(
  users: ClassCarrier[] | null | undefined,
): string[] {
  const seen = new Set<string>();
  for (const u of users || []) {
    for (const c of getUserClasses(u)) seen.add(c);
  }
  return [...seen].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
