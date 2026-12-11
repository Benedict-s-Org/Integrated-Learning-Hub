/** Pure access gate and ticket claim builders for voxelize-ticket. */

export const VOXEL_WORLD = "lc-mvp" as const;
export const TICKET_TTL_SECONDS = 60;
export const NAME_MAX = 20;

export type VoxelTicketRole = "student" | "class_staff" | "admin";

export interface VoxelProfile {
  role: string | null;
  username?: string | null;
  can_access_learning_hub?: boolean | null;
  status?: string | null;
  account_status?: string | null;
}

export type AccessDecision =
  | { ok: true; role: VoxelTicketRole }
  | { ok: false; error: "account_suspended" | "no_access" | "invalid_role" };

export interface TicketClaims {
  iss: "lh-hub";
  aud: "lc-voxel";
  sub: string;
  name: string;
  role: VoxelTicketRole;
  world: typeof VOXEL_WORLD;
  iat: number;
  nbf: number;
  exp: number;
  jti: string;
}

export interface TicketClaimsInput {
  sub: string;
  name: string;
  role: VoxelTicketRole;
  iat: number;
  jti: string;
}

const SUSPENDED = new Set(["suspended", "disabled", "inactive", "banned"]);

function accountState(profile: VoxelProfile): string {
  const raw = [profile.status, profile.account_status].find((value) => {
    return value != null && String(value).trim() !== "";
  });
  return raw == null ? "" : String(raw).trim().toLowerCase();
}

/** Hub `user` / `student` rows are issued as ticket role `student`. */
export function canAccessVoxel(profile: VoxelProfile): AccessDecision {
  if (SUSPENDED.has(accountState(profile))) {
    return { ok: false, error: "account_suspended" };
  }

  const role = (profile.role ?? "").trim();
  if (role === "admin" || role === "class_staff") {
    return { ok: true, role };
  }
  if (role === "user" || role === "student") {
    if (profile.can_access_learning_hub === true) {
      return { ok: true, role: "student" };
    }
    return { ok: false, error: "no_access" };
  }
  return { ok: false, error: "invalid_role" };
}

export function sanitizeName(raw: string | null | undefined, sub: string): string {
  const cleaned = (raw ?? "").trim().replace(/[^A-Za-z0-9_]/g, "_").slice(0, NAME_MAX);
  if (cleaned.length > 0) return cleaned;
  const suffix = (sub ?? "").slice(0, 8).replace(/[^A-Za-z0-9_]/g, "");
  return `user_${suffix || "unknown"}`.slice(0, NAME_MAX);
}

export function buildClaims(input: TicketClaimsInput): TicketClaims {
  return {
    iss: "lh-hub",
    aud: "lc-voxel",
    sub: input.sub,
    name: input.name,
    role: input.role,
    world: VOXEL_WORLD,
    iat: input.iat,
    nbf: input.iat,
    exp: input.iat + TICKET_TTL_SECONDS,
    jti: input.jti,
  };
}
