import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.56.0";
import { handleVoxelTicket } from "./handler.ts";
import { createTicketStore, type AdminDb } from "./store.ts";

function unavailable(): Response {
  return new Response(JSON.stringify({ error: "ticket_store_unavailable" }), {
    status: 503,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve((req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) {
    console.warn("[voxelize-ticket] missing Supabase service configuration");
    return unavailable();
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return handleVoxelTicket(req, {
    getUser: async (jwt) => {
      const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await userClient.auth.getUser(jwt);
      if (error || !data?.user?.id) return { userId: null };
      return { userId: data.user.id };
    },
    // Service-role client. The cast keeps TicketStore on the from/select/insert calls it uses.
    store: createTicketStore(admin as unknown as AdminDb),
    privateKey: Deno.env.get("VOXEL_TICKET_PRIVATE_KEY") ?? "",
    kid: Deno.env.get("VOXEL_TICKET_KID") ?? "",
    wsUrl: Deno.env.get("VOXEL_WS_URL") ?? "",
    allowedOrigins: Deno.env.get("HUB_ALLOWED_ORIGINS") ?? "",
  });
});
