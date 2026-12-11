import { assertEquals } from "jsr:@std/assert@1.0.14";
import {
  buildClaims,
  canAccessVoxel,
  sanitizeName,
  TICKET_TTL_SECONDS,
  type VoxelProfile,
} from "./access.ts";

const SUB = "3b0f1234-5678-4abc-8def-0123456789ab";

Deno.test("canAccessVoxel allows admin and class_staff without the learning-hub flag", () => {
  const admin: VoxelProfile = {
    role: "admin",
    username: "root",
    can_access_learning_hub: false,
  };
  const staff: VoxelProfile = {
    role: "class_staff",
    username: "pat",
    can_access_learning_hub: null,
  };
  assertEquals(canAccessVoxel(admin), { ok: true, role: "admin" });
  assertEquals(canAccessVoxel(staff), { ok: true, role: "class_staff" });
});

Deno.test("canAccessVoxel maps a hub user with access to ticket role student", () => {
  assertEquals(
    canAccessVoxel({
      role: "user",
      username: "chan",
      can_access_learning_hub: true,
    }),
    { ok: true, role: "student" },
  );
  assertEquals(
    canAccessVoxel({
      role: "student",
      username: "chan",
      can_access_learning_hub: true,
    }),
    { ok: true, role: "student" },
  );
});

Deno.test("canAccessVoxel denies a student without the learning-hub flag", () => {
  assertEquals(
    canAccessVoxel({
      role: "user",
      username: "chan",
      can_access_learning_hub: false,
    }),
    { ok: false, error: "no_access" },
  );
});

Deno.test("canAccessVoxel denies a suspended account before role is considered", () => {
  assertEquals(
    canAccessVoxel({
      role: "admin",
      username: "root",
      can_access_learning_hub: true,
      status: "Suspended",
    }),
    { ok: false, error: "account_suspended" },
  );
  assertEquals(
    canAccessVoxel({
      role: "user",
      username: "chan",
      can_access_learning_hub: true,
      account_status: "disabled",
    }),
    { ok: false, error: "account_suspended" },
  );
});

Deno.test("canAccessVoxel rejects an unknown role as invalid_role", () => {
  assertEquals(
    canAccessVoxel({
      role: "teacher",
      username: "lee",
      can_access_learning_hub: true,
    }),
    { ok: false, error: "invalid_role" },
  );
});

Deno.test("sanitizeName keeps [A-Za-z0-9_], replaces other chars, and caps at 20", () => {
  assertEquals(sanitizeName("Chan Tai-Man", SUB), "Chan_Tai_Man");
  assertEquals(sanitizeName("ok_Name1", SUB), "ok_Name1");
  assertEquals(sanitizeName("abcdefghijklmnopqrstuvwxyz", SUB), "abcdefghijklmnopqrst");
  assertEquals(sanitizeName("!!!", SUB), "___");
});

Deno.test("sanitizeName falls back to user_ plus the first 8 chars of sub when empty", () => {
  assertEquals(sanitizeName("", SUB), "user_3b0f1234");
  assertEquals(sanitizeName(null, SUB), "user_3b0f1234");
  assertEquals(sanitizeName("   ", SUB), "user_3b0f1234");
});

Deno.test("buildClaims sets the fixed voxel ticket payload", () => {
  const iat = 1_765_263_845;
  assertEquals(
    buildClaims({
      sub: SUB,
      name: "chan_tai_man",
      role: "student",
      iat,
      jti: "9a6e1234-5678-4abc-8def-0123456789ab",
    }),
    {
      iss: "lh-hub",
      aud: "lc-voxel",
      sub: SUB,
      name: "chan_tai_man",
      role: "student",
      world: "lc-mvp",
      iat,
      nbf: iat,
      exp: iat + TICKET_TTL_SECONDS,
      jti: "9a6e1234-5678-4abc-8def-0123456789ab",
    },
  );
});
