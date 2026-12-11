//! Admin and staff commands (Phase 4 §4). The engine strips the leading `/`
//! before this handler runs, and these lines never pass through the chat guard.
//!
//! `/save` here is the in-world admin flush. Scheduled backups copy that
//! flushed save directory, including `owners/`, from `backup.rs` (PLAN 4.6).

use serde_json::{json, Value};
use specs::{Entity, WorldExt};
use voxelize::{
    ClientFilter, Event, InteractorComp, Message, MessageType, PositionComp, RigidBodyComp,
    SessionIdentities, World,
};

use crate::audit::{self, Level};
use crate::chat;
use crate::ownership::OwnershipStore;
use crate::zones::{ZonesStore, WORLD_MAX_XZ, WORLD_MAX_Y, WORLD_MIN_XZ, WORLD_MIN_Y};

const UNKNOWN: &str = "Unknown command.";
const NOT_ALLOWED: &str = "Not allowed.";
const NOT_FOUND: &str = "Player not found.";
const BAD_COORDS: &str = "Invalid coordinates.";
const MAX_REASON_CHARS: usize = 100;

struct Actor {
    sub: String,
    name: String,
    role: String,
}

struct Online {
    client_id: String,
    name: String,
    entity: Entity,
    role: String,
}

enum Parsed {
    Unknown,
    Kick {
        name: String,
        reason: String,
    },
    TpPlayer {
        name: String,
    },
    TpCoords {
        name: String,
        x: i32,
        y: i32,
        z: i32,
    },
    TpInvalid,
    ZonesReload,
    Save,
    ChatFilterReload,
}

impl Parsed {
    fn kind_name(&self) -> Option<&'static str> {
        match self {
            Self::Unknown => None,
            Self::Kick { .. } => Some("kick"),
            Self::TpPlayer { .. } | Self::TpCoords { .. } | Self::TpInvalid => Some("tp"),
            Self::ZonesReload => Some("zones reload"),
            Self::Save => Some("save"),
            Self::ChatFilterReload => Some("chatfilter reload"),
        }
    }

    fn allowed(&self, role: &str) -> bool {
        let staff = role == "admin" || role == "class_staff";
        match self {
            Self::Unknown => false,
            Self::Kick { .. } | Self::TpPlayer { .. } | Self::TpCoords { .. } | Self::TpInvalid => {
                staff
            }
            Self::ZonesReload | Self::Save | Self::ChatFilterReload => role == "admin",
        }
    }
}

pub fn install(world: &mut World) {
    let missing = world.ecs().try_fetch::<audit::OutboundNotes>().is_none();
    if missing {
        world.ecs_mut().insert(audit::OutboundNotes::default());
    }
    world.set_command_handle(|world, client_id, command| {
        dispatch_command(world, client_id, command);
    });
}

pub fn dispatch_command(world: &mut World, client_id: &str, command: &str) {
    let parsed = parse_command(command);
    let Some(actor) = read_actor(world, client_id) else {
        audit::reply_system(world, client_id, UNKNOWN);
        return;
    };

    if !parsed.allowed(&actor.role) {
        if let Some(name) = parsed.kind_name() {
            audit_admin(&actor, name, None, Value::Null, "denied", None);
        }
        audit::reply_system(world, client_id, UNKNOWN);
        return;
    }

    match parsed {
        Parsed::Kick { name, reason } => handle_kick(world, client_id, &actor, &name, &reason),
        Parsed::TpPlayer { name } => handle_tp_player(world, client_id, &actor, &name),
        Parsed::TpCoords { name, x, y, z } => {
            handle_tp_coords(world, client_id, &actor, &name, x, y, z)
        }
        Parsed::TpInvalid => {
            audit_admin(&actor, "tp", None, Value::Null, "error", Some(BAD_COORDS));
            audit::reply_system(world, client_id, BAD_COORDS);
        }
        Parsed::ZonesReload => handle_zones_reload(world, client_id, &actor),
        Parsed::Save => handle_save(world, client_id, &actor),
        Parsed::ChatFilterReload => handle_chatfilter_reload(world, client_id, &actor),
        Parsed::Unknown => audit::reply_system(world, client_id, UNKNOWN),
    }
}

