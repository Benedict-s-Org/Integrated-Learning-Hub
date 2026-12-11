//! `raw_update_guard`, `lc:denied`, and method allow-list (Phase 4 §2 / D5).

use std::collections::HashMap;
use std::sync::Arc;

use serde_json::json;
use voxelize::{
    ClientFilter, Event, MethodGuard, MethodVerdict, SessionIdentities, Vec3, VoxelAccess, World,
};

use crate::blocks::BlocksFile;
use crate::messages::{DenyCode, MessagesFile};
use crate::ownership::OwnershipStore;
use crate::zones::{ZoneKind, ZonesStore};

/// Methods a Learning Community client may call. Everything else is refused.
const ALLOWED_METHODS: &[&str] = &[
    "vox-builtin:ping",
    "vox-builtin:get-stats",
    "vox-builtin:chat-history",
    "vox-builtin:on-request-metadata",
    "vox-builtin:far-terrain",
];

/// Optional in-memory voxel overlay used by unit tests (and harmless if empty
/// in production). Guard reads consult this before `Chunks`.
#[derive(Debug, Default, Clone)]
pub struct VoxelOverrides(pub HashMap<(i32, i32, i32), u32>);

struct LcMethodGuard;

impl MethodGuard for LcMethodGuard {
    fn check(&self, world: &mut World, client_id: &str, method: &str) -> MethodVerdict {
        if ALLOWED_METHODS.contains(&method) {
            return MethodVerdict::Allow;
        }
        world.reject_method(
            client_id,
            method,
            "method not allowed in Learning Community",
        );
        MethodVerdict::Refuse
    }
}

#[derive(Debug, Clone)]
struct SessionClaims {
    role: String,
    sub: String,
}

fn read_claims(world: &World, client_id: &str) -> Option<SessionClaims> {
    let identities = world.read_resource::<SessionIdentities>();
    let identity = identities.get(client_id)?;
    if !identity.is_verified() {
        return None;
    }
    let role = identity.claims.get("role")?.as_str()?.to_owned();
    let sub = identity
        .claims
        .get("sub")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_owned();
    if role.is_empty() || sub.is_empty() {
        return None;
    }
    Some(SessionClaims { role, sub })
}

fn emit_denied(world: &mut World, client_id: &str, pos: &Vec3<i32>, code: DenyCode, prev: u32) {
    let messages = MessagesFile::embedded();
    let message = messages.message(code.as_str()).to_owned();
    let payload = json!({
        "type": "lc:denied",
        "pos": [pos.0, pos.1, pos.2],
        "code": code.as_str(),
        "message": message,
        "prev": prev,
    });
    world.events_mut().dispatch(
        Event::new("lc:denied")
            .payload(payload)
            .filter(ClientFilter::Direct(client_id.to_owned()))
            .build(),
    );
}

fn audit_admin_override(actor: &SessionClaims, pos: &Vec3<i32>, new_id: u32) {
    let payload = json!({
        "event": "block_admin_override",
        "actor_sub": actor.sub,
        "actor_role": actor.role,
        "pos": [pos.0, pos.1, pos.2],
        "voxel": new_id,
        "world": "lc-mvp",
        "result": "ok",
    });
    eprintln!("{payload}");
    log::info!("{payload}");
}

fn current_voxel(world: &World, pos: &Vec3<i32>) -> u32 {
    if let Some(over) = world.ecs().try_fetch::<VoxelOverrides>() {
        if let Some(&v) = over.0.get(&(pos.0, pos.1, pos.2)) {
            return v;
        }
    }
    world.chunks().get_voxel(pos.0, pos.1, pos.2)
}

fn set_override_voxel(world: &mut World, pos: &Vec3<i32>, id: u32) {
    if let Some(mut over) = world.ecs_mut().try_fetch_mut::<VoxelOverrides>() {
        over.0.insert((pos.0, pos.1, pos.2), id);
    }
}

