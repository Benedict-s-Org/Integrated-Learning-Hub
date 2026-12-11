//! Chat filter (`config/chat-filter.txt`) and `set_chat_guard` (Phase 4 §3).
//!
//! Commands never reach this guard: voxelize routes a leading `/` to the
//! command handler. System replies sent with [`crate::audit::reply_system`]
//! also skip it.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::json;
use voxelize::{SessionIdentities, World};

use crate::audit::{self, Level};

pub const MAX_CHAT_CHARS: usize = 200;
const CHAT_INTERVAL: Duration = Duration::from_secs(2);
const EMBEDDED_FILTER: &str = include_str!("../config/chat-filter.txt");

const RATE_LIMIT_REPLY: &str = "You're sending messages too fast.";
const BLOCK_REPLY: &str = "Message not sent: please keep chat kind.";

#[derive(Debug)]
enum RuleKind {
    Word(String),
    Substring(String),
    Pattern(regex::Regex),
}

struct Rule {
    id: String,
    kind: RuleKind,
    block: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SkippedRule {
    pub id: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApplyResult {
    Allow(String),
    Block { rule_id: String },
}

pub struct ChatFilter {
    rules: Vec<Rule>,
}

impl ChatFilter {
    pub fn parse(text: &str) -> (Self, Vec<SkippedRule>) {
        let mut rules = Vec::new();
        let mut skipped = Vec::new();
        for (idx, line) in text.lines().enumerate() {
            let line_no = idx + 1;
            match parse_line(line_no, line) {
                Ok(None) => {}
                Ok(Some(rule)) => rules.push(rule),
                Err(()) => skipped.push(SkippedRule {
                    id: format!("L{line_no}"),
                }),
            }
        }
        (Self { rules }, skipped)
    }

    pub fn embedded() -> (Self, Vec<SkippedRule>) {
        Self::parse(EMBEDDED_FILTER)
    }

    pub fn rule_count(&self) -> usize {
        self.rules.len()
    }

    pub fn apply(&self, body: &str) -> ApplyResult {
        for rule in &self.rules {
            if rule.block && !ranges_for(&rule.kind, body).is_empty() {
                return ApplyResult::Block {
                    rule_id: rule.id.clone(),
                };
            }
        }
        let mut ranges = Vec::new();
        for rule in &self.rules {
            if !rule.block {
                ranges.extend(ranges_for(&rule.kind, body));
            }
        }
        ApplyResult::Allow(mask(body, &ranges))
    }
}

pub struct ChatFilterStore {
    filter: ChatFilter,
    path: PathBuf,
    rate: HashMap<String, Instant>,
}

impl ChatFilterStore {
    #[cfg(test)]
    pub(crate) fn filter_path(&self) -> &Path {
        &self.path
    }

    #[cfg(test)]
    pub(crate) fn apply(&self, body: &str) -> ApplyResult {
        self.filter.apply(body)
    }
}

pub fn default_chat_filter_path() -> PathBuf {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("config/chat-filter.txt");
    if manifest.exists() {
        return manifest;
    }
    PathBuf::from("config/chat-filter.txt")
}

pub fn setup_chat(world: &mut World, path: PathBuf) {
    let (filter, skipped) = match load_path(&path) {
        Ok(loaded) => loaded,
        Err(err) => {
            log::warn!("chat filter: {err}; using embedded defaults");
            ChatFilter::embedded()
        }
    };
    log_skipped(&skipped);
    world.ecs_mut().insert(ChatFilterStore {
        filter,
        path,
        rate: HashMap::new(),
    });
    world.set_chat_guard(|world, client_id, chat| {
        apply_chat_guard(world, client_id, &mut chat.body)
    });
}

pub fn reload(world: &mut World) -> Result<usize, String> {
    let missing = world.ecs().try_fetch::<ChatFilterStore>().is_none();
    if missing {
        return Err("chat filter is not loaded".to_owned());
    }
    let path = world.read_resource::<ChatFilterStore>().path.clone();
    let (filter, skipped) = load_path(&path)?;
    log_skipped(&skipped);
    let count = filter.rule_count();
    world.write_resource::<ChatFilterStore>().filter = filter;
    Ok(count)
}

/// Returns whether the (possibly rewritten) line may be broadcast.
pub fn apply_chat_guard(world: &mut World, client_id: &str, body: &mut String) -> bool {
    if !session_verified(world, client_id) {
        body.clear();
        return false;
    }

    let truncated = audit::limit_chars(body, MAX_CHAT_CHARS);
    if truncated.trim().is_empty() {
        body.clear();
        return false;
    }

    let key = rate_key(world, client_id);
    if !consume_rate(world, &key) {
        audit::reply_system(world, client_id, RATE_LIMIT_REPLY);
        body.clear();
        return false;
    }

    let outcome = world
        .read_resource::<ChatFilterStore>()
        .filter
        .apply(&truncated);
    match outcome {
        ApplyResult::Allow(text) => {
            *body = text;
            true
        }
        ApplyResult::Block { rule_id } => {
            let (sub, name, role) = actor_fields(world, client_id);
            audit::emit(
                Level::Info,
                "chat_blocked",
                json!({
                    "rule_id": rule_id,
                    "actor_sub": sub,
                    "actor_name": name,
                    "actor_role": role,
                    "result": "ok",
                    "world": "lc-mvp",
                }),
            );
            audit::reply_system(world, client_id, BLOCK_REPLY);
            body.clear();
            false
        }
    }
}

pub(crate) fn rate_open(previous: Option<Instant>, now: Instant) -> bool {
    match previous {
        None => true,
        Some(previous) => now
            .checked_duration_since(previous)
            .map(|elapsed| elapsed >= CHAT_INTERVAL)
            .unwrap_or(false),
    }
}

pub(crate) fn log_skipped(skipped: &[SkippedRule]) {
    for rule in skipped {
        audit::emit(
            Level::Error,
            "chat_filter_rule_skipped",
            json!({
                "rule_id": rule.id,
                "result": "error",
                "error": "invalid regex",
                "world": "lc-mvp",
            }),
        );
    }
}

fn load_path(path: &Path) -> Result<(ChatFilter, Vec<SkippedRule>), String> {
    let raw =
        fs::read_to_string(path).map_err(|err| format!("cannot read {}: {err}", path.display()))?;
    Ok(ChatFilter::parse(&raw))
}

fn parse_line(line_no: usize, raw: &str) -> Result<Option<Rule>, ()> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.starts_with('#') {
        return Ok(None);
    }
    let (body, block) = match trimmed.strip_suffix("!block") {
        Some(stripped) => (stripped.trim_end(), true),
        None => (trimmed, false),
    };
    if body.is_empty() {
        return Err(());
    }
    let id = format!("L{line_no}");
    if let Some(pattern) = body.strip_prefix("re:") {
        if pattern.is_empty() {
            return Err(());
        }
        match regex::Regex::new(pattern) {
            Ok(compiled) => Ok(Some(Rule {
                id,
                kind: RuleKind::Pattern(compiled),
                block,
            })),
            Err(_) => {
                log::warn!("chat filter: skipping L{line_no}: invalid regex");
                Err(())
            }
        }
    } else if let Some(pattern) = body.strip_prefix('~') {
        if pattern.is_empty() {
            return Err(());
        }
        Ok(Some(Rule {
            id,
            kind: RuleKind::Substring(pattern.to_owned()),
            block,
        }))
    } else {
        Ok(Some(Rule {
            id,
            kind: RuleKind::Word(body.to_owned()),
            block,
        }))
    }
}

fn ranges_for(kind: &RuleKind, body: &str) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    match kind {
        RuleKind::Word(needle) => push_matches(body, needle, true, &mut out),
        RuleKind::Substring(needle) => push_matches(body, needle, false, &mut out),
        RuleKind::Pattern(pattern) => {
            for found in pattern.find_iter(body) {
                if found.start() < found.end() {
                    out.push((found.start(), found.end()));
                }
            }
        }
    }
    out
}