fn parse_command(raw: &str) -> Parsed {
    let tokens: Vec<&str> = raw.split_whitespace().collect();
    let head = tokens.first().map(|token| token.to_ascii_lowercase());
    match head.as_deref() {
        Some("kick") => {
            let Some(name) = tokens.get(1) else {
                return Parsed::Kick {
                    name: String::new(),
                    reason: String::new(),
                };
            };
            let reason = if tokens.len() > 2 {
                audit::limit_chars(&tokens[2..].join(" "), MAX_REASON_CHARS)
            } else {
                String::new()
            };
            Parsed::Kick {
                name: (*name).to_owned(),
                reason,
            }
        }
        Some("tp") => match tokens.len() {
            2 => Parsed::TpPlayer {
                name: tokens[1].to_owned(),
            },
            5 => match (
                tokens[2].parse::<i32>(),
                tokens[3].parse::<i32>(),
                tokens[4].parse::<i32>(),
            ) {
                (Ok(x), Ok(y), Ok(z)) => Parsed::TpCoords {
                    name: tokens[1].to_owned(),
                    x,
                    y,
                    z,
                },
                _ => Parsed::TpInvalid,
            },
            _ => Parsed::TpInvalid,
        },
        Some("zones") if tokens.len() == 2 && tokens[1].eq_ignore_ascii_case("reload") => {
            Parsed::ZonesReload
        }
        Some("save") if tokens.len() == 1 => Parsed::Save,
        Some("chatfilter") if tokens.len() == 2 && tokens[1].eq_ignore_ascii_case("reload") => {
            Parsed::ChatFilterReload
        }
        _ => Parsed::Unknown,
    }
}

fn handle_kick(world: &mut World, client_id: &str, actor: &Actor, name: &str, reason: &str) {
    if name.is_empty() {
        audit_admin(actor, "kick", None, Value::Null, "not_found", None);
        audit::reply_system(world, client_id, NOT_FOUND);
        return;
    }
    let Some(target) = find_online(world, name) else {
        audit_admin(actor, "kick", Some(name), Value::Null, "not_found", None);
        audit::reply_system(world, client_id, NOT_FOUND);
        return;
    };
    if target.client_id == client_id || names_match(&actor.name, &target.name) {
        audit_admin(
            actor,
            "kick",
            Some(&target.name),
            Value::Null,
            "denied",
            None,
        );
        audit::reply_system(world, client_id, NOT_ALLOWED);
        return;
    }
    if actor.role == "class_staff" && target.role == "admin" {
        audit_admin(
            actor,
            "kick",
            Some(&target.name),
            Value::Null,
            "denied",
            None,
        );
        audit::reply_system(world, client_id, NOT_ALLOWED);
        return;
    }

    let notice = if reason.is_empty() {
        "You were removed from the world by a teacher.".to_owned()
    } else {
        format!("You were removed from the world by a teacher. {reason}")
    };
    let target_id = target.client_id.clone();
    let target_name = target.name.clone();
    audit::reply_system(world, &target_id, &notice);
    disconnect_client(world, &target_id, &notice);
    audit::reply_system(world, client_id, &format!("Kicked {target_name}."));

    let args = if reason.is_empty() {
        Value::Null
    } else {
        json!({ "reason": reason })
    };
    audit_admin(actor, "kick", Some(&target_name), args, "ok", None);
}

fn handle_tp_player(world: &mut World, client_id: &str, actor: &Actor, name: &str) {
    let Some(target) = find_online(world, name) else {
        audit_admin(actor, "tp", Some(name), Value::Null, "not_found", None);
        audit::reply_system(world, client_id, NOT_FOUND);
        return;
    };
    let Some(actor_ent) = entity_of(world, client_id) else {
        audit_admin(
            actor,
            "tp",
            Some(&target.name),
            Value::Null,
            "error",
            Some(NOT_FOUND),
        );
        audit::reply_system(world, client_id, NOT_FOUND);
        return;
    };
    let (x, y, z) = read_position(world, target.entity);
    let (x, y, z) = beside(x, y, z);
    place_entity(world, actor_ent, x, y, z);
    audit::reply_system(world, client_id, &format!("Teleported to {}.", target.name));
    audit_admin(actor, "tp", Some(&target.name), Value::Null, "ok", None);
}

