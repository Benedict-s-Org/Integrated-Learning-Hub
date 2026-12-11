import { assert, assertEquals } from "jsr:@std/assert@1.0.14";
import { exportPKCS8, exportSPKI, generateKeyPair, importSPKI, jwtVerify } from "npm:jose@5.9.6";
import type { VoxelProfile } from "./access.ts";
import { handleVoxelTicket, type HandlerDeps, type TicketStore } from "./handler.ts";

const NOW = new Date("2026-12-11T00:00:00.000Z");
const IAT = Math.floor(NOW.getTime() / 1000);
const JTI = "11111111-2222-4333-8444-555555555555";
const STUDENT_ID = "3b0f1234-5678-4abc-8def-0123456789ab";
const STAFF_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ADMIN_ID = "abcdef12-3456-4789-a012-3456789abcde";

const keys = await (async () => {
  const { privateKey, publicKey } = await generateKeyPair("EdDSA", { extractable: true });
  const privatePem = await exportPKCS8(privateKey);
  const publicPem = await exportSPKI(publicKey);
  return {
    privatePem,
    publicKey: await importSPKI(publicPem, "EdDSA"),
  };
})();

interface Harness {
  deps: HandlerDeps;
  sessions: unknown[];
  audits: unknown[];
  getUserCalls: string[];
  rateQueries: { userId: string; sinceIso: string }[];
}

function harness(options: {
  userId?: string | null;
  authThrows?: boolean;
  profile?: VoxelProfile | null;
  profileThrows?: boolean;
  recentCount?: number;
  oldestIssuedAt?: string | null;
  rateThrows?: boolean;
  insertThrows?: boolean;
  auditThrows?: boolean;
  privateKey?: string;
  allowedOrigins?: string;
  wsUrl?: string;
  kid?: string;
}): Harness {
  const sessions: unknown[] = [];
  const audits: unknown[] = [];
  const getUserCalls: string[] = [];
  const rateQueries: { userId: string; sinceIso: string }[] = [];
  const store: TicketStore = {
    loadProfile: async () => {
      if (options.profileThrows) throw new Error("profile down");
      return options.profile === undefined ? null : options.profile;
    },
    countRecentTickets: async (userId, sinceIso) => {
      rateQueries.push({ userId, sinceIso });
      if (options.rateThrows) throw new Error("rate down");
      return {
        count: options.recentCount ?? 0,
        oldestIssuedAt: options.oldestIssuedAt ?? null,
      };
    },
    insertSession: async (row) => {
      if (options.insertThrows) throw new Error("insert down");
      sessions.push(row);
    },
    insertAudit: async (row) => {
      if (options.auditThrows) throw new Error("audit down");
      audits.push(row);
    },
  };
  const deps: HandlerDeps = {
    getUser: async (jwt) => {
      getUserCalls.push(jwt);
      if (options.authThrows) throw new Error("bad jwt");
      return { userId: options.userId ?? null };
    },
    store,
    privateKey: options.privateKey ?? "",
    kid: options.kid ?? "k-test",
    wsUrl: options.wsUrl ?? "wss://play.example/vx/ws/",
    allowedOrigins: options.allowedOrigins,
    now: () => NOW,
    newJti: () => JTI,
  };
  return { deps, sessions, audits, getUserCalls, rateQueries };
}

function post(headers: HeadersInit = {}, body?: string): Request {
  return new Request("https://hub.example/functions/v1/voxelize-ticket", {
    method: "POST",
    headers,
    body,
  });
}

Deno.test("401 when the Authorization bearer JWT is missing", async () => {
  const { deps, sessions } = harness({ userId: STUDENT_ID });
  const res = await handleVoxelTicket(post(), deps);
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { error: "invalid_session" });
  assertEquals(sessions.length, 0);
});

Deno.test("401 when getUser rejects the JWT", async () => {
  const { deps } = harness({ userId: null });
  const res = await handleVoxelTicket(post({ Authorization: "Bearer not-a-jwt" }), deps);
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { error: "invalid_session" });
});

Deno.test("403 no_access when the signed-in user cannot enter Learning Community", async () => {
  const { deps, sessions } = harness({
    userId: STUDENT_ID,
    profile: { role: "user", username: "chan", can_access_learning_hub: false },
  });
  const res = await handleVoxelTicket(post({ Authorization: "Bearer good" }), deps);
  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "no_access" });
  assertEquals(sessions.length, 0);
});

Deno.test("403 account_suspended when the users status is suspended", async () => {
  const { deps } = harness({
    userId: ADMIN_ID,
    profile: {
      role: "admin",
      username: "root",
      can_access_learning_hub: true,
      status: "suspended",
    },
  });
  const res = await handleVoxelTicket(post({ Authorization: "Bearer good" }), deps);
  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "account_suspended" });
});

Deno.test("403 origin_not_allowed when Origin is outside HUB_ALLOWED_ORIGINS", async () => {
  const { deps, getUserCalls } = harness({
    userId: STUDENT_ID,
    allowedOrigins: "https://learninghub.benedicttsang.uk, http://localhost:5173",
    profile: { role: "admin", username: "root", can_access_learning_hub: true },
    privateKey: keys.privatePem,
  });
  const res = await handleVoxelTicket(
    post({
      Authorization: "Bearer good",
      Origin: "https://evil.example",
    }),
    deps,
  );
  assertEquals(res.status, 403);
  assertEquals(await res.json(), { error: "origin_not_allowed" });
  assertEquals(getUserCalls, []);
});

