import { buildClaims, canAccessVoxel, sanitizeName, TICKET_TTL_SECONDS } from "./access.ts";
import type { VoxelProfile } from "./access.ts";
import { signTicket } from "./sign.ts";

export const DEFAULT_KID = "k2026-12";
export const DEFAULT_WS_URL = "/vx/ws/";
export const RATE_LIMIT_MAX = 10;
export const RATE_WINDOW_MS = 60_000;

export interface RecentTickets {
  count: number;
  oldestIssuedAt: string | null;
}

export interface SessionInsert {
  jti: string;
  user_id: string;
  role: string;
  world: string;
  issued_at: string;
  expires_at: string;
}

export interface AuditInsert {
  actor_user_id: string;
  action: string;
  target_user_id: string;
  metadata: { role: string; world: string; jti: string };
}

export interface TicketStore {
  loadProfile(userId: string): Promise<VoxelProfile | null>;
  countRecentTickets(userId: string, sinceIso: string): Promise<RecentTickets>;
  insertSession(row: SessionInsert): Promise<void>;
  insertAudit(row: AuditInsert): Promise<void>;
}

export interface HandlerDeps {
  getUser(jwt: string): Promise<{ userId: string | null }>;
  store: TicketStore;
  privateKey: string;
  kid?: string;
  wsUrl?: string;
  allowedOrigins?: string;
  now?: () => Date;
  newJti?: () => string;
}

function normalizeOrigin(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "").toLowerCase();
}

export function originAllowed(origin: string | null, allowlist: string | undefined): boolean {
  const entries = (allowlist ?? "")
    .split(",")
    .map(normalizeOrigin)
    .filter((entry) => entry.length > 0);
  if (entries.length === 0) return true;
  if (!origin) return false;
  return entries.includes(normalizeOrigin(origin));
}

export function retryAfterSeconds(oldestIssuedAt: string | null, now: Date): number {
  if (!oldestIssuedAt) return Math.ceil(RATE_WINDOW_MS / 1000);
  const oldestMs = Date.parse(oldestIssuedAt);
  if (Number.isNaN(oldestMs)) return Math.ceil(RATE_WINDOW_MS / 1000);
  const remaining = Math.ceil((oldestMs + RATE_WINDOW_MS - now.getTime()) / 1000);
  return Math.max(1, remaining);
}