fn handle_tp_coords(
    world: &mut World,
    client_id: &str,
    actor: &Actor,
    name: &str,
    x: i32,
    y: i32,
    z: i32,
) {
    if !in_bounds(x, y, z) {
        audit_admin(
            actor,
            "tp",
            Some(name),
            json!({ "x": x, "y": y, "z": z }),
            "error",
            Some(BAD_COORDS),
        );
        audit::reply_system(world, client_id, BAD_COORDS);
        return;
    }
    let Some(target) = find_online(world, name) else {
        audit_admin(actor, "tp", Some(name), Value::Null, "not_found", None);
        audit::reply_system(world, client_id, NOT_FOUND);
        return;
    };
    place_entity(world, target.entity, x as f32, y as f32, z as f32);
    audit::reply_system(
        world,
        client_id,
        &format!("Teleported {} to {x} {y} {z}.", target.name),
    );
    audit_admin(
        actor,
        "tp",
        Some(&target.name),
        json!({ "x": x, "y": y, "z": z }),
        "ok",
        None,
    );
}

fn handle_zones_reload(world: &mut World, client_id: &str, actor: &Actor) {
    let result = {
        let mut store = world.write_resource::<ZonesStore>();
        store.try_reload()
    };
    match result {
        Ok(count) => {
            let snapshot = world.read_resource::<ZonesStore>().file.clone();
            world
                .events_mut()
                .dispatch(Event::new("lc:zones").payload(&snapshot).build());
            audit::reply_system(
                world,
                client_id,
                &format!("Zones reloaded ({count} zones)."),
            );
            audit::emit(
                Level::Info,
                "zones_reload",
                json!({
                    "actor_sub": actor.sub,
                    "actor_name": actor.name,
                    "actor_role": actor.role,
                    "result": "ok",
                    "count": count,
                    "world": "lc-mvp",
                }),
            );
            audit_admin(
                actor,
                "zones reload",
                None,
                json!({ "count": count }),
                "ok",
                None,
            );
        }
        Err(reason) => {
            audit::reply_system(
                world,
                client_id,
                &format!("Zones reload failed: {reason}. Keeping previous zones."),
            );
            audit::emit(
                Level::Error,
                "zones_reload",
                json!({
                    "actor_sub": actor.sub,
                    "actor_name": actor.name,
                    "actor_role": actor.role,
                    "result": "error",
                    "error": &reason,
                    "world": "lc-mvp",
                }),
            );
            audit_admin(
                actor,
                "zones reload",
                None,
                Value::Null,
                "error",
                Some(&reason),
            );
        }
    }
}

fn handle_save(world: &mut World, client_id: &str, actor: &Actor) {
    if !world.config().saving {
        let reason = "saving is disabled";
        audit::reply_system(world, client_id, &format!("Save failed: {reason}."));
        audit_admin(actor, "save", None, Value::Null, "error", Some(reason));
        return;
    }
    let missing = world.ecs().try_fetch::<OwnershipStore>().is_none();
    if missing {
        let reason = "ownership store missing";
        audit::reply_system(world, client_id, &format!("Save failed: {reason}."));
        audit_admin(actor, "save", None, Value::Null, "error", Some(reason));
        return;
    }

    world.save_now();
    let chunks = world.chunks().map.len();
    let flushed = {
        let mut store = world.write_resource::<OwnershipStore>();
        let result = store.flush_all();
        let owners = store.cell_count();
        (result, owners)
    };
    match flushed {
        (Ok(_), owners) => {
            audit::reply_system(
                world,
                client_id,
                &format!("World saved (chunks: {chunks}, owners: {owners})."),
            );
            audit_admin(
                actor,
                "save",
                None,
                json!({ "chunks": chunks, "owners": owners }),
                "ok",
                None,
            );
        }
        (Err(reason), _) => {
            audit::reply_system(world, client_id, &format!("Save failed: {reason}."));
            audit_admin(actor, "save", None, Value::Null, "error", Some(&reason));
        }
    }
}