fn push_matches(body: &str, needle: &str, word: bool, out: &mut Vec<(usize, usize)>) {
    if needle.is_empty() {
        return;
    }
    let bytes = body.as_bytes();
    let needle_len = needle.len();
    let mut index = 0;
    while index < bytes.len() {
        if !body.is_char_boundary(index) {
            index += 1;
            continue;
        }
        let end = index + needle_len;
        if end <= bytes.len()
            && body.is_char_boundary(end)
            && bytes[index..end].eq_ignore_ascii_case(needle.as_bytes())
            && (!word || word_edges(body, index, end))
        {
            out.push((index, end));
            index = end;
            continue;
        }
        index += body[index..]
            .chars()
            .next()
            .map(|ch| ch.len_utf8())
            .unwrap_or(1);
    }
}

fn word_edges(body: &str, start: usize, end: usize) -> bool {
    let before_ok = start == 0 || !is_word_char(body[..start].chars().next_back().unwrap_or(' '));
    let after_ok = end >= body.len() || !is_word_char(body[end..].chars().next().unwrap_or(' '));
    before_ok && after_ok
}

fn is_word_char(ch: char) -> bool {
    ch.is_ascii_alphanumeric() || ch == '_'
}

fn mask(body: &str, ranges: &[(usize, usize)]) -> String {
    if ranges.is_empty() {
        return body.to_owned();
    }
    let mut covered = vec![false; body.len()];
    for &(start, end) in ranges {
        let end = end.min(covered.len());
        let start = start.min(end);
        for slot in &mut covered[start..end] {
            *slot = true;
        }
    }
    let mut out = String::with_capacity(body.len());
    for (index, ch) in body.char_indices() {
        if covered[index] {
            out.push('*');
        } else {
            out.push(ch);
        }
    }
    out
}

