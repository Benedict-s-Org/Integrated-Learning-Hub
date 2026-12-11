use std::env;
use std::path::PathBuf;

const DEFAULT_PORT: u16 = 4000;
const DEFAULT_DATA_DIR: &str = "./data/worlds";
const DEFAULT_JOIN_SECRET: &str = "dev";
const WORLD_NAME: &str = "lc-mvp";
#[cfg(not(debug_assertions))]
const MIN_TRANSPORT_SECRET_LEN: usize = 32;

/// One Ed25519 public key entry from `VOXEL_TICKET_PUBLIC_KEYS`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TicketPublicKey {
    pub kid: String,
    pub pem: String,
}

/// Process configuration for `lc-voxel-server`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    pub port: u16,
    /// Bind address. Anonymous mode defaults to loopback.
    /// `VOXEL_BIND_ADDR` overrides it (Compose sets `0.0.0.0` for Caddy).
    pub addr: String,
    pub data_dir: PathBuf,
    pub join_secret: String,
    pub transport_secret: Option<String>,
    pub allow_anon: bool,
    pub ticket_public_keys: Vec<TicketPublicKey>,
    pub allowed_origins: Vec<String>,
    /// Production (release) builds reject tickets whose `kid` starts with `dev-`.
    pub reject_dev_kids: bool,
}

impl Config {
    /// Load from environment. Release builds refuse anonymous mode and require
    /// ticket public keys plus a transport secret of at least 32 bytes.
    pub fn from_env() -> Result<Self, String> {
        let anon_raw = env::var("VOXEL_DEV_ALLOW_ANON").ok();

        #[cfg(not(debug_assertions))]
        {
            if anon_raw.is_some() {
                return Err(
                    "VOXEL_DEV_ALLOW_ANON is set, but anonymous mode is not allowed in release builds. \
                     Unset the variable and configure VOXEL_TICKET_PUBLIC_KEYS + VOXEL_TRANSPORT_SECRET."
                        .to_owned(),
                );
            }
        }

        #[cfg(debug_assertions)]
        let allow_anon = anon_raw.as_deref() == Some("1");
        #[cfg(not(debug_assertions))]
        let allow_anon = false;

        let port = match env::var("VOXEL_PORT") {
            Ok(raw) if !raw.is_empty() => raw
                .parse::<u16>()
                .map_err(|e| format!("VOXEL_PORT must be a u16: {e}"))?,
            _ => DEFAULT_PORT,
        };

        let data_dir = match env::var("VOXEL_DATA_DIR") {
            Ok(raw) if !raw.is_empty() => PathBuf::from(raw),
            _ => PathBuf::from(DEFAULT_DATA_DIR),
        };

        let join_secret = match env::var("VOXEL_JOIN_SECRET") {
            Ok(raw) if !raw.is_empty() => raw,
            _ => DEFAULT_JOIN_SECRET.to_owned(),
        };

        let transport_secret = match env::var("VOXEL_TRANSPORT_SECRET") {
            Ok(raw) if !raw.is_empty() => Some(raw),
            _ => None,
        };

        let ticket_public_keys = parse_ticket_public_keys_from_env()?;
        let allowed_origins = parse_allowed_origins_from_env();

        #[cfg(not(debug_assertions))]
        {
            if ticket_public_keys.is_empty() {
                return Err(
                    "VOXEL_TICKET_PUBLIC_KEYS is required in release builds (ticket auth). \
                     Generate keys with: node scripts/gen-voxel-keys.mjs"
                        .to_owned(),
                );
            }
            match &transport_secret {
                Some(secret) if secret.len() >= MIN_TRANSPORT_SECRET_LEN => {}
                Some(_) => {
                    return Err(format!(
                        "VOXEL_TRANSPORT_SECRET must be at least {MIN_TRANSPORT_SECRET_LEN} characters in release builds"
                    ));
                }
                None => {
                    return Err(
                        "VOXEL_TRANSPORT_SECRET is required in release builds (at least 32 characters)"
                            .to_owned(),
                    );
                }
            }
            if allowed_origins.is_empty() {
                return Err("VOXEL_ALLOWED_ORIGINS is required in release builds".to_owned());
            }
            if allowed_origins.iter().any(|o| origin_is_localhost(o)) {
                return Err(
                    "VOXEL_ALLOWED_ORIGINS must not include localhost in release builds".to_owned(),
                );
            }
        }

        #[cfg(debug_assertions)]
        {
            if !allow_anon && ticket_public_keys.is_empty() {
                return Err(
                    "Ticket auth requires VOXEL_TICKET_PUBLIC_KEYS, or set VOXEL_DEV_ALLOW_ANON=1 \
                     for local anonymous development only."
                        .to_owned(),
                );
            }
        }

        let reject_dev_kids = cfg!(not(debug_assertions));

        // Default loopback; VOXEL_BIND_ADDR may override (Compose sets 0.0.0.0 for
        // Caddy). Anonymous mode should stay on loopback unless Compose overrides.
        let addr = bind_addr_from_env()?;

        Ok(Self {
            port,
            addr,
            data_dir,
            join_secret,
            transport_secret,
            allow_anon,
            ticket_public_keys,
            allowed_origins,
            reject_dev_kids,
        })
    }