fn handle_chatfilter_reload(world: &mut World, client_id: &str, actor: &Actor) {
    match chat::reload(world) {
        Ok(count) => {
            audit::reply_system(
                world,
                client_id,
                &format!("Chat filter reloaded ({count} rules)."),
            );
            audit_admin(
                actor,
                "chatfilter reload",
                None,
                json!({ "count": count }),
                "ok",
                None,
            );
        }
        Err(reason) => {
            audit::reply_system(
                world,
                client_id,
                &format!("Chat filter reload failed: {reason}. Keeping previous filter."),
            );
            audit_admin(
                actor,
                "chatfilter reload",
                None,
                Value::Null,
                "error",
                Some(&reason),
            );
        }
    }
}

fn read_actor(world: &World, client_id: &str) -> Option<Actor> {
    let identities = world.read_resource::<SessionIdentities>();
    let identity = identities.get(client_id)?;
    if !identity.is_verified() {
        return None;
    }
    let role = identity.claims.get("role")?.as_str()?.to_owned();
    if role.is_empty() {
        return None;
    }
    let sub = identity
        .claims
        .get("sub")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_owned();
    let name = identity.username.clone().unwrap_or_default();
    Some(Actor { sub, name, role })
}

fn find_online(world: &World, name: &str) -> Option<Online> {
    let (client_id, username, entity) = {
        let clients = world.clients();
        let mut fallback = None;
        let mut exact = None;
        for (id, client) in clients.iter() {
            if client.username == name {
                exact = Some((id.clone(), client.username.clone(), client.entity));
                break;
            }
            if fallback.is_none() && client.username.eq_ignore_ascii_case(name) {
                fallback = Some((id.clone(), client.username.clone(), client.entity));
            }
        }
        exact.or(fallback)?
    };
    let role = role_of(world, &client_id);
    Some(Online {
        client_id,
        name: username,
        entity,
        role,
    })
}

fn role_of(world: &World, client_id: &str) -> String {
    let identities = world.read_resource::<SessionIdentities>();
    identities
        .get(client_id)
        .and_then(|identity| identity.claims.get("role"))
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_owned()
}

fn entity_of(world: &World, client_id: &str) -> Option<Entity> {
    world.clients().get(client_id).map(|client| client.entity)
}

fn names_match(left: &str, right: &str) -> bool {
    !left.is_empty() && left.eq_ignore_ascii_case(right)
}

fn in_bounds(x: i32, y: i32, z: i32) -> bool {
    (WORLD_MIN_XZ..=WORLD_MAX_XZ).contains(&x)
        && (WORLD_MIN_Y..=WORLD_MAX_Y).contains(&y)
        && (WORLD_MIN_XZ..=WORLD_MAX_XZ).contains(&z)
}

fn beside(x: f32, y: f32, z: f32) -> (f32, f32, f32) {
    let next_x = x + 1.0;
    if in_bounds(next_x.floor() as i32, y.floor() as i32, z.floor() as i32) {
        (next_x, y, z)
    } else {
        (x, y, z)
    }
}

fn read_position(world: &World, entity: Entity) -> (f32, f32, f32) {
    let positions = world.read_component::<PositionComp>();
    match positions.get(entity) {
        Some(position) => (position.0 .0, position.0 .1, position.0 .2),
        None => (0.0, 0.0, 0.0),
    }
}

fn place_entity(world: &mut World, entity: Entity, x: f32, y: f32, z: f32) {
    {
        let mut positions = world.write_component::<PositionComp>();
        if let Some(position) = positions.get_mut(entity) {
            position.0.set(x, y, z);
        }
    }
    {
        let mut bodies = world.write_component::<RigidBodyComp>();
        if let Some(body) = bodies.get_mut(entity) {
            body.0.velocity.set(0.0, 0.0, 0.0);
            body.0.set_position(x, y, z);
        }
    }
}

