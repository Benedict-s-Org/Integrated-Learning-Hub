import type { VoxelProfile } from "./access.ts";
import type { AuditInsert, RecentTickets, SessionInsert, TicketStore } from "./handler.ts";

type QueryError = { message?: string } | null;

export interface AdminDb {
  from(table: string): {
    select(
      columns: string,
      options?: { count?: "exact" },
    ): {
      eq(column: string, value: string): {
        maybeSingle(): Promise<{ data: Record<string, unknown> | null; error: QueryError }>;
        gte(column: string, value: string): {
          order(column: string, options: { ascending: boolean }): {
            limit(n: number): PromiseLike<{
              data: { issued_at: string }[] | null;
              error: QueryError;
              count: number | null;
            }>;
          };
        };
      };
    };
    insert(row: Record<string, unknown>): PromiseLike<{ error: QueryError }>;
  };
}

const PROFILE_WITH_STATUS = "role, username, can_access_learning_hub, status";
const PROFILE_COLUMNS = "role, username, can_access_learning_hub";

export function missingStatusColumn(message: string): boolean {
  const text = message.toLowerCase();
  if (!text.includes("status")) return false;
  return text.includes("does not exist") ||
    text.includes("schema cache") ||
    text.includes("could not find");
}

function toProfile(data: Record<string, unknown>): VoxelProfile {
  return {
    role: (data.role as string | null) ?? null,
    username: (data.username as string | null) ?? null,
    can_access_learning_hub: (data.can_access_learning_hub as boolean | null) ?? null,
    status: (data.status as string | null) ?? null,
    account_status: (data.account_status as string | null) ?? null,
  };
}

function errorMessage(error: QueryError): string {
  return error?.message ?? "query failed";
}

export function createTicketStore(db: AdminDb): TicketStore {
  return {
    async loadProfile(userId: string): Promise<VoxelProfile | null> {
      const first = await db
        .from("users")
        .select(PROFILE_WITH_STATUS)
        .eq("id", userId)
        .maybeSingle();

      if (first.error && missingStatusColumn(first.error.message ?? "")) {
        const second = await db
          .from("users")
          .select(PROFILE_COLUMNS)
          .eq("id", userId)
          .maybeSingle();
        if (second.error) throw new Error(errorMessage(second.error));
        return second.data ? toProfile(second.data) : null;
      }

      if (first.error) throw new Error(errorMessage(first.error));
      return first.data ? toProfile(first.data) : null;
    },

    async countRecentTickets(userId: string, sinceIso: string): Promise<RecentTickets> {
      const result = await db
        .from("voxel_sessions")
        .select("issued_at", { count: "exact" })
        .eq("user_id", userId)
        .gte("issued_at", sinceIso)
        .order("issued_at", { ascending: true })
        .limit(10);
      if (result.error) throw new Error(errorMessage(result.error));
      const rows = result.data ?? [];
      return {
        count: result.count ?? rows.length,
        oldestIssuedAt: rows[0]?.issued_at ?? null,
      };
    },

    async insertSession(row: SessionInsert): Promise<void> {
      const { error } = await db.from("voxel_sessions").insert({ ...row });
      if (error) throw new Error(errorMessage(error));
    },

    async insertAudit(row: AuditInsert): Promise<void> {
      const { error } = await db.from("admin_audit_log").insert({
        actor_user_id: row.actor_user_id,
        action: row.action,
        target_user_id: row.target_user_id,
        metadata: row.metadata,
      });
      if (error) throw new Error(errorMessage(error));
    },
  };
}