    pub fn world_name() -> &'static str {
        WORLD_NAME
    }

    pub fn save_dir(&self) -> PathBuf {
        self.data_dir.join(WORLD_NAME)
    }

    /// One-line security mode summary for startup logs (S14).
    pub fn security_summary(&self) -> String {
        let auth = if self.allow_anon { "anon" } else { "ticket" };
        let kids: Vec<&str> = self
            .ticket_public_keys
            .iter()
            .map(|k| k.kid.as_str())
            .collect();
        let keys = if kids.is_empty() {
            "[]".to_owned()
        } else {
            format!("[{}]", kids.join(","))
        };
        let anon = if self.allow_anon { "on" } else { "off" };
        let transport = if self.transport_secret.is_some() {
            "set"
        } else {
            "unset"
        };
        format!(
            "auth={auth} keys={keys} anon={anon} origins={} transport_secret={transport}",
            self.allowed_origins.len()
        )
    }
}

/// Bind address from `VOXEL_BIND_ADDR`, or loopback when unset or blank.
fn bind_addr_from_env() -> Result<String, String> {
    match env::var("VOXEL_BIND_ADDR") {
        Ok(raw) if !raw.trim().is_empty() => {
            let addr = raw.trim().to_owned();
            if addr.parse::<std::net::IpAddr>().is_err() {
                return Err(format!(
                    "VOXEL_BIND_ADDR must be an IP address (for example 0.0.0.0), got {addr}"
                ));
            }
            Ok(addr)
        }
        _ => Ok("127.0.0.1".to_owned()),
    }
}

#[cfg(not(debug_assertions))]
fn origin_is_localhost(origin: &str) -> bool {
    let lower = origin.to_ascii_lowercase();
    lower.contains("://localhost") || lower.contains("://127.0.0.1") || lower.contains("://[::1]")
}

/// Parse `VOXEL_TICKET_PUBLIC_KEYS` (preferred) and optional legacy
/// `VOXEL_TICKET_PUBLIC_KEY`. Entries are `kid:PEM` with `\n` escapes, comma-separated.
pub fn parse_ticket_public_keys_from_env() -> Result<Vec<TicketPublicKey>, String> {
    let mut keys = Vec::new();

    if let Ok(raw) = env::var("VOXEL_TICKET_PUBLIC_KEYS") {
        if !raw.trim().is_empty() {
            keys.extend(parse_ticket_public_keys(&raw)?);
        }
    }

    if let Ok(raw) = env::var("VOXEL_TICKET_PUBLIC_KEY") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            let pem = normalize_pem(trimmed);
            if !keys.iter().any(|k| k.pem == pem) {
                keys.push(TicketPublicKey {
                    kid: "default".to_owned(),
                    pem,
                });
            }
        }
    }

    Ok(keys)
}

/// Parse comma-separated `kid:-----BEGIN PUBLIC KEY-----\\n…\\n-----END PUBLIC KEY-----`.
pub fn parse_ticket_public_keys(raw: &str) -> Result<Vec<TicketPublicKey>, String> {
    let mut keys = Vec::new();
    for part in split_key_entries(raw) {
        let entry = part.trim();
        if entry.is_empty() {
            continue;
        }
        let (kid, pem_raw) = entry.split_once(':').ok_or_else(|| {
            format!(
                "VOXEL_TICKET_PUBLIC_KEYS entry must be kid:PEM, got: {}",
                truncate_for_err(entry)
            )
        })?;
        let kid = kid.trim();
        if kid.is_empty() {
            return Err("VOXEL_TICKET_PUBLIC_KEYS entry has empty kid".to_owned());
        }
        let pem = normalize_pem(pem_raw);
        if !pem.contains("BEGIN PUBLIC KEY") {
            return Err(format!(
                "VOXEL_TICKET_PUBLIC_KEYS kid={kid} does not look like a PUBLIC KEY PEM"
            ));
        }
        keys.push(TicketPublicKey {
            kid: kid.to_owned(),
            pem,
        });
    }
    Ok(keys)
}

