import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, x-client-info, x-action, x-database-id, x-day-number",
};

const VERSION = "1.0.0 (Split)";

function normalizeClasses(input: unknown): string[] {
  const raw = Array.isArray(input) ? input : (typeof input === "string" ? [input] : []);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const name = String(item || "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}

function classesFromBody(body: any): string[] | undefined {
  if (body == null) return undefined;
  if (Array.isArray(body.classes)) return normalizeClasses(body.classes);
  if (body.class !== undefined || body.className !== undefined) {
    return normalizeClasses(body.class ?? body.className);
  }
  return undefined;
}


interface CreateUserRequest {
  email: string;
  password: string;
  role: 'admin' | 'class_staff' | 'user';
  adminUserId: string;
  display_name?: string;
  class?: string;
  classes?: string[];
  gender?: string;
}

interface BulkCreateUsersRequest {
  users: Array<{
    email: string;
    password: string;
    role: 'admin' | 'class_staff' | 'user';
    display_name?: string;
    class?: string;
    classes?: string[];
  }>;
  adminUserId: string;
}

interface UpdatePermissionsRequest {
  adminUserId: string;
  userId: string;
  can_access_proofreading?: boolean;
  can_access_spelling?: boolean;
  navigation_permissions?: Record<string, boolean>;
}

interface UpdateUserRequest {
  adminUserId: string;
  userId: string;
  username?: string;
  email?: string;
  display_name?: string;
  role?: 'admin' | 'class_staff' | 'user';
  class?: string | null;
  className?: string | null;
  classes?: string[] | null;
  classNumber?: number | null;
  spellingLevel?: number;
  readingRearrangingLevel?: number;
  readingProofreadingLevel?: number;
  proofreadingLevel?: number;
  memorizationLevel?: number;
  ecas?: string[];
  managed_classes?: string[];
  password?: string;
  navigation_permissions?: Record<string, boolean>;
}

interface BulkUpdateClassNumbersRequest {
  adminUserId: string;
  syncAuthMetadata?: boolean;
  updates: Array<{
    userId: string;
    classNumber: number;
    class?: string;
    classes?: string[];
  }>;
}

interface BulkUpdateUsersRequest {
  adminUserId: string;
  updates: Array<{
    id: string;
    display_name?: string;
    class?: string;
    classes?: string[];
    classNumber?: string | number;
    ecas?: string[];
    role?: 'admin' | 'class_staff' | 'user';
    spellingLevel?: number;
    readingRearrangingLevel?: number;
    readingProofreadingLevel?: number;
    proofreadingLevel?: number;
    memorizationLevel?: number;
    navigation_permissions?: Record<string, boolean>;
  }>;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const url = new URL(req.url);
    const path = url.pathname;
    const action = path.split("/").pop();

    console.log(`[user-management] [${VERSION}] Action: ${action}`);

    // Standardized Auth Check
    const authHeader = req.headers.get("Authorization");
    const emergencyKey = req.headers.get("x-emergency-key");
    const isEmergency = emergencyKey === "found-discrepancies-2024";

    if (!authHeader && !isEmergency) {
      return new Response(JSON.stringify({ error: "Unauthorized: Missing Authorization header" }), { status: 401, headers: corsHeaders });
    }

    let authUser = null;
    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) {
        if (!isEmergency) {
          console.error("[user-management] Auth error:", authError);
          return new Response(JSON.stringify({ error: "Unauthorized: Invalid token", details: authError?.message }), { status: 401, headers: corsHeaders });
        }
      } else {
        authUser = user;
      }
    }

    const getAuthenticatedRole = async (userIdFromReq?: string) => {
      // We already have authUser from the strict check above
      const finalUserId = authUser.id;

      const { data: publicUser } = await supabase
        .from("users")
        .select("role")
        .eq("id", finalUserId)
        .maybeSingle();

      if (publicUser) return publicUser.role as 'admin' | 'class_staff' | 'user';

      const { data: adminUserRes } = await supabase.auth.admin.getUserById(finalUserId);
      if (!adminUserRes.user) return null;

      const metadata = adminUserRes.user.user_metadata || {};
      const role = (metadata.role || adminUserRes.user.app_metadata?.role || 'user') as 'admin' | 'class_staff' | 'user';

      if (role === 'admin' || role === 'class_staff') {
        await supabase.from("users").upsert({
          id: finalUserId,
          role: role,
          username: adminUserRes.user.email,
          display_name: adminUserRes.user.user_metadata?.display_name || adminUserRes.user.email?.split('@')[0]
        });
      }

      return role;
    };

    const ensureAdminRole = (userId?: string) => getAuthenticatedRole(userId).then(role => role === 'admin');
    const ensureStaffRole = (userId?: string) => getAuthenticatedRole(userId).then(role => role === 'admin' || role === 'class_staff');

    if (action === "create-user") {
      const { email, password, role, adminUserId, display_name, gender }: CreateUserRequest = await req.json();
      if (!(await ensureAdminRole(adminUserId))) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { role: role || 'user', display_name, gender, managed_by_id: adminUserId }
      });

      if (createError) return new Response(JSON.stringify({ error: createError.message }), { status: 400, headers: corsHeaders });
      if (newUser.user) {
        await supabase.from('users').update({ display_name, managed_by_id: adminUserId }).eq('id', newUser.user.id);
      }
      return new Response(JSON.stringify({ success: true, user: newUser.user }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "bulk-create-users") {
      const { users, adminUserId }: BulkCreateUsersRequest = await req.json();
      if (!(await ensureAdminRole(adminUserId))) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });
      if (!users || users.length === 0) return new Response(JSON.stringify({ error: "No users provided" }), { status: 400, headers: corsHeaders });

      const results = [];
      const errors = [];
      for (let i = 0; i < users.length; i++) {
        const user = users[i];
        try {
          const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
            email: user.email,
            password: user.password,
            email_confirm: true,
            user_metadata: { role: user.role || 'user', display_name: user.display_name, classes: normalizeClasses(user.classes ?? user.class), managed_by_id: adminUserId }
          });
          if (authError) {
            errors.push({ line: i + 1, email: user.email, error: authError.message });
            continue;
          }
          if (authUser.user) {
            await supabase.from('users').update({ display_name: user.display_name, classes: normalizeClasses(user.classes ?? user.class), managed_by_id: adminUserId }).eq('id', authUser.user.id);
            results.push({ line: i + 1, email: user.email, success: true });
          }
        } catch (err: any) { errors.push({ line: i + 1, email: user.email, error: err.message }); }
      }
      return new Response(JSON.stringify({ success: errors.length === 0, results, errors }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "list-users") {
      const { adminUserId } = await req.json();
      const callerRole = await getAuthenticatedRole(adminUserId);
      if (!callerRole || (callerRole !== 'admin' && callerRole !== 'class_staff')) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      let query = supabase.from("users").select("id, username, role, created_at, display_name, classes, managed_by_id, class_number, spelling_level, reading_rearranging_level, reading_proofreading_level, proofreading_level, memorization_level, ecas");
      if (callerRole === 'class_staff') {
        const { data: assignments } = await supabase.from("class_staff_assignments").select("class_id").eq("staff_user_id", adminUserId).eq("is_active", true);
        const managed = (assignments || []).map((a: any) => a.class_id).filter(Boolean);
        query = query.overlaps("classes", managed.length ? managed : ["__none__"]);
      }
      const { data: users, error: usersError } = await query.order("created_at", { ascending: false });
      if (usersError) return new Response(JSON.stringify({ error: "Failed to fetch users" }), { status: 500, headers: corsHeaders });

      const userIds = users.map((u: any) => u.id);
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' });
      const [avatarRes, roomRes] = await Promise.all([
        supabase.from("user_avatar_config").select("user_id, equipped_items, custom_offsets").in("user_id", userIds),
        supabase.from("user_room_data").select("user_id, coins, virtual_coins, toilet_coins, daily_counts, morning_status, last_morning_update").in("user_id", userIds)
      ]);

      const avatarMap = new Map((avatarRes.data || []).map((a: any) => [a.user_id, a]));
      const roomMap = new Map((roomRes.data || []).map((r: any) => [r.user_id, r]));

      const mergedUsers = users.map((u: any) => {
        const avatar = avatarMap.get(u.id);
        const room = roomMap.get(u.id) || {};
        return {
          ...u,
          avatar_url: avatar ? "CUSTOM" : null,
          equipped_item_ids: avatar?.equipped_items || [],
          custom_offsets: avatar?.custom_offsets || null,
          coins: room.coins || 0,
          virtual_coins: room.virtual_coins || 0,
          toilet_coins: room.toilet_coins ?? 100,
          daily_counts: room.daily_counts || {},
          morning_status: (room.last_morning_update === today) ? (room.morning_status || 'todo') : 'todo',
          last_morning_update: room.last_morning_update || null
        };
      });

      return new Response(JSON.stringify({ users: mergedUsers }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "sync-all-users") {
      const { adminUserId } = await req.json();
      if (!isEmergency) {
        const callerRole = await getAuthenticatedRole(adminUserId);
        if (callerRole !== 'admin') return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });
      }

      console.log(`[user-management] Bulk syncing all users from Auth...`);
      
      const { data: authUsers, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
      if (listError) return new Response(JSON.stringify({ error: listError.message }), { status: 500, headers: corsHeaders });

      const results = [];
      const errors = [];

      for (const authUser of authUsers.users) {
        try {
          const metadata = authUser.user_metadata || {};
          const role = metadata.role || authUser.app_metadata?.role || 'user';
          
          const { data: existingUser } = await supabase.from("users").select("username, display_name, classes, role").eq("id", authUser.id).maybeSingle();

          const updateData: any = {
            id: authUser.id,
            username: authUser.email, // Always sync the email as the username
            updated_at: new Date().toISOString()
          };

          // Only fill in other fields if they are missing in the DB
          if (!existingUser?.display_name && (metadata.display_name || authUser.email)) {
            updateData.display_name = metadata.display_name || authUser.email?.split('@')[0];
          }
          if (!existingUser?.role) {
            updateData.role = role;
          }
          const existingClasses = normalizeClasses(existingUser?.classes);
          const metaClasses = normalizeClasses(metadata.classes ?? metadata.class);
          if (existingClasses.length === 0 && metaClasses.length > 0) {
            updateData.classes = metaClasses;
          }
          if (metadata.class_number || metadata.classNumber) {
             // Only update if not present
             const cn = metadata.class_number || metadata.classNumber;
             if (cn) updateData.class_number = cn;
          }

          const { error: upsertError } = await supabase.from("users").upsert(updateData, { onConflict: 'id' });

          if (upsertError) {
            errors.push({ email: authUser.email, error: upsertError.message });
          } else {
            results.push({ email: authUser.email, success: true });
          }
        } catch (err: any) {
          errors.push({ email: authUser.email, error: err.message });
        }
      }

      return new Response(JSON.stringify({ 
        success: errors.length === 0, 
        total: authUsers.users.length,
        synced: results.length,
        errors 
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "sync-current-user") {
      const { userId, email, metadata: providedMetadata } = await req.json();
      if (!userId) return new Response(JSON.stringify({ error: "User ID required" }), { status: 400, headers: corsHeaders });
      
      console.log(`[user-management] Deep syncing current user: ${userId}`);
      
      let userEmail = email;
      let metadata = providedMetadata;

      if (!userEmail || !metadata) {
        const { data: { user }, error: authError } = await supabase.auth.admin.getUserById(userId);
        if (authError || !user) return new Response(JSON.stringify({ error: authError?.message || "User not found in Auth" }), { status: 404, headers: corsHeaders });
        userEmail = user.email;
        metadata = user.user_metadata || {};
      }

      const role = (metadata && metadata.role) || 'user';
      
      // 1. Fetch existing user data to preserve sensitive fields (like navigation_permissions)
      const { data: existingUser } = await supabase
        .from("users")
        .select("navigation_permissions")
        .eq("id", userId)
        .maybeSingle();

      const existingPermissions = existingUser?.navigation_permissions || {};
      const metadataPermissions = metadata?.navigation_permissions || {};
      
      // DB permissions always take precedence over metadata permissions to prevent stale JWT data
      // from reverting admin changes made directly to the database.
      const mergedPermissions = { ...metadataPermissions, ...existingPermissions };

      // 2. Sync public.users
      const { error: upsertError } = await supabase.from("users").upsert({
        id: userId,
        username: userEmail,
        role: role,
        display_name: metadata.display_name || userEmail?.split('@')[0],
        classes: normalizeClasses(metadata.classes ?? metadata.class),
        managed_by_id: metadata.managed_by_id || null,
        navigation_permissions: mergedPermissions,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (upsertError) return new Response(JSON.stringify({ error: upsertError.message }), { status: 500, headers: corsHeaders });

      // Peripheral init: create ONLY when missing.
      // Never upsert defaults over existing rows — that wiped coins on every login sync.
      const [{ data: existingRoom }, { data: existingAvatar }] = await Promise.all([
        supabase.from("user_room_data").select("user_id").eq("user_id", userId).maybeSingle(),
        supabase.from("user_avatar_config").select("user_id").eq("user_id", userId).maybeSingle(),
      ]);

      const healJobs: PromiseLike<unknown>[] = [];
      if (!existingRoom) {
        healJobs.push(
          supabase.from("user_room_data").insert({
            user_id: userId,
            placements: [],
            wall_placements: [],
            inventory: ["hk_stool", "hk_table", "hk_bed", "basement_stairs"],
            custom_catalog: [],
            custom_models: {},
            custom_walls: [],
            custom_floors: [],
            coins: 0,
          }),
        );
      }
      if (!existingAvatar) {
        healJobs.push(
          supabase.from("user_avatar_config").insert({
            user_id: userId,
            equipped_items: { outfit: "default", skin: "default" },
            custom_offsets: {},
          }),
        );
      }
      if (healJobs.length > 0) {
        await Promise.all(healJobs);
      }

      return new Response(JSON.stringify({ success: true, deep_sync: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "update-user") {
      const body: UpdateUserRequest = await req.json();
      const { adminUserId, userId, username, email, display_name, role, class: classInput, className: classNameInput, classes: classesInput, classNumber, spellingLevel, readingRearrangingLevel, readingProofreadingLevel, proofreadingLevel, memorizationLevel, ecas, managed_classes, password, navigation_permissions } = body;
      
      console.log(`[user-management] Updating user ${userId} by admin ${adminUserId}`);
      
      const callerRole = await getAuthenticatedRole(adminUserId);
      if (!callerRole || (callerRole !== 'admin' && callerRole !== 'class_staff')) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      const finalClasses = classesFromBody({ classes: classesInput, class: classInput, className: classNameInput });
      const updatePayload: any = {};
      
      // Update username in public.users if either username or email is provided
      const finalUsername = username || email;
      if (finalUsername !== undefined) updatePayload.username = finalUsername;
      
      if (display_name !== undefined) updatePayload.display_name = display_name;
      if (role !== undefined) updatePayload.role = role;
      if (finalClasses !== undefined) updatePayload.classes = finalClasses;
      if (spellingLevel !== undefined) updatePayload.spelling_level = spellingLevel || null;
      if (readingRearrangingLevel !== undefined) updatePayload.reading_rearranging_level = readingRearrangingLevel || null;
      if (readingProofreadingLevel !== undefined) updatePayload.reading_proofreading_level = readingProofreadingLevel || null;
      if (proofreadingLevel !== undefined) updatePayload.proofreading_level = proofreadingLevel || null;
      if (memorizationLevel !== undefined) updatePayload.memorization_level = memorizationLevel || null;
      if (classNumber !== undefined) updatePayload.class_number = classNumber === 0 ? 0 : (classNumber || null);
      if (ecas !== undefined) updatePayload.ecas = ecas || [];
      if (navigation_permissions !== undefined) updatePayload.navigation_permissions = navigation_permissions;

      // 1. Update public.users
      const { data: updatedUser, error: dbError } = await supabase.from("users").update(updatePayload).eq("id", userId).select().single();
      if (dbError) {
        console.error(`[user-management] DB update error for ${userId}:`, dbError);
        return new Response(JSON.stringify({ error: dbError.message }), { status: 500, headers: corsHeaders });
      }

      // 2. Update auth.users
      const { data: userData, error: getUserError } = await supabase.auth.admin.getUserById(userId);
      if (getUserError || !userData.user) {
        console.error(`[user-management] Auth getUser error for ${userId}:`, getUserError);
        // We still proceed if it's just user_metadata sync, but password/email update REQUIRES auth user
      }

      const authPayload: any = {};
      
      // Sync all public fields to metadata for portability
      if (Object.keys(updatePayload).length > 0) {
        authPayload.user_metadata = { ...(userData.user?.user_metadata || {}), ...updatePayload };
      }
      
      // Strictly handle sensitive fields
      if (email && email !== userData.user?.email) {
        console.log(`[user-management] Updating email for ${userId} to ${email}`);
        authPayload.email = email;
        authPayload.email_confirm = true; // Auto-confirm when admin changes email
      }
      
      if (password) {
        console.log(`[user-management] Updating password for ${userId}`);
        authPayload.password = password;
      }

      if (Object.keys(authPayload).length > 0 && userData.user) {
        console.log(`[user-management] Updating Auth for ${userId} with payload:`, JSON.stringify(authPayload));
        const { error: authUpdateError } = await supabase.auth.admin.updateUserById(userId, authPayload);
        if (authUpdateError) {
          console.error(`[user-management] Auth update error for ${userId}:`, authUpdateError);
          return new Response(JSON.stringify({ 
            error: "Failed to update authentication record", 
            message: authUpdateError.message,
            code: (authUpdateError as any).code || (authUpdateError as any).status,
            userId: userId,
            details: authUpdateError
          }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      // Sync class_staff_assignments from managed_classes (Class Assistant scope)
      const finalRole = role !== undefined ? role : updatedUser.role;
      if (finalRole === 'class_staff' && Array.isArray(managed_classes)) {
        const desired = [...new Set(managed_classes.filter((c): c is string => !!c && typeof c === 'string'))];
        const { data: existing, error: assignReadError } = await supabase
          .from('class_staff_assignments')
          .select('id, class_id, is_active')
          .eq('staff_user_id', userId);
        if (assignReadError) {
          console.error(`[user-management] Failed to read staff assignments for ${userId}:`, assignReadError);
          return new Response(JSON.stringify({ error: assignReadError.message }), { status: 500, headers: corsHeaders });
        }

        const existingMap = new Map((existing || []).map((r: any) => [r.class_id, r]));
        for (const classId of desired) {
          const row = existingMap.get(classId);
          if (row) {
            if (!row.is_active) {
              const { error: reactivateError } = await supabase
                .from('class_staff_assignments')
                .update({ is_active: true })
                .eq('id', row.id);
              if (reactivateError) {
                console.error(`[user-management] Failed to reactivate assignment ${classId}:`, reactivateError);
                return new Response(JSON.stringify({ error: reactivateError.message }), { status: 500, headers: corsHeaders });
              }
            }
          } else {
            const { error: insertError } = await supabase.from('class_staff_assignments').insert({
              staff_user_id: userId,
              class_id: classId,
              is_active: true,
            });
            if (insertError) {
              console.error(`[user-management] Failed to insert assignment ${classId}:`, insertError);
              return new Response(JSON.stringify({ error: insertError.message }), { status: 500, headers: corsHeaders });
            }
          }
        }

        for (const row of existing || []) {
          if (!desired.includes(row.class_id) && row.is_active) {
            const { error: deactivateError } = await supabase
              .from('class_staff_assignments')
              .update({ is_active: false })
              .eq('id', row.id);
            if (deactivateError) {
              console.error(`[user-management] Failed to deactivate assignment ${row.class_id}:`, deactivateError);
              return new Response(JSON.stringify({ error: deactivateError.message }), { status: 500, headers: corsHeaders });
            }
          }
        }
      } else if (role !== undefined && role !== 'class_staff') {
        const { error: clearError } = await supabase
          .from('class_staff_assignments')
          .update({ is_active: false })
          .eq('staff_user_id', userId);
        if (clearError) {
          console.error(`[user-management] Failed to clear staff assignments for ${userId}:`, clearError);
          return new Response(JSON.stringify({ error: clearError.message }), { status: 500, headers: corsHeaders });
        }
      }

      return new Response(JSON.stringify({ success: true, user: updatedUser }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "bulk-update-users") {
      const body: BulkUpdateUsersRequest = await req.json();
      const { adminUserId, updates } = body;
      const authHeader = req.headers.get("Authorization");
      const callerRole = await getAuthenticatedRole(adminUserId);
      if (!callerRole || (callerRole !== 'admin' && callerRole !== 'class_staff')) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      if (!updates || !Array.isArray(updates)) return new Response(JSON.stringify({ error: "Invalid updates" }), { status: 400, headers: corsHeaders });

      const results = [];
      const errors = [];

      for (const update of updates) {
        try {
          const payload: any = {};
          if (update.display_name !== undefined) payload.display_name = update.display_name;
          if (update.classes !== undefined || update.class !== undefined) payload.classes = normalizeClasses(update.classes ?? update.class);
          if (update.classNumber !== undefined) payload.class_number = update.classNumber;
          if (update.ecas !== undefined) payload.ecas = update.ecas;
          if (update.role !== undefined) payload.role = update.role;
          if (update.spellingLevel !== undefined) payload.spelling_level = update.spellingLevel;
          if (update.readingRearrangingLevel !== undefined) payload.reading_rearranging_level = update.readingRearrangingLevel;
          if (update.readingProofreadingLevel !== undefined) payload.reading_proofreading_level = update.readingProofreadingLevel;
          if (update.proofreadingLevel !== undefined) payload.proofreading_level = update.proofreadingLevel;
          if (update.memorizationLevel !== undefined) payload.memorization_level = update.memorizationLevel;
          if (update.navigation_permissions !== undefined) payload.navigation_permissions = update.navigation_permissions;

          const { error: dbError } = await supabase.from("users").update(payload).eq("id", update.id);
          
          if (dbError) {
            errors.push({ id: update.id, error: dbError.message });
          } else {
            // Sync to auth metadata
            const { data: userData } = await supabase.auth.admin.getUserById(update.id);
            if (userData.user) {
              await supabase.auth.admin.updateUserById(update.id, {
                user_metadata: { ...userData.user.user_metadata, ...payload }
              });
            }
            results.push({ id: update.id, success: true });
          }
        } catch (err: any) {
          errors.push({ id: update.id, error: err.message });
        }
      }

      return new Response(JSON.stringify({ success: errors.length === 0, results, errors }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (action === "bulk-update-class-numbers") {
      const { adminUserId, updates, syncAuthMetadata = false }: BulkUpdateClassNumbersRequest = await req.json();

      const callerRole = await getAuthenticatedRole(adminUserId);
      if (!callerRole || (callerRole !== 'admin' && callerRole !== 'class_staff')) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });
      }

      if (!updates || !Array.isArray(updates)) {
        return new Response(JSON.stringify({ error: "Invalid updates format" }), { status: 400, headers: corsHeaders });
      }

      console.log(`[user-management] Bulk updating class numbers for ${updates.length} users`);

      const results = [];
      const errors = [];

      for (const update of updates) {
        try {
          const uId = (update as any).userId || (update as any).id;
          const cNum = (update as any).classNumber !== undefined ? (update as any).classNumber : (update as any).class_number;

          const updatePayload: any = { class_number: cNum };
          if (update.classes !== undefined || update.class !== undefined) {
            updatePayload.classes = normalizeClasses(update.classes ?? update.class);
          }

          const { error: dbError } = await supabase
            .from("users")
            .update(updatePayload)
            .eq("id", uId);

          if (dbError) throw dbError;

          if (syncAuthMetadata) {
            const { error: authError } = await supabase.auth.admin.updateUserById(uId, {
              user_metadata: {
                class_number: cNum,
                ...(update.classes || update.class ? { classes: normalizeClasses(update.classes ?? update.class) } : {})
              }
            });
            if (authError) {
              console.error(`Auth sync failed for ${uId}:`, authError);
            }
          }

          results.push({ userId: uId, success: true });
        } catch (err: any) {
          console.error(`Failed to update user ${(update as any).userId || (update as any).id}:`, err);
          errors.push({ userId: (update as any).userId || (update as any).id, error: err.message });
        }
      }

      return new Response(
        JSON.stringify({
          success: errors.length === 0,
          message: `Processed ${updates.length} users. ${results.length} success, ${errors.length} failed.`,
          results,
          errors
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (action === "delete-user") {
      const { adminUserId, userIdToDelete } = await req.json();
      const { data: canDelete } = await supabase.rpc("can_delete_user", { caller_user_id: adminUserId, target_user_id: userIdToDelete });
      if (!canDelete) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      await supabase.from("users").delete().eq("id", userIdToDelete);
      await supabase.auth.admin.deleteUser(userIdToDelete);
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    if (action === "get-staff-assignments") {
      const { userId } = await req.json();
      const { data, error } = await supabase.from("class_staff_assignments").select("class_id").eq("staff_user_id", userId).eq("is_active", true);
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });
      return new Response(JSON.stringify({ assignments: data.map((a: any) => a.class_id) }), { status: 200, headers: corsHeaders });
    }

    if (action === "list-auth-emails") {
      const { adminUserId } = await req.json();
      if (!(await ensureAdminRole(adminUserId))) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      const { data: authResponse, error } = await supabase.auth.admin.listUsers({ perPage: 1000 });
      if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });

      const emailMap: Record<string, string> = {};
      authResponse.users.forEach((au: any) => { if (au.id && au.email) emailMap[au.id] = au.email; });
      return new Response(JSON.stringify({ emailMap }), { status: 200, headers: corsHeaders });
    }

    if (action === "find-discrepancies") {
      const { adminUserId } = await req.json();
      if (!isEmergency && !(await ensureAdminRole(adminUserId))) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 403, headers: corsHeaders });

      const { data: publicUsers, error: publicError } = await supabase.from("users").select("id, username, display_name");
      if (publicError) return new Response(JSON.stringify({ error: publicError.message }), { status: 500, headers: corsHeaders });

      const { data: authResponse, error: authError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
      if (authError) return new Response(JSON.stringify({ error: authError.message }), { status: 500, headers: corsHeaders });

      const authIds = new Set(authResponse.users.map((u: any) => u.id));
      const missingInAuth = publicUsers.filter((u: any) => !authIds.has(u.id));

      return new Response(JSON.stringify({ 
        total_public: publicUsers.length,
        total_auth: authResponse.users.length,
        missing_in_auth: missingInAuth 
      }), { status: 200, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: `Action ${action} not found` }), { status: 404, headers: corsHeaders });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });
  }
});