/// Evaluate one write according to Phase 4 §2 order.
/// `Ok(Some(voxel))` = allow; `Ok(None)` = silent drop; `Err(code)` = deny.
fn evaluate_one(
    world: &mut World,
    claims: &SessionClaims,
    pos: &Vec3<i32>,
    new_id: u32,
) -> Result<Option<u32>, DenyCode> {
    let blocks = BlocksFile::embedded();
    let old_id = current_voxel(world, pos);

    // 2. Maintenance (students only)
    {
        let store = world.read_resource::<OwnershipStore>();
        if store.maintenance() && claims.role != "admin" && claims.role != "class_staff" {
            return Err(DenyCode::Maintenance);
        }
    }

    // 4. New block id (skip for air / break)
    if new_id != 0 {
        let Some(def) = blocks.by_id(new_id) else {
            return Ok(None);
        };
        if def.admin_only && claims.role != "admin" {
            return Err(DenyCode::BlockNotAllowed);
        }
        if claims.role == "student" && !def.student_place {
            return Err(DenyCode::BlockNotAllowed);
        }
    }

    // 5. Admin / class_staff override
    let is_staff_ok = claims.role == "class_staff" && new_id != 100;
    if claims.role == "admin" || is_staff_ok {
        apply_ownership_mutation(world, &claims.sub, pos, old_id, new_id)?;
        if old_id != 0 {
            audit_admin_override(claims, pos, new_id);
        }
        return Ok(Some(new_id));
    }

    if claims.role != "student" {
        // class_staff + barrier lands here after step 4, or unknown roles.
        return Err(DenyCode::Protected);
    }

    // 6. Student zone / height
    {
        let zones = world.read_resource::<ZonesStore>();
        let zone = zones.zone_at(pos.0, pos.1, pos.2);
        let is_build = zone.is_some_and(|z| z.kind == ZoneKind::Build);
        if !is_build {
            return Err(DenyCode::OutsideZone);
        }
        let max_h = zone.and_then(|z| z.max_height).unwrap_or(48);
        if pos.1 > max_h {
            return Err(DenyCode::HeightLimit);
        }
    }

    // 7. Place into air
    if old_id == 0 && new_id != 0 {
        apply_ownership_mutation(world, &claims.sub, pos, old_id, new_id)?;
        return Ok(Some(new_id));
    }

    // 8. Break / replace
    if old_id != 0 {
        let owner = {
            let mut store = world.write_resource::<OwnershipStore>();
            store.get(pos)
        };
        match owner.as_deref() {
            None => return Err(DenyCode::Protected),
            Some(sub) if sub != claims.sub => return Err(DenyCode::NotOwner),
            Some(_) => {
                apply_ownership_mutation(world, &claims.sub, pos, old_id, new_id)?;
                return Ok(Some(new_id));
            }
        }
    }

    // air → air
    Ok(None)
}

fn apply_ownership_mutation(
    world: &mut World,
    sub: &str,
    pos: &Vec3<i32>,
    old_id: u32,
    new_id: u32,
) -> Result<(), DenyCode> {
    let mut store = world.write_resource::<OwnershipStore>();
    if old_id == 0 && new_id != 0 {
        if store.set(pos, sub).is_err() {
            log::error!(
                "{}",
                json!({
                    "event": "ownership_write_failed",
                    "pos": [pos.0, pos.1, pos.2],
                    "sub": sub,
                })
            );
            return Err(DenyCode::OwnershipError);
        }
    } else if old_id != 0 && new_id == 0 {
        store.clear(pos);
    }
    // Replace (old != 0 && new != 0): keep existing owner.
    let _ = sub;
    Ok(())
}

fn raw_update_guard(
    world: &mut World,
    client_id: &str,
    writes: Vec<(Vec3<i32>, u32)>,
) -> Vec<(Vec3<i32>, u32)> {
    let Some(claims) = read_claims(world, client_id) else {
        for (pos, _) in &writes {
            let prev = current_voxel(world, pos);
            emit_denied(world, client_id, pos, DenyCode::Protected, prev);
        }
        return Vec::new();
    };

    let mut allowed = Vec::new();
    for (pos, voxel) in writes {
        {
            let mut store = world.write_resource::<OwnershipStore>();
            if !store.try_rate_limit(client_id) {
                drop(store);
                let prev = current_voxel(world, &pos);
                emit_denied(world, client_id, &pos, DenyCode::RateLimited, prev);
                continue;
            }
        }

        let prev = current_voxel(world, &pos);
        match evaluate_one(world, &claims, &pos, voxel) {
            Ok(Some(v)) => {
                set_override_voxel(world, &pos, v);
                allowed.push((pos, v));
            }
            Ok(None) => {}
            Err(code) => emit_denied(world, client_id, &pos, code, prev),
        }
    }

    {
        let mut store = world.write_resource::<OwnershipStore>();
        let _ = store.flush_dirty();
    }

    allowed
}

/// Insert ownership store, wire guards onto `world`.
pub fn setup_guards(world: &mut World, save_dir: &std::path::Path) {
    let store = OwnershipStore::new(save_dir);
    world.ecs_mut().insert(store);
    world.ecs_mut().insert(VoxelOverrides::default());
    world.set_raw_update_guard(raw_update_guard);
    world.set_method_guard(Arc::new(LcMethodGuard) as Arc<dyn MethodGuard>);
}