fn disconnect_client(world: &mut World, client_id: &str, notice: &str) {
    let removed = world.clients_mut().remove(client_id);
    world
        .write_resource::<SessionIdentities>()
        .remove(client_id);
    world.entity_ids_mut().remove(client_id);
    let Some(client) = removed else {
        return;
    };

    let error = Message::new(&MessageType::Error).text(notice).build();
    world.send(&client.sender, &error);

    let entity = client.entity;
    let handles = world
        .read_component::<InteractorComp>()
        .get(entity)
        .map(|interactor| {
            (
                interactor.body_handle().to_owned(),
                interactor.collider_handle().to_owned(),
            )
        });
    if let Some((body, collider)) = handles {
        world.physics_mut().unregister(&body, &collider);
    }
    if let Err(err) = world.ecs_mut().delete_entity(entity) {
        log::warn!("kick: could not delete entity for {client_id}: {err}");
    }
    world.ecs_mut().maintain();

    let leave = Message::new(&MessageType::Leave).text(client_id).build();
    world.broadcast(leave, ClientFilter::All);
}

fn audit_admin(
    actor: &Actor,
    command: &str,
    target: Option<&str>,
    args: Value,
    result: &str,
    error: Option<&str>,
) {
    let mut payload = json!({
        "command": command,
        "actor_sub": actor.sub,
        "actor_name": actor.name,
        "actor_role": actor.role,
        "result": result,
        "world": "lc-mvp",
    });
    if let Some(target) = target {
        payload["target_name"] = json!(target);
    }
    if !args.is_null() {
        payload["args"] = args;
    }
    if let Some(error) = error {
        payload["error"] = json!(error);
    }
    let level = if result == "error" {
        Level::Error
    } else {
        Level::Info
    };
    audit::emit(level, "admin_command", payload);
}

#[cfg(test)]
mod tests {
    use super::{dispatch_command, read_position};
    use crate::audit::{self, take_replies};
    use crate::chat::ChatFilterStore;
    use crate::guard;
    use crate::zones::{self, ZonesFile, ZonesStore};
    use serde_json::{json, Value};
    use specs::{Builder, WorldExt};
    use std::fs;
    use std::path::PathBuf;
    use voxelize::{
        Client, IDComp, MotionProtocol, NameComp, PositionComp, SessionIdentities, SessionIdentity,
        World, WorldConfig, WsSender,
    };

