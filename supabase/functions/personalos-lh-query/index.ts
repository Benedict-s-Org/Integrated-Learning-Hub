import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey, X-PersonalOS-Bridge-Secret",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function secretsEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    const av = i < aBytes.length ? aBytes[i] : 0;
    const bv = i < bBytes.length ? bBytes[i] : 0;
    diff |= av ^ bv;
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  const expected = (Deno.env.get("PERSONALOS_BRIDGE_SECRET") || "").trim();
  const provided = (req.headers.get("X-PersonalOS-Bridge-Secret") || "").trim();
  if (!expected || !provided || !secretsEqual(expected, provided)) {
    return json({ error: "unauthorized" }, 401);
  }

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const action = String(body.action || "").trim();
  const allowed = new Set(["lookup_students", "today_homework"]);
  if (!allowed.has(action)) {
    return json({
      error: "action_not_allowed",
      allowed: ["lookup_students", "today_homework"],
    }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "server_misconfigured" }, 500);
  }

  const sb = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (action === "lookup_students") {
    const name = body.name == null ? null : String(body.name);
    const className = body.class == null ? null : String(body.class);
    const { data, error } = await sb.rpc("personalos_lookup_students", {
      p_name: name,
      p_class: className,
    });
    if (error) return json({ error: error.message }, 400);
    return json({ action, students: data || [] });
  }

  const className = body.class == null ? null : String(body.class);
  const today = body.today == null ? null : String(body.today);
  const args: Record<string, unknown> = { p_class: className };
  if (today) args.p_today = today;
  const { data, error } = await sb.rpc("personalos_today_homework_missing", args);
  if (error) return json({ error: error.message }, 400);
  return json({ action, homework: data });
});