/// Test helper: run the guard over synthetic writes with injected claims.
#[cfg(test)]
pub fn test_apply_updates(
    world: &mut World,
    client_id: &str,
    writes: Vec<(Vec3<i32>, u32)>,
) -> Vec<(Vec3<i32>, u32)> {
    raw_update_guard(world, client_id, writes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::blocks::setup_registry;
    use crate::world::setup_lc_mvp_world;
    use serde_json::json;
    use std::fs;
    use voxelize::{SessionIdentity, WorldConfig};

    fn temp_dir() -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "lc-guard-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn insert_identity(world: &mut World, client_id: &str, sub: &str, role: &str) {
        let mut identities = world.write_resource::<SessionIdentities>();
        identities.insert(
            client_id.to_owned(),
            SessionIdentity {
                id: Some(client_id.to_owned()),
                username: Some(sub.to_owned()),
                claims: json!({ "sub": sub, "role": role }),
            },
        );
    }

    fn seed(world: &mut World, pos: &Vec3<i32>, id: u32) {
        set_override_voxel(world, pos, id);
    }

    fn make_world(dir: &std::path::Path) -> World {
        let registry = setup_registry();
        let config = WorldConfig::new()
            .preload(false)
            .min_chunk([-8, -8])
            .max_chunk([7, 7])
            .saving(true)
            .save_dir(dir.to_string_lossy().as_ref())
            .build();
        let mut world = World::new("lc-mvp", &config);
        world.ecs_mut().insert(registry);
        crate::zones::setup_zones(&mut world, crate::zones::default_zones_path());
        setup_guards(&mut world, dir);

        // Build zone A air + unowned grass; spawn air.
        seed(&mut world, &Vec3(50, 13, 0), 0);
        seed(&mut world, &Vec3(51, 13, 0), 2);
        seed(&mut world, &Vec3(0, 13, 0), 0);
        world
    }

    #[test]
    fn student_place_in_build_zone_allowed() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        let out = test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 1)]);
        assert_eq!(out, vec![(Vec3(50, 13, 0), 1)]);
        let mut store = world.write_resource::<OwnershipStore>();
        assert_eq!(store.get(&Vec3(50, 13, 0)).as_deref(), Some("aaa"));
    }

    #[test]
    fn student_place_outside_build_denied() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        let out = test_apply_updates(&mut world, "u_a", vec![(Vec3(0, 13, 0), 1)]);
        assert!(out.is_empty());
    }

    #[test]
    fn student_break_unowned_denied() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        let out = test_apply_updates(&mut world, "u_a", vec![(Vec3(51, 13, 0), 0)]);
        assert!(out.is_empty());
    }

    #[test]
    fn student_b_cannot_break_student_a() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        insert_identity(&mut world, "u_b", "bbb", "student");
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 1)]).len(),
            1
        );
        let out = test_apply_updates(&mut world, "u_b", vec![(Vec3(50, 13, 0), 0)]);
        assert!(out.is_empty());
    }

    #[test]
    fn student_a_break_and_replace_own_allowed() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 1)]).len(),
            1
        );
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 3)]).len(),
            1
        );
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 0)]).len(),
            1
        );
        let mut store = world.write_resource::<OwnershipStore>();
        assert_eq!(store.get(&Vec3(50, 13, 0)), None);
    }

    #[test]
    fn admin_override_allowed() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        insert_identity(&mut world, "u_admin", "admin1", "admin");
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 1)]).len(),
            1
        );
        assert_eq!(
            test_apply_updates(&mut world, "u_admin", vec![(Vec3(50, 13, 0), 0)]).len(),
            1
        );
        assert_eq!(
            test_apply_updates(&mut world, "u_admin", vec![(Vec3(51, 13, 0), 100)]).len(),
            1
        );
    }

    #[test]
    fn rate_limit_denies_beyond_20() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        let mut writes = Vec::new();
        for i in 0..25i32 {
            let pos = Vec3(50 + (i % 10), 14 + (i / 10), 0);
            seed(&mut world, &pos, 0);
            writes.push((pos, 1u32));
        }
        let out = test_apply_updates(&mut world, "u_a", writes);
        assert_eq!(out.len(), 20);
    }

    #[test]
    fn ownership_persists_across_store_reload() {
        let dir = temp_dir();
        let mut world = make_world(&dir);
        insert_identity(&mut world, "u_a", "aaa", "student");
        assert_eq!(
            test_apply_updates(&mut world, "u_a", vec![(Vec3(50, 13, 0), 1)]).len(),
            1
        );
        {
            let mut store = world.write_resource::<OwnershipStore>();
            store.flush_all().unwrap();
        }
        let mut reloaded = OwnershipStore::new(&dir);
        assert_eq!(reloaded.get(&Vec3(50, 13, 0)).as_deref(), Some("aaa"));
    }

    #[test]
    fn setup_lc_mvp_installs_ownership() {
        let dir = temp_dir();
        let registry = setup_registry();
        let world = setup_lc_mvp_world(&registry, &dir);
        let store = world.read_resource::<OwnershipStore>();
        assert!(store.ownership_ok());
        assert!(!store.maintenance());
        // Touch health-facing API so release builds keep the method.
        let _ = store.ownership_ok();
    }
}