    fn temp_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "lc-cmd-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write_world(zones_path: PathBuf, chat_path: PathBuf, save: &std::path::Path) -> World {
        let config = WorldConfig::new()
            .preload(false)
            .saving(true)
            .save_dir(save.to_str().unwrap())
            .min_chunk([-8, -8])
            .max_chunk([7, 7])
            .build();
        let mut world = World::new("lc-mvp", &config);
        zones::setup_zones(&mut world, zones_path);
        crate::chat::setup_chat(&mut world, chat_path);
        guard::setup_guards(&mut world, save);
        world
    }

    fn test_world() -> World {
        let dir = temp_dir();
        let chat = dir.join("chat-filter.txt");
        fs::write(&chat, "badword\nslur!block\n").unwrap();
        write_world(zones::default_zones_path(), chat, &dir)
    }

    fn join(world: &mut World, id: &str, name: &str, role: &str, sub: &str, at: (f32, f32, f32)) {
        let (control_tx, _control_rx) = tokio::sync::mpsc::unbounded_channel();
        let (bulk_tx, _bulk_rx) = tokio::sync::mpsc::unbounded_channel();
        let sender = WsSender::new(control_tx, bulk_tx);
        let entity = world
            .ecs_mut()
            .create_entity()
            .with(IDComp::new(id))
            .with(NameComp::new(name))
            .with(PositionComp::new(at.0, at.1, at.2))
            .build();
        world.clients_mut().insert(
            id.to_owned(),
            Client {
                id: id.to_owned(),
                username: name.to_owned(),
                entity,
                sender,
                motion_protocol: MotionProtocol::default(),
            },
        );
        world.write_resource::<SessionIdentities>().insert(
            id.to_owned(),
            SessionIdentity {
                id: Some(id.to_owned()),
                username: Some(name.to_owned()),
                claims: json!({ "role": role, "sub": sub }),
            },
        );
    }

    fn position(world: &World, id: &str) -> (f32, f32, f32) {
        let entity = world.clients().get(id).unwrap().entity;
        read_position(world, entity)
    }

    fn event_named(lines: &[String], event: &str) -> Value {
        lines
            .iter()
            .filter_map(|line| serde_json::from_str::<Value>(line).ok())
            .find(|value| value["event"] == event)
            .unwrap_or_else(|| panic!("missing {event} in {lines:?}"))
    }

    #[test]
    fn kick_tp_save_and_student_rejection() {
        let mut world = test_world();
        join(
            &mut world,
            "u_admin",
            "ms_admin",
            "admin",
            "sub-admin",
            (0.0, 10.0, 0.0),
        );
        join(
            &mut world,
            "u_staff",
            "ms_chan",
            "class_staff",
            "sub-staff",
            (4.0, 10.0, 0.0),
        );
        join(
            &mut world,
            "u_stu",
            "stu_b",
            "student",
            "sub-stu",
            (10.0, 12.0, -3.0),
        );
        join(
            &mut world,
            "u_other",
            "stu_c",
            "student",
            "sub-other",
            (20.0, 12.0, 1.0),
        );

        audit::start_capture();
        dispatch_command(&mut world, "u_staff", "kick stu_b griefing hard");
        let replies = take_replies(&mut world);
        assert!(replies.iter().any(|line| line == "Kicked stu_b."));
        assert!(replies
            .iter()
            .any(|line| { line == "You were removed from the world by a teacher. griefing hard" }));
        assert!(world.clients().get("u_stu").is_none());
        assert!(world.clients().get("u_staff").is_some());
        let kick_log = event_named(&audit::take_capture(), "admin_command");
        assert_eq!(kick_log["command"], "kick");
        assert_eq!(kick_log["result"], "ok");
        assert_eq!(kick_log["actor_role"], "class_staff");
        assert_eq!(kick_log["actor_name"], "ms_chan");
        assert_eq!(kick_log["target_name"], "stu_b");
        assert_eq!(kick_log["args"]["reason"], "griefing hard");
        assert_eq!(kick_log["world"], "lc-mvp");
        let ts = kick_log["ts"].as_str().unwrap();
        assert!(ts.ends_with("+08:00"), "{ts}");

        dispatch_command(&mut world, "u_admin", "kick ms_admin");
        assert_eq!(take_replies(&mut world), vec!["Not allowed.".to_owned()]);
        assert!(world.clients().get("u_admin").is_some());

        dispatch_command(&mut world, "u_staff", "kick ms_admin");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Not allowed."));
        assert!(world.clients().get("u_admin").is_some());

        dispatch_command(&mut world, "u_admin", "kick nobody");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Player not found."));

        dispatch_command(&mut world, "u_staff", "tp stu_c");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Teleported to stu_c."));
        assert_eq!(position(&world, "u_staff"), (21.0, 12.0, 1.0));

        dispatch_command(&mut world, "u_admin", "tp stu_c 5 6 7");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Teleported stu_c to 5 6 7."));
        assert_eq!(position(&world, "u_other"), (5.0, 6.0, 7.0));

        dispatch_command(&mut world, "u_admin", "tp stu_c 999 1 1");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Invalid coordinates."));
        assert_eq!(position(&world, "u_other"), (5.0, 6.0, 7.0));

        dispatch_command(&mut world, "u_admin", "tp stu_c 1 2");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line == "Invalid coordinates."));

        dispatch_command(&mut world, "u_admin", "save");
        let saved = take_replies(&mut world);
        assert!(
            saved
                .iter()
                .any(|line| line.starts_with("World saved (chunks:")),
            "{saved:?}"
        );
        assert!(saved.iter().any(|line| line.contains("owners:")));

        for command in [
            "kick stu_c",
            "tp stu_c",
            "tp stu_c 1 2 3",
            "zones reload",
            "save",
            "chatfilter reload",
            "secret",
        ] {
            dispatch_command(&mut world, "u_other", command);
            assert_eq!(
                take_replies(&mut world),
                vec!["Unknown command.".to_owned()],
                "{command}"
            );
        }
        assert!(world.clients().get("u_other").is_some());

        dispatch_command(&mut world, "u_staff", "zones reload");
        assert_eq!(
            take_replies(&mut world),
            vec!["Unknown command.".to_owned()]
        );
        dispatch_command(&mut world, "u_staff", "save");
        assert_eq!(
            take_replies(&mut world),
            vec!["Unknown command.".to_owned()]
        );
        dispatch_command(&mut world, "u_staff", "chatfilter reload");
        assert_eq!(
            take_replies(&mut world),
            vec!["Unknown command.".to_owned()]
        );
    }

    #[test]
    fn zones_reload_swaps_on_success_and_keeps_previous_on_failure() {
        let dir = temp_dir();
        let zones_path = dir.join("zones.json");
        let original = ZonesFile::embedded();
        fs::write(&zones_path, serde_json::to_string(&original).unwrap()).unwrap();
        let chat = dir.join("chat-filter.txt");
        fs::write(&chat, "badword\n").unwrap();
        let mut world = write_world(zones_path.clone(), chat, &dir);
        join(
            &mut world,
            "u_admin",
            "ms_admin",
            "admin",
            "sub-admin",
            (0.0, 1.0, 0.0),
        );

        let mut edited = original.clone();
        edited
            .zones
            .iter_mut()
            .find(|zone| zone.id == "spawn")
            .unwrap()
            .label = "Plaza Reloaded".into();
        fs::write(&zones_path, serde_json::to_string(&edited).unwrap()).unwrap();

        audit::start_capture();
        dispatch_command(&mut world, "u_admin", "zones reload");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line.starts_with("Zones reloaded (") && line.ends_with(" zones).")));
        let label = world
            .read_resource::<ZonesStore>()
            .file
            .zones
            .iter()
            .find(|zone| zone.id == "spawn")
            .unwrap()
            .label
            .clone();
        assert_eq!(label, "Plaza Reloaded");
        let reload_log = event_named(&audit::take_capture(), "zones_reload");
        assert_eq!(reload_log["result"], "ok");
        assert_eq!(reload_log["actor_role"], "admin");

        fs::write(
            &zones_path,
            r#"{"schema":1,"world":"lc-mvp","defaultKind":"protected","zones":[
                {"id":"spawn","kind":"spawn","label":"S","min":[-24,0,-24],"max":[23,63,23]},
                {"id":"build-a","kind":"build","label":"A","min":[-10,1,-10],"max":[10,20,10]}
            ]}"#,
        )
        .unwrap();
        dispatch_command(&mut world, "u_admin", "zones reload");
        let failed = take_replies(&mut world);
        assert!(failed.iter().any(|line| {
            line.starts_with("Zones reload failed:") && line.contains("Keeping previous zones.")
        }));
        let label = world
            .read_resource::<ZonesStore>()
            .file
            .zones
            .iter()
            .find(|zone| zone.id == "spawn")
            .unwrap()
            .label
            .clone();
        assert_eq!(label, "Plaza Reloaded");
    }

    #[test]
    fn chatfilter_reload_is_admin_only() {
        let mut world = test_world();
        join(
            &mut world,
            "u_admin",
            "ms_admin",
            "admin",
            "sub-admin",
            (0.0, 1.0, 0.0),
        );
        let path = world
            .read_resource::<ChatFilterStore>()
            .filter_path()
            .to_owned();
        fs::write(&path, "freshword\n").unwrap();
        dispatch_command(&mut world, "u_admin", "chatfilter reload");
        assert!(take_replies(&mut world)
            .iter()
            .any(|line| line.starts_with("Chat filter reloaded (")));
        let masked = world.read_resource::<ChatFilterStore>().apply("freshword");
        assert_eq!(
            masked,
            crate::chat::ApplyResult::Allow("*********".to_owned())
        );
    }

    #[test]
    fn kick_reason_secret_is_redacted_in_the_audit_line() {
        let mut world = test_world();
        join(
            &mut world,
            "u_admin",
            "ms_admin",
            "admin",
            "sub-admin",
            (0.0, 1.0, 0.0),
        );
        join(
            &mut world,
            "u_stu",
            "stu_b",
            "student",
            "sub-stu",
            (1.0, 1.0, 1.0),
        );
        audit::start_capture();
        dispatch_command(
            &mut world,
            "u_admin",
            "kick stu_b eyJhbGciOiJub25lIn0.payload.sig",
        );
        let lines = audit::take_capture();
        assert!(lines.iter().all(|line| !line.contains("eyJ")));
        let kick_log = event_named(&lines, "admin_command");
        assert_eq!(kick_log["args"]["reason"], "[redacted]");
        assert_eq!(kick_log["result"], "ok");
    }
}