async function expectTicket(options: {
  userId: string;
  profile: VoxelProfile;
  name: string;
  role: "student" | "class_staff" | "admin";
}) {
  const { deps, sessions, audits } = harness({
    userId: options.userId,
    profile: options.profile,
    privateKey: keys.privatePem,
    recentCount: 0,
  });
  const res = await handleVoxelTicket(
    post(
      { Authorization: "Bearer session-jwt" },
      JSON.stringify({ client_id: "forged-client", sub: "00000000-0000-4000-8000-000000000000" }),
    ),
    deps,
  );
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.world, "lc-mvp");
  assertEquals(body.wsUrl, "wss://play.example/vx/ws/");
  assertEquals(body.expiresAt, "2026-12-11T00:01:00.000Z");
  assert(typeof body.ticket === "string" && body.ticket.split(".").length === 3);

  const { payload, protectedHeader } = await jwtVerify(body.ticket, keys.publicKey, {
    issuer: "lh-hub",
    audience: "lc-voxel",
    currentDate: NOW,
  });
  assertEquals(protectedHeader.alg, "EdDSA");
  assertEquals(protectedHeader.kid, "k-test");
  assertEquals(payload.sub, options.userId);
  assertEquals(payload.name, options.name);
  assertEquals(payload.role, options.role);
  assertEquals(payload.world, "lc-mvp");
  assertEquals(payload.iat, IAT);
  assertEquals(payload.nbf, IAT);
  assertEquals(payload.exp, IAT + 60);
  assertEquals(payload.jti, JTI);
  assertEquals(payload.email, undefined);

  assertEquals(sessions, [{
    jti: JTI,
    user_id: options.userId,
    role: options.role,
    world: "lc-mvp",
    issued_at: "2026-12-11T00:00:00.000Z",
    expires_at: "2026-12-11T00:01:00.000Z",
  }]);
  assertEquals(audits, [{
    actor_user_id: options.userId,
    action: "voxel_ticket_issued",
    target_user_id: options.userId,
    metadata: { role: options.role, world: "lc-mvp", jti: JTI },
  }]);
}

Deno.test("200 student ticket uses sanitized name and ignores client_id", async () => {
  await expectTicket({
    userId: STUDENT_ID,
    profile: { role: "user", username: "Chan Tai-Man", can_access_learning_hub: true },
    name: "Chan_Tai_Man",
    role: "student",
  });
});

Deno.test("200 class_staff ticket is issued without the learning-hub flag", async () => {
  await expectTicket({
    userId: STAFF_ID,
    profile: { role: "class_staff", username: "Sam-O'Neil", can_access_learning_hub: false },
    name: "Sam_O_Neil",
    role: "class_staff",
  });
});

Deno.test("200 admin ticket falls back when username is empty", async () => {
  await expectTicket({
    userId: ADMIN_ID,
    profile: { role: "admin", username: "   ", can_access_learning_hub: false },
    name: "user_abcdef12",
    role: "admin",
  });
});

Deno.test("429 when the user already has 10 tickets in the rolling 60 seconds", async () => {
  const oldest = new Date(NOW.getTime() - 50_000).toISOString();
  const { deps, sessions, rateQueries } = harness({
    userId: STUDENT_ID,
    profile: { role: "user", username: "chan", can_access_learning_hub: true },
    recentCount: 10,
    oldestIssuedAt: oldest,
    privateKey: "",
  });
  const res = await handleVoxelTicket(post({ Authorization: "Bearer good" }), deps);
  assertEquals(res.status, 429);
  assertEquals(await res.json(), { error: "rate_limited" });
  assertEquals(res.headers.get("Retry-After"), "10");
  assertEquals(sessions.length, 0);
  assertEquals(rateQueries, [{
    userId: STUDENT_ID,
    sinceIso: new Date(NOW.getTime() - 60_000).toISOString(),
  }]);
});

Deno.test("503 when voxel_sessions insert fails and the ticket is not returned", async () => {
  const { deps, audits } = harness({
    userId: STUDENT_ID,
    profile: { role: "user", username: "chan", can_access_learning_hub: true },
    privateKey: keys.privatePem,
    insertThrows: true,
  });
  const res = await handleVoxelTicket(post({ Authorization: "Bearer good" }), deps);
  assertEquals(res.status, 503);
  const body = await res.json();
  assertEquals(body.error, "ticket_store_unavailable");
  assertEquals(body.ticket, undefined);
  assertEquals(audits.length, 0);
});

Deno.test("audit insert failure still returns the ticket", async () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  try {
    const { deps } = harness({
      userId: STUDENT_ID,
      profile: { role: "user", username: "chan", can_access_learning_hub: true },
      privateKey: keys.privatePem,
      auditThrows: true,
    });
    const res = await handleVoxelTicket(post({ Authorization: "Bearer good" }), deps);
    assertEquals(res.status, 200);
    const body = await res.json();
    assert(typeof body.ticket === "string");
    assert(
      warnings.some((line) => String(line[0]).includes("audit")),
      "expected a warning about the audit insert",
    );
  } finally {
    console.warn = original;
  }
});