fn split_key_entries(raw: &str) -> Vec<&str> {
    // Entries are one-line PEMs (`\n` escaped), so a literal comma separates keys.
    raw.split(',').collect()
}

fn normalize_pem(raw: &str) -> String {
    let mut pem = raw.trim().to_owned();
    if (pem.starts_with('"') && pem.ends_with('"'))
        || (pem.starts_with('\'') && pem.ends_with('\''))
    {
        pem = pem[1..pem.len() - 1].to_owned();
    }
    pem.replace("\\n", "\n").trim().to_owned()
}

fn parse_allowed_origins_from_env() -> Vec<String> {
    match env::var("VOXEL_ALLOWED_ORIGINS") {
        Ok(raw) if !raw.trim().is_empty() => raw
            .split(|c: char| c == ',' || c.is_whitespace())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .collect(),
        _ => Vec::new(),
    }
}

fn truncate_for_err(s: &str) -> String {
    const MAX: usize = 64;
    if s.len() <= MAX {
        s.to_owned()
    } else {
        format!("{}…", &s[..MAX])
    }
}

/// Loud banner so anonymous mode cannot be mistaken for production.
pub fn log_anon_warning(bind_addr: &str) {
    const BANNER: &str = "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!";
    let off_loopback = bind_addr != "127.0.0.1" && bind_addr != "::1";
    eprintln!("{BANNER}");
    eprintln!("ANONYMOUS DEV MODE — NOT FOR PRODUCTION");
    eprintln!("VOXEL_DEV_ALLOW_ANON=1: using permissive_session_auth.");
    eprintln!("Bind address: {bind_addr}.");
    if off_loopback {
        eprintln!("Bind is not loopback. Do not publish this port on the host.");
    }
    eprintln!("{BANNER}");
    log::warn!("{BANNER}");
    log::warn!("ANONYMOUS DEV MODE — NOT FOR PRODUCTION");
    log::warn!("VOXEL_DEV_ALLOW_ANON=1: using permissive_session_auth.");
    log::warn!("Bind address: {bind_addr}.");
    if off_loopback {
        log::warn!("Bind is not loopback. Do not publish this port on the host.");
    }
    log::warn!("{BANNER}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Mutex, OnceLock};

    fn env_lock() -> &'static Mutex<()> {
        static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
        LOCK.get_or_init(|| Mutex::new(()))
    }

    fn clear_voxel_env() {
        for key in [
            "VOXEL_DEV_ALLOW_ANON",
            "VOXEL_PORT",
            "VOXEL_DATA_DIR",
            "VOXEL_JOIN_SECRET",
            "VOXEL_TRANSPORT_SECRET",
            "VOXEL_BIND_ADDR",
            "VOXEL_TICKET_PUBLIC_KEYS",
            "VOXEL_TICKET_PUBLIC_KEY",
            "VOXEL_ALLOWED_ORIGINS",
        ] {
            env::remove_var(key);
        }
    }

    const SAMPLE_PUB: &str = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEALKhHUrEC3l0YKg2u8rEDh9t387+wfflWqGB/WRug2xs=\n-----END PUBLIC KEY-----";

    fn sample_keys_env() -> String {
        format!("k-test:{}", SAMPLE_PUB.replace('\n', "\\n"))
    }

    #[test]
    fn parses_kid_pem_entries() {
        let keys = parse_ticket_public_keys(&sample_keys_env()).expect("parse");
        assert_eq!(keys.len(), 1);
        assert_eq!(keys[0].kid, "k-test");
        assert!(keys[0].pem.contains("BEGIN PUBLIC KEY"));
        assert!(!keys[0].pem.contains("\\n"));
    }

    #[cfg(debug_assertions)]
    #[test]
    fn debug_refuses_start_without_anon_or_keys() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        let err = Config::from_env().expect_err("must refuse");
        assert!(
            err.contains("VOXEL_TICKET_PUBLIC_KEYS") || err.contains("VOXEL_DEV_ALLOW_ANON"),
            "{err}"
        );
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn loads_defaults_when_anon_enabled() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "1");
        let cfg = Config::from_env().expect("anon should start");
        assert_eq!(cfg.port, 4000);
        assert_eq!(cfg.addr, "127.0.0.1");
        assert_eq!(cfg.data_dir, PathBuf::from("./data/worlds"));
        assert_eq!(cfg.join_secret, "dev");
        assert_eq!(cfg.transport_secret, None);
        assert!(cfg.allow_anon);
        assert!(cfg.ticket_public_keys.is_empty());
        assert!(!cfg.reject_dev_kids);
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn loads_ticket_mode_with_keys() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_TICKET_PUBLIC_KEYS", sample_keys_env());
        let cfg = Config::from_env().expect("ticket mode");
        assert!(!cfg.allow_anon);
        assert_eq!(cfg.ticket_public_keys.len(), 1);
        assert_eq!(cfg.ticket_public_keys[0].kid, "k-test");
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn reads_override_env_vars() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "1");
        env::set_var("VOXEL_PORT", "4123");
        env::set_var("VOXEL_DATA_DIR", "D:/voxel-data");
        env::set_var("VOXEL_JOIN_SECRET", "join-secret");
        env::set_var("VOXEL_TRANSPORT_SECRET", "transport-secret-32bytes!!!!!!");
        env::set_var(
            "VOXEL_ALLOWED_ORIGINS",
            "http://localhost,https://localhost",
        );
        let cfg = Config::from_env().expect("overrides");
        assert_eq!(cfg.port, 4123);
        assert_eq!(cfg.data_dir, PathBuf::from("D:/voxel-data"));
        assert_eq!(cfg.join_secret, "join-secret");
        assert_eq!(
            cfg.transport_secret.as_deref(),
            Some("transport-secret-32bytes!!!!!!")
        );
        assert_eq!(cfg.allowed_origins.len(), 2);
        assert_eq!(cfg.addr, "127.0.0.1");
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn bind_addr_override_accepts_unspecified_ipv4() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "1");
        env::set_var("VOXEL_BIND_ADDR", " 0.0.0.0 ");
        let cfg = Config::from_env().expect("bind override");
        assert_eq!(cfg.addr, "0.0.0.0");
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn blank_bind_addr_stays_on_loopback() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "1");
        env::set_var("VOXEL_BIND_ADDR", "  ");
        let cfg = Config::from_env().expect("blank bind");
        assert_eq!(cfg.addr, "127.0.0.1");
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn rejects_non_ip_bind_addr() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "1");
        env::set_var("VOXEL_BIND_ADDR", "voxel-server");
        let err = Config::from_env().expect_err("hostname is not an IP");
        assert!(err.contains("VOXEL_BIND_ADDR"), "{err}");
        clear_voxel_env();
    }

    #[cfg(debug_assertions)]
    #[test]
    fn rejects_non_one_anon_flag() {
        let _guard = env_lock().lock().unwrap();
        clear_voxel_env();
        env::set_var("VOXEL_DEV_ALLOW_ANON", "true");
        let err = Config::from_env().expect_err("true is not 1");
        assert!(
            err.contains("VOXEL_TICKET_PUBLIC_KEYS") || err.contains("VOXEL_DEV_ALLOW_ANON"),
            "{err}"
        );
        clear_voxel_env();
    }

    #[test]
    fn security_summary_formats() {
        let cfg = Config {
            port: 4000,
            addr: "127.0.0.1".into(),
            data_dir: PathBuf::from("./data"),
            join_secret: "dev".into(),
            transport_secret: Some("x".repeat(32)),
            allow_anon: false,
            ticket_public_keys: vec![TicketPublicKey {
                kid: "k-test".into(),
                pem: SAMPLE_PUB.into(),
            }],
            allowed_origins: vec!["https://hub.example".into()],
            reject_dev_kids: true,
        };
        let summary = cfg.security_summary();
        assert!(summary.contains("auth=ticket"), "{summary}");
        assert!(summary.contains("keys=[k-test]"), "{summary}");
        assert!(summary.contains("anon=off"), "{summary}");
        assert!(summary.contains("origins=1"), "{summary}");
        assert!(summary.contains("transport_secret=set"), "{summary}");
    }
}