function bearerToken(req: Request): string | null {
  const header = req.headers.get("Authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)/i);
  return match?.[1] ?? null;
}

function applyCors(headers: Headers, req: Request, deps: HandlerDeps, allowed: boolean): void {
  const configured = (deps.allowedOrigins ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "authorization, x-client-info, apikey, content-type",
  );
  if (configured.length === 0) {
    headers.set("Access-Control-Allow-Origin", "*");
    return;
  }
  const origin = req.headers.get("Origin");
  if (allowed && origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
}

function jsonResponse(
  req: Request,
  deps: HandlerDeps,
  body: unknown,
  status: number,
  extra?: HeadersInit,
): Response {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  const originOk = status !== 403 || bodyError(body) !== "origin_not_allowed";
  applyCors(headers, req, deps, originOk);
  return new Response(JSON.stringify(body), { status, headers });
}

function bodyError(body: unknown): string | null {
  if (body && typeof body === "object" && "error" in body) {
    const value = (body as { error?: unknown }).error;
    return typeof value === "string" ? value : null;
  }
  return null;
}

export async function handleVoxelTicket(req: Request, deps: HandlerDeps): Promise<Response> {
  const origin = req.headers.get("Origin");
  const originOk = originAllowed(origin, deps.allowedOrigins);

  if (req.method === "OPTIONS") {
    if (!originOk) {
      return jsonResponse(req, deps, { error: "origin_not_allowed" }, 403);
    }
    const headers = new Headers();
    applyCors(headers, req, deps, true);
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== "POST") {
    return jsonResponse(req, deps, { error: "method_not_allowed" }, 405);
  }

  if (!originOk) {
    return jsonResponse(req, deps, { error: "origin_not_allowed" }, 403);
  }

  const jwt = bearerToken(req);
  if (!jwt) {
    return jsonResponse(req, deps, { error: "invalid_session" }, 401);
  }

  let userId: string | null = null;
  try {
    userId = (await deps.getUser(jwt)).userId;
  } catch {
    return jsonResponse(req, deps, { error: "invalid_session" }, 401);
  }
  if (!userId) {
    return jsonResponse(req, deps, { error: "invalid_session" }, 401);
  }

  let profile: VoxelProfile | null;
  try {
    profile = await deps.store.loadProfile(userId);
  } catch {
    console.warn("[voxelize-ticket] profile load failed");
    return jsonResponse(req, deps, { error: "profile_unavailable" }, 503);
  }
  if (!profile) {
    return jsonResponse(req, deps, { error: "no_access" }, 403);
  }

  const decision = canAccessVoxel(profile);
  if (!decision.ok) {
    if (decision.error === "invalid_role") {
      console.warn("[voxelize-ticket] invalid_role", { userId, role: profile.role });
    }
    const error = decision.error === "invalid_role" ? "no_access" : decision.error;
    return jsonResponse(req, deps, { error }, 403);
  }

  const now = deps.now?.() ?? new Date();
  const sinceIso = new Date(now.getTime() - RATE_WINDOW_MS).toISOString();
  let recent;
  try {
    recent = await deps.store.countRecentTickets(userId, sinceIso);
  } catch {
    console.warn("[voxelize-ticket] rate limit query failed");
    return jsonResponse(req, deps, { error: "ticket_store_unavailable" }, 503);
  }
  if (recent.count >= RATE_LIMIT_MAX) {
    const retryAfter = retryAfterSeconds(recent.oldestIssuedAt, now);
    return jsonResponse(req, deps, { error: "rate_limited" }, 429, {
      "Retry-After": String(retryAfter),
    });
  }

  if (!deps.privateKey?.trim()) {
    console.warn("[voxelize-ticket] missing VOXEL_TICKET_PRIVATE_KEY");
    return jsonResponse(req, deps, { error: "ticket_signing_unavailable" }, 503);
  }

  const iat = Math.floor(now.getTime() / 1000);
  const jti = deps.newJti?.() ?? crypto.randomUUID();
  const name = sanitizeName(profile.username, userId);
  const claims = buildClaims({
    sub: userId,
    name,
    role: decision.role,
    iat,
    jti,
  });

  let ticket: string;
  try {
    const kid = deps.kid?.trim() || DEFAULT_KID;
    ticket = await signTicket(claims, deps.privateKey, kid);
  } catch {
    console.warn("[voxelize-ticket] sign failed");
    return jsonResponse(req, deps, { error: "ticket_signing_unavailable" }, 503);
  }

  const issuedAt = new Date(iat * 1000).toISOString();
  const expiresAt = new Date((iat + TICKET_TTL_SECONDS) * 1000).toISOString();
  try {
    await deps.store.insertSession({
      jti,
      user_id: userId,
      role: decision.role,
      world: claims.world,
      issued_at: issuedAt,
      expires_at: expiresAt,
    });
  } catch {
    console.warn("[voxelize-ticket] session insert failed");
    return jsonResponse(req, deps, { error: "ticket_store_unavailable" }, 503);
  }

  try {
    await deps.store.insertAudit({
      actor_user_id: userId,
      action: "voxel_ticket_issued",
      target_user_id: userId,
      metadata: { role: decision.role, world: claims.world, jti },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "audit insert failed";
    console.warn("[voxelize-ticket] audit insert failed", message);
  }

  const wsUrl = deps.wsUrl?.trim() || DEFAULT_WS_URL;
  return jsonResponse(req, deps, {
    ticket,
    wsUrl,
    world: claims.world,
    expiresAt,
  }, 200);
}
