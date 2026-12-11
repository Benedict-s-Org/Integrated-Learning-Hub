import { assertEquals } from "jsr:@std/assert@1.0.14";
import { createTicketStore, type AdminDb } from "./store.ts";

interface Call {
  table: string;
  op: "select" | "insert";
  columns?: string;
  count?: string;
  eq?: [string, string];
  gte?: [string, string];
  order?: [string, { ascending: boolean }];
  limit?: number;
  row?: Record<string, unknown>;
}

function fakeDb(script: {
  profiles?: { error: { message: string } | null; data: Record<string, unknown> | null }[];
  recent?: { data: { issued_at: string }[] | null; error: { message: string } | null; count: number | null };
  insertError?: { message: string } | null;
}): { db: AdminDb; calls: Call[] } {
  const calls: Call[] = [];
  let profileIdx = 0;
  const db: AdminDb = {
    from(table: string) {
      return {
        select(columns: string, options?: { count?: "exact" }) {
          const call: Call = { table, op: "select", columns, count: options?.count };
          calls.push(call);
          return {
            eq(column: string, value: string) {
              call.eq = [column, value];
              return {
                maybeSingle() {
                  const next = script.profiles?.[profileIdx++] ?? { data: null, error: null };
                  return Promise.resolve(next);
                },
                gte(column: string, value: string) {
                  call.gte = [column, value];
                  return {
                    order(column: string, options: { ascending: boolean }) {
                      call.order = [column, options];
                      return {
                        limit(n: number) {
                          call.limit = n;
                          return Promise.resolve(
                            script.recent ?? { data: [], error: null, count: 0 },
                          );
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
        insert(row: Record<string, unknown>) {
          calls.push({ table, op: "insert", row });
          return Promise.resolve({ error: script.insertError ?? null });
        },
      };
    },
  };
  return { db, calls };
}

Deno.test("loadProfile reads users and retries without status when that column is absent", async () => {
  const { db, calls } = fakeDb({
    profiles: [
      { data: null, error: { message: "column users.status does not exist" } },
      {
        data: {
          role: "user",
          username: "chan",
          can_access_learning_hub: true,
        },
        error: null,
      },
    ],
  });
  const store = createTicketStore(db);
  const profile = await store.loadProfile("user-1");
  assertEquals(profile, {
    role: "user",
    username: "chan",
    can_access_learning_hub: true,
    status: null,
    account_status: null,
  });
  assertEquals(calls.map((c) => c.columns), [
    "role, username, can_access_learning_hub, status",
    "role, username, can_access_learning_hub",
  ]);
  assertEquals(calls[0].table, "users");
  assertEquals(calls[0].eq, ["id", "user-1"]);
});

Deno.test("countRecentTickets queries voxel_sessions for the rolling window", async () => {
  const { db, calls } = fakeDb({
    recent: {
      data: [{ issued_at: "2026-12-11T00:00:00.000Z" }],
      error: null,
      count: 4,
    },
  });
  const store = createTicketStore(db);
  const recent = await store.countRecentTickets("user-1", "2026-12-10T23:59:00.000Z");
  assertEquals(recent, {
    count: 4,
    oldestIssuedAt: "2026-12-11T00:00:00.000Z",
  });
  assertEquals(calls[0], {
    table: "voxel_sessions",
    op: "select",
    columns: "issued_at",
    count: "exact",
    eq: ["user_id", "user-1"],
    gte: ["issued_at", "2026-12-10T23:59:00.000Z"],
    order: ["issued_at", { ascending: true }],
    limit: 10,
  });
});

Deno.test("insertSession and insertAudit write the service-role rows", async () => {
  const { db, calls } = fakeDb({});
  const store = createTicketStore(db);
  await store.insertSession({
    jti: "11111111-2222-4333-8444-555555555555",
    user_id: "user-1",
    role: "student",
    world: "lc-mvp",
    issued_at: "2026-12-11T00:00:00.000Z",
    expires_at: "2026-12-11T00:01:00.000Z",
  });
  await store.insertAudit({
    actor_user_id: "user-1",
    action: "voxel_ticket_issued",
    target_user_id: "user-1",
    metadata: { role: "student", world: "lc-mvp", jti: "11111111-2222-4333-8444-555555555555" },
  });
  assertEquals(calls[0].table, "voxel_sessions");
  assertEquals(calls[0].op, "insert");
  assertEquals(calls[1].table, "admin_audit_log");
  assertEquals(calls[1].row?.action, "voxel_ticket_issued");
});
