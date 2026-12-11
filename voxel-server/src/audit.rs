//! Single-line JSON audit logs for Learning Community world rules.
//!
//! Lines go to stdout for the Docker log driver. They never include ticket,
//! JWT, or secret material, and chat blocks record a rule id only.

use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};
use voxelize::{ChatMessageProtocol, ClientFilter, Message, MessageType, World};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Level {
    Info,
    Error,
}

#[derive(Default)]
pub struct OutboundNotes {
    lines: Vec<(String, String)>,
}

impl OutboundNotes {
    fn push(&mut self, client_id: &str, body: &str) {
        self.lines.push((client_id.to_owned(), body.to_owned()));
        if self.lines.len() > 100 {
            let overflow = self.lines.len() - 100;
            self.lines.drain(0..overflow);
        }
    }
}

/// System chat addressed to one client. This path does not run the chat guard,
/// so staff replies and kick notices are not masked or rate-limited.
pub fn reply_system(world: &mut World, client_id: &str, body: &str) {
    let missing = world.ecs().try_fetch::<OutboundNotes>().is_none();
    if missing {
        world.ecs_mut().insert(OutboundNotes::default());
    }
    world
        .write_resource::<OutboundNotes>()
        .push(client_id, body);

    let world_name = world.name.clone();
    let chat = ChatMessageProtocol {
        r#type: "SYSTEM".to_owned(),
        sender: "Server".to_owned(),
        body: body.to_owned(),
        ..Default::default()
    };
    let message = Message::new(&MessageType::Chat)
        .world_name(&world_name)
        .chat(chat)
        .build();
    world.broadcast(message, ClientFilter::Include(vec![client_id.to_owned()]));
}

pub(crate) fn limit_chars(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        text.to_owned()
    } else {
        text.chars().take(max).collect()
    }
}

pub fn emit(level: Level, event: &str, extra: Value) {
    let mut fields = match extra {
        Value::Object(map) => map,
        _ => Map::new(),
    };
    let mut value = Value::Object(std::mem::take(&mut fields));
    redact_value(&mut value);
    if let Value::Object(redacted) = value {
        fields = redacted;
    }

    let mut ordered = Map::new();
    ordered.insert("ts".to_owned(), Value::String(hkt_now()));
    ordered.insert("event".to_owned(), Value::String(event.to_owned()));
    for (key, field) in fields {
        if key != "ts" && key != "event" {
            ordered.insert(key, field);
        }
    }
    if !ordered.contains_key("world") {
        ordered.insert("world".to_owned(), json!("lc-mvp"));
    }

    let line = Value::Object(ordered).to_string();
    println!("{line}");
    match level {
        Level::Info => log::info!("{line}"),
        Level::Error => log::error!("{line}"),
    }
    #[cfg(test)]
    record_line(&line);
}

fn hkt_now() -> String {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format_hkt_ms(ms)
}

pub(crate) fn format_hkt_ms(ms: u128) -> String {
    let ms = i64::try_from(ms).unwrap_or(i64::MAX);
    let millis = ms.rem_euclid(1000);
    let hkt_secs = ms.div_euclid(1000) + 8 * 3600;
    let days = hkt_secs.div_euclid(86_400);
    let tod = hkt_secs.rem_euclid(86_400) as u32;
    let hour = tod / 3600;
    let minute = (tod % 3600) / 60;
    let second = tod % 60;
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}+08:00")
}

/// Howard Hinnant's `civil_from_days`. `days` is days since 1970-01-01 (can be negative).
fn civil_from_days(days: i64) -> (i32, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let mut year = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    if month <= 2 {
        year += 1;
    }
    (year as i32, month as u32, day as u32)
}

fn redact_value(value: &mut Value) {
    match value {
        Value::Object(map) => {
            let keys: Vec<String> = map.keys().cloned().collect();
            for key in keys {
                if forbidden_key(&key) {
                    map.insert(key, Value::String("[redacted]".to_owned()));
                    continue;
                }
                if let Some(child) = map.get_mut(&key) {
                    redact_value(child);
                }
            }
        }
        Value::Array(items) => {
            for item in items {
                redact_value(item);
            }
        }
        Value::String(text) if text.contains("eyJ") => {
            *text = "[redacted]".to_owned();
        }
        _ => {}
    }
}

fn forbidden_key(key: &str) -> bool {
    matches!(
        key.to_ascii_lowercase().as_str(),
        "ticket"
            | "jwt"
            | "secret"
            | "password"
            | "authorization"
            | "transport_secret"
            | "private_key"
            | "body"
            | "chat"
    )
}

#[cfg(test)]
thread_local! {
    static CAPTURE: std::cell::RefCell<Option<Vec<String>>> = const { std::cell::RefCell::new(None) };
}

#[cfg(test)]
fn record_line(line: &str) {
    CAPTURE.with(|slot| {
        if let Some(buf) = slot.borrow_mut().as_mut() {
            buf.push(line.to_owned());
        }
    });
}

#[cfg(test)]
pub fn start_capture() {
    CAPTURE.with(|slot| *slot.borrow_mut() = Some(Vec::new()));
}

#[cfg(test)]
pub fn take_capture() -> Vec<String> {
    CAPTURE.with(|slot| slot.borrow_mut().take().unwrap_or_default())
}

#[cfg(test)]
pub fn take_replies(world: &mut World) -> Vec<String> {
    let missing = world.ecs().try_fetch::<OutboundNotes>().is_none();
    if missing {
        return Vec::new();
    }
    world
        .write_resource::<OutboundNotes>()
        .lines
        .drain(..)
        .map(|(_, body)| body)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hkt_epoch_and_y2k() {
        assert_eq!(format_hkt_ms(0), "1970-01-01T08:00:00.000+08:00");
        let y2k_ms = 10_957_i64 * 86_400 * 1000;
        assert_eq!(
            format_hkt_ms(y2k_ms as u128),
            "2000-01-01T08:00:00.000+08:00"
        );
    }

    #[test]
    fn emit_redacts_secrets_and_is_one_json_line() {
        start_capture();
        emit(
            Level::Info,
            "admin_command",
            json!({
                "command": "kick",
                "result": "ok",
                "ticket": "should-hide",
                "args": { "reason": "eyJhbGciOiJub25lIn0.payload.sig" },
                "body": "raw chat must not survive",
            }),
        );
        let lines = take_capture();
        assert_eq!(lines.len(), 1);
        assert!(!lines[0].contains('\n'));
        let value: Value = serde_json::from_str(&lines[0]).unwrap();
        assert_eq!(value["event"], "admin_command");
        assert_eq!(value["ticket"], "[redacted]");
        assert_eq!(value["body"], "[redacted]");
        assert_eq!(value["args"]["reason"], "[redacted]");
        assert!(!lines[0].contains("eyJ"));
        assert!(!lines[0].contains("raw chat"));
        let ts = value["ts"].as_str().unwrap();
        assert!(ts.ends_with("+08:00"), "{ts}");
        assert_eq!(ts.len(), "1970-01-01T08:00:00.000+08:00".len());
    }
}