fn session_verified(world: &World, client_id: &str) -> bool {
    let identities = world.read_resource::<SessionIdentities>();
    identities
        .get(client_id)
        .map(|identity| identity.is_verified())
        .unwrap_or(false)
}

fn rate_key(world: &World, client_id: &str) -> String {
    let identities = world.read_resource::<SessionIdentities>();
    identities
        .get(client_id)
        .and_then(|identity| identity.claims.get("sub"))
        .and_then(|value| value.as_str())
        .filter(|sub| !sub.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| client_id.to_owned())
}

fn consume_rate(world: &mut World, key: &str) -> bool {
    let mut store = world.write_resource::<ChatFilterStore>();
    let now = Instant::now();
    let previous = store.rate.get(key).copied();
    if rate_open(previous, now) {
        store.rate.insert(key.to_owned(), now);
        true
    } else {
        false
    }
}

fn actor_fields(world: &World, client_id: &str) -> (String, String, String) {
    let identities = world.read_resource::<SessionIdentities>();
    let Some(identity) = identities.get(client_id) else {
        return (String::new(), String::new(), String::new());
    };
    let sub = identity
        .claims
        .get("sub")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_owned();
    let role = identity
        .claims
        .get("role")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .to_owned();
    let name = identity.username.clone().unwrap_or_default();
    (sub, name, role)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::audit::{self, take_replies};
    use serde_json::{json, Value};
    use voxelize::{SessionIdentity, WorldConfig};

    fn filter_text() -> &'static str {
        "\
badword
~examplebadsubstring
re:(?i)\\bf+u+c+k+\\b
slur!block
re:[
"
    }

    #[test]
    fn parses_word_substring_regex_and_skips_bad_regex() {
        let (filter, skipped) = ChatFilter::parse(filter_text());
        assert_eq!(filter.rule_count(), 4);
        assert_eq!(skipped.len(), 1);
        assert_eq!(skipped[0].id, "L5");
        assert!(matches!(
            filter.apply("hello badword!"),
            ApplyResult::Allow(text) if text == "hello *******!"
        ));
        assert!(matches!(
            filter.apply("BADWORD"),
            ApplyResult::Allow(text) if text == "*******"
        ));
        assert!(matches!(
            filter.apply("badwording"),
            ApplyResult::Allow(text) if text == "badwording"
        ));
        assert!(matches!(
            filter.apply("xxExampleBadSubstringyy"),
            ApplyResult::Allow(text) if text == "xx*******************yy"
        ));
        assert!(matches!(
            filter.apply("oh fuck"),
            ApplyResult::Allow(text) if text == "oh ****"
        ));
        assert!(matches!(
            filter.apply("firetruck"),
            ApplyResult::Allow(text) if text == "firetruck"
        ));
        assert!(matches!(
            filter.apply("no slur here"),
            ApplyResult::Block { rule_id } if rule_id == "L4"
        ));
    }

    #[test]
    fn embedded_filter_compiles() {
        let (filter, skipped) = ChatFilter::embedded();
        assert!(skipped.is_empty(), "{skipped:?}");
        assert!(filter.rule_count() >= 3);
    }

    #[test]
    fn skipped_regex_log_has_rule_id_only() {
        let (_filter, skipped) = ChatFilter::parse("re:[\n");
        audit::start_capture();
        log_skipped(&skipped);
        let lines = audit::take_capture();
        assert_eq!(lines.len(), 1);
        let value: Value = serde_json::from_str(&lines[0]).unwrap();
        assert_eq!(value["event"], "chat_filter_rule_skipped");
        assert_eq!(value["rule_id"], "L1");
        assert_eq!(value["error"], "invalid regex");
        assert!(!lines[0].contains("re:["));
    }

    #[test]
    fn rate_window_is_two_seconds() {
        let start = Instant::now();
        assert!(rate_open(None, start));
        assert!(!rate_open(Some(start), start));
        assert!(!rate_open(Some(start), start + Duration::from_millis(1999)));
        assert!(rate_open(Some(start), start + Duration::from_secs(2)));
    }

    fn chat_world(filter: &str) -> World {
        let dir = std::env::temp_dir().join(format!(
            "lc-chat-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("chat-filter.txt");
        fs::write(&path, filter).unwrap();
        let config = WorldConfig::new().saving(false).build();
        let mut world = World::new("lc-mvp", &config);
        setup_chat(&mut world, path);
        world
    }

    fn verify(world: &mut World, client_id: &str, name: &str, role: &str, sub: &str) {
        world.write_resource::<SessionIdentities>().insert(
            client_id.to_owned(),
            SessionIdentity {
                id: Some(client_id.to_owned()),
                username: Some(name.to_owned()),
                claims: json!({ "role": role, "sub": sub }),
            },
        );
    }

    #[test]
    fn guard_truncates_masks_blocks_and_rate_limits() {
        let mut world = chat_world(filter_text());
        verify(&mut world, "u_long", "long_name", "student", "sub-long");
        verify(&mut world, "u_mask", "mask_name", "student", "sub-mask");
        verify(&mut world, "u_block", "block_name", "student", "sub-block");
        verify(&mut world, "u_fast", "fast_name", "student", "sub-fast");

        let mut body = "é".repeat(201);
        assert!(apply_chat_guard(&mut world, "u_long", &mut body));
        assert_eq!(body.chars().count(), 200);

        let mut word = "see badword".to_owned();
        assert!(apply_chat_guard(&mut world, "u_mask", &mut word));
        assert_eq!(word, "see *******");

        let mut blocked = "you slur please".to_owned();
        audit::start_capture();
        assert!(!apply_chat_guard(&mut world, "u_block", &mut blocked));
        assert!(blocked.is_empty());
        let replies = take_replies(&mut world);
        assert!(replies.iter().any(|line| line == BLOCK_REPLY));
        let logs = audit::take_capture();
        let blocked_log = logs
            .iter()
            .find(|line| line.contains("chat_blocked"))
            .expect("chat_blocked");
        let value: Value = serde_json::from_str(blocked_log).unwrap();
        assert_eq!(value["rule_id"], "L4");
        assert_eq!(value["actor_sub"], "sub-block");
        assert!(!blocked_log.contains("you slur"));
        assert!(!blocked_log.contains("please"));

        let mut first = "hello".to_owned();
        assert!(apply_chat_guard(&mut world, "u_fast", &mut first));
        let mut again = "hello again".to_owned();
        assert!(!apply_chat_guard(&mut world, "u_fast", &mut again));
        let fast = take_replies(&mut world);
        assert!(fast.iter().any(|line| line == RATE_LIMIT_REPLY));
    }

    #[test]
    fn unverified_chat_is_dropped() {
        let mut world = chat_world("badword\n");
        let mut body = "hello badword".to_owned();
        assert!(!apply_chat_guard(&mut world, "ghost", &mut body));
        assert!(body.is_empty());
        assert!(take_replies(&mut world).is_empty());

        world
            .write_resource::<SessionIdentities>()
            .insert("anon".to_owned(), SessionIdentity::anonymous());
        let mut body = "hello".to_owned();
        assert!(!apply_chat_guard(&mut world, "anon", &mut body));
        assert!(take_replies(&mut world).is_empty());
    }

    #[test]
    fn system_reply_is_not_filtered() {
        let mut world = chat_world("badword\n");
        verify(&mut world, "u_admin", "admin1", "admin", "sub-admin");
        audit::reply_system(&mut world, "u_admin", "badword stays");
        assert_eq!(take_replies(&mut world), vec!["badword stays".to_owned()]);
    }

    #[test]
    fn reload_swaps_rules() {
        let mut world = chat_world("oldword\n");
        verify(&mut world, "u_admin", "admin1", "admin", "sub-admin");
        let path = world.read_resource::<ChatFilterStore>().path.clone();
        fs::write(&path, "newword\nre:[\n").unwrap();
        audit::start_capture();
        let count = reload(&mut world).unwrap();
        assert_eq!(count, 1);
        let logs = audit::take_capture();
        assert!(logs
            .iter()
            .any(|line| line.contains("chat_filter_rule_skipped")));
        assert!(!logs.iter().any(|line| line.contains("re:[")));

        let filter_now = world
            .read_resource::<ChatFilterStore>()
            .filter
            .apply("oldword");
        assert_eq!(filter_now, ApplyResult::Allow("oldword".to_owned()));
        let masked = world
            .read_resource::<ChatFilterStore>()
            .filter
            .apply("newword");
        assert_eq!(masked, ApplyResult::Allow("*******".to_owned()));
    }
}
