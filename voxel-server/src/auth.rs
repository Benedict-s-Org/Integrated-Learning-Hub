//! Ticket `session_authenticator` (Phase 2 §2.2 / PLAN D3-2).
//!
//! Verifies short-lived EdDSA (Ed25519) JWTs from `voxelize-ticket`, enforces
//! single-use `jti`, and returns a server-chosen `SessionIdentity` (`u_<sub>`).
//! Client-supplied `client_id` is ignored.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use dashmap::DashMap;
use jsonwebtoken::{decode, decode_header, Algorithm, DecodingKey, TokenData, Validation};
use serde::{Deserialize, Serialize};
use serde_json::json;
use voxelize::{SessionAuth, SessionIdentity};

use crate::config::{Config, TicketPublicKey};

const MAX_TICKET_LEN: usize = 2048;
const LEEWAY_SECS: u64 = 30;
const JTI_CACHE_CAP: usize = 100_000;
const EXPECTED_ISS: &str = "lh-hub";
const EXPECTED_AUD: &str = "lc-voxel";

const ALLOWED_ROLES: &[&str] = &["student", "class_staff", "admin"];

/// In-memory single-use `jti` store. Entries expire at `exp + leeway`.
#[derive(Debug, Default)]
pub struct JtiCache {
    /// jti → unix expiry second (when the entry may be swept)
    inner: DashMap<String, u64>,
}

impl JtiCache {
    pub fn new() -> Self {
        Self {
            inner: DashMap::new(),
        }
    }

    /// Insert after signature + time checks. Fail closed when full.
    pub fn try_insert(&self, jti: String, exp: u64) -> Result<(), AuthReject> {
        self.sweep_expired_now();
        if self.inner.len() >= JTI_CACHE_CAP && !self.inner.contains_key(&jti) {
            return Err(AuthReject::ServerBusy);
        }
        if self.inner.contains_key(&jti) {
            return Err(AuthReject::TicketReused);
        }
        // Retain until exp + leeway so late clocks cannot reuse after sweep.
        self.inner.insert(jti, exp.saturating_add(LEEWAY_SECS));
        Ok(())
    }

    pub fn sweep(&self) {
        self.sweep_expired_now();
    }

    fn sweep_expired_now(&self) {
        let now = now_secs();
        self.inner.retain(|_, exp| *exp > now);
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AuthReject {
    MissingTicket,
    MalformedTicket,
    UnknownKey,
    InvalidTicket,
    ExpiredTicket,
    TicketReused,
    ServerBusy,
}

impl AuthReject {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::MissingTicket => "missing_ticket",
            Self::MalformedTicket => "malformed_ticket",
            Self::UnknownKey => "unknown_key",
            Self::InvalidTicket => "invalid_ticket",
            Self::ExpiredTicket => "expired_ticket",
            Self::TicketReused => "ticket_reused",
            Self::ServerBusy => "server_busy",
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq)]
pub struct TicketClaims {
    pub sub: String,
    pub name: String,
    pub role: String,
    pub world: String,
    pub jti: String,
    pub exp: u64,
    #[serde(default)]
    pub iss: Option<String>,
    #[serde(default)]
    pub aud: Option<serde_json::Value>,
    #[serde(default)]
    pub iat: Option<u64>,
    #[serde(default)]
    pub nbf: Option<u64>,
}

/// Ticket authenticator shared across `/ws/` upgrades.
#[derive(Clone)]
pub struct TicketAuthenticator {
    keys: Arc<HashMap<String, DecodingKey>>,
    /// Keys in insertion order for kid-less tickets.
    key_order: Arc<Vec<String>>,
    jti_cache: Arc<JtiCache>,
    world: String,
    allow_anon: bool,
    reject_dev_kids: bool,
}

impl TicketAuthenticator {
    pub fn from_config(config: &Config) -> Result<Self, String> {
        let mut keys = HashMap::new();
        let mut key_order = Vec::new();
        for TicketPublicKey { kid, pem } in &config.ticket_public_keys {
            let decoding = DecodingKey::from_ed_pem(pem.as_bytes())
                .map_err(|e| format!("invalid public key for kid={kid}: {e}"))?;
            key_order.push(kid.clone());
            keys.insert(kid.clone(), decoding);
        }
        Ok(Self {
            keys: Arc::new(keys),
            key_order: Arc::new(key_order),
            jti_cache: Arc::new(JtiCache::new()),
            world: Config::world_name().to_owned(),
            allow_anon: config.allow_anon,
            reject_dev_kids: config.reject_dev_kids,
        })
    }

    pub fn allow_anon(&self) -> bool {
        self.allow_anon
    }

    pub fn jti_cache(&self) -> Arc<JtiCache> {
        Arc::clone(&self.jti_cache)
    }

    /// Authenticate using a std query map (unit tests).
    #[cfg(test)]
    pub fn authenticate_query(
        &self,
        query: &std::collections::HashMap<String, String>,
    ) -> SessionAuth {
        let ticket = query.get("ticket").map(String::as_str);
        self.authenticate(ticket)
    }

    pub fn authenticate(&self, ticket: Option<&str>) -> SessionAuth {
        match self.verify(ticket) {
            Ok(identity) => SessionAuth::Accept(identity),
            Err((reason, sub)) => {
                log_auth_reject(reason.as_str(), sub.as_deref());
                SessionAuth::Reject(reason.as_str().to_owned())
            }
        }
    }

    fn verify(
        &self,
        ticket: Option<&str>,
    ) -> Result<SessionIdentity, (AuthReject, Option<String>)> {
        let Some(ticket) = ticket.map(str::trim).filter(|t| !t.is_empty()) else {
            return Err((AuthReject::MissingTicket, None));
        };

        if ticket.len() > MAX_TICKET_LEN {
            return Err((AuthReject::MalformedTicket, None));
        }

        let header = decode_header(ticket).map_err(|_| (AuthReject::MalformedTicket, None))?;
        if header.alg != Algorithm::EdDSA {
            return Err((AuthReject::InvalidTicket, None));
        }

        if let Some(kid) = header.kid.as_deref() {
            if self.reject_dev_kids && kid.starts_with("dev-") {
                return Err((AuthReject::UnknownKey, None));
            }
        }

        let token_data = self.decode_token(ticket, header.kid.as_deref())?;
        let claims = token_data.claims;
        let sub_for_log = Some(claims.sub.clone());

        if claims.world != self.world {
            return Err((AuthReject::InvalidTicket, sub_for_log));
        }
        if !ALLOWED_ROLES.contains(&claims.role.as_str()) {
            return Err((AuthReject::InvalidTicket, sub_for_log));
        }
        if claims.name.is_empty() || claims.sub.is_empty() || claims.jti.is_empty() {
            return Err((AuthReject::InvalidTicket, sub_for_log));
        }

        // Register jti only after signature + time + claim checks.
        self.jti_cache
            .try_insert(claims.jti.clone(), claims.exp)
            .map_err(|r| (r, sub_for_log.clone()))?;

        let client_id = format!("u_{}", claims.sub);
        Ok(SessionIdentity {
            id: Some(client_id),
            username: Some(claims.name.clone()),
            claims: json!({
                "role": claims.role,
                "sub": claims.sub,
                "jti": claims.jti,
            }),
        })
    }

    fn decode_token(
        &self,
        ticket: &str,
        kid: Option<&str>,
    ) -> Result<TokenData<TicketClaims>, (AuthReject, Option<String>)> {
        let mut validation = Validation::new(Algorithm::EdDSA);
        validation.leeway = LEEWAY_SECS;
        validation.validate_nbf = true;
        validation.set_issuer(&[EXPECTED_ISS]);
        validation.set_audience(&[EXPECTED_AUD]);
        validation.set_required_spec_claims(&["exp", "sub", "iss", "aud"]);

        let try_key = |key: &DecodingKey| -> Result<TokenData<TicketClaims>, AuthReject> {
            match decode::<TicketClaims>(ticket, key, &validation) {
                Ok(data) => Ok(data),
                Err(err) => {
                    use jsonwebtoken::errors::ErrorKind;
                    match err.kind() {
                        ErrorKind::ExpiredSignature => Err(AuthReject::ExpiredTicket),
                        ErrorKind::InvalidToken
                        | ErrorKind::Base64(_)
                        | ErrorKind::Utf8(_)
                        | ErrorKind::Json(_) => Err(AuthReject::MalformedTicket),
                        _ => Err(AuthReject::InvalidTicket),
                    }
                }
            }
        };

        if let Some(kid) = kid {
            let Some(key) = self.keys.get(kid) else {
                return Err((AuthReject::UnknownKey, None));
            };
            return try_key(key).map_err(|r| (r, None));
        }

        // No kid: try each configured key (rotation / single-key setups).
        let mut last = AuthReject::UnknownKey;
        for kid in self.key_order.iter() {
            if let Some(key) = self.keys.get(kid) {
                match try_key(key) {
                    Ok(data) => return Ok(data),
                    Err(AuthReject::ExpiredTicket) => {
                        return Err((AuthReject::ExpiredTicket, None))
                    }
                    Err(err) => last = err,
                }
            }
        }
        Err((last, None))
    }
}

/// Create an authenticator from process config.
pub fn make_ticket_authenticator(config: &Config) -> Result<TicketAuthenticator, String> {
    TicketAuthenticator::from_config(config)
}

fn log_auth_reject(reason: &str, sub: Option<&str>) {
    // Never log the raw ticket. ip_hash omitted: authenticator has no peer IP.
    let payload = json!({
        "event": "auth_reject",
        "reason": reason,
        "sub": sub,
    });
    eprintln!("{payload}");
    log::warn!("{payload}");
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Periodic jti sweep interval.
pub const JTI_SWEEP_INTERVAL: Duration = Duration::from_secs(30);

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{encode, EncodingKey, Header};
    use std::time::{SystemTime, UNIX_EPOCH};

    const KID: &str = "k-test";
    const PRIVATE_PEM: &str = "-----BEGIN PRIVATE KEY-----\n\
MC4CAQAwBQYDK2VwBCIEIAEqHzg6NWnU2yQMUN70Me4HMyk0ZeWOCoJbq+ZSPqip\n\
-----END PRIVATE KEY-----";
    const PUBLIC_PEM: &str = "-----BEGIN PUBLIC KEY-----\n\
MCowBQYDK2VwAyEALKhHUrEC3l0YKg2u8rEDh9t387+wfflWqGB/WRug2xs=\n\
-----END PUBLIC KEY-----";

    // Second key pair for wrong-signature tests.
    const OTHER_PRIVATE_PEM: &str = "-----BEGIN PRIVATE KEY-----\n\
MC4CAQAwBQYDK2VwBCIEIGrQsU26ozpddNHTQ0iZMaY/AccAgXBznlSO/4QdNLLx\n\
-----END PRIVATE KEY-----";

    fn auth() -> TicketAuthenticator {
        let config = Config {
            port: 4000,
            addr: "127.0.0.1".into(),
            data_dir: "./data".into(),
            join_secret: "dev".into(),
            transport_secret: None,
            allow_anon: false,
            ticket_public_keys: vec![TicketPublicKey {
                kid: KID.into(),
                pem: PUBLIC_PEM.into(),
            }],
            allowed_origins: vec![],
            reject_dev_kids: false,
        };
        TicketAuthenticator::from_config(&config).expect("auth")
    }

    fn now() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs()
    }

    #[derive(Serialize)]
    struct EncodeClaims {
        sub: String,
        name: String,
        role: String,
        world: String,
        jti: String,
        iss: String,
        aud: String,
        iat: u64,
        nbf: u64,
        exp: u64,
    }

    fn mint(
        private_pem: &str,
        kid: &str,
        mut claims: EncodeClaims,
        aud: Option<&str>,
        exp_offset: i64,
    ) -> String {
        let iat = now();
        claims.iat = iat;
        claims.nbf = iat;
        claims.exp = (iat as i64 + exp_offset) as u64;
        if let Some(a) = aud {
            claims.aud = a.to_owned();
        }
        let mut header = Header::new(Algorithm::EdDSA);
        header.kid = Some(kid.to_owned());
        let key = EncodingKey::from_ed_pem(private_pem.as_bytes()).expect("enc key");
        encode(&header, &claims, &key).expect("encode")
    }

    fn base_claims(jti: &str) -> EncodeClaims {
        EncodeClaims {
            sub: "3b0f0000-0000-4000-8000-000000000001".into(),
            name: "chan_tai_man".into(),
            role: "student".into(),
            world: "lc-mvp".into(),
            jti: jti.into(),
            iss: EXPECTED_ISS.into(),
            aud: EXPECTED_AUD.into(),
            iat: 0,
            nbf: 0,
            exp: 0,
        }
    }

    #[test]
    fn valid_ticket_accepts() {
        let a = auth();
        let token = mint(PRIVATE_PEM, KID, base_claims("jti-valid-1"), None, 60);
        match a.authenticate(Some(&token)) {
            SessionAuth::Accept(identity) => {
                assert_eq!(
                    identity.id.as_deref(),
                    Some("u_3b0f0000-0000-4000-8000-000000000001")
                );
                assert_eq!(identity.username.as_deref(), Some("chan_tai_man"));
                assert_eq!(identity.claims["role"], "student");
                assert_eq!(
                    identity.claims["sub"],
                    "3b0f0000-0000-4000-8000-000000000001"
                );
                assert_eq!(identity.claims["jti"], "jti-valid-1");
            }
            SessionAuth::Reject(r) => panic!("expected accept, got {r}"),
        }
    }

    #[test]
    fn expired_ticket_rejected() {
        let a = auth();
        let token = mint(PRIVATE_PEM, KID, base_claims("jti-expired"), None, -120);
        match a.authenticate(Some(&token)) {
            SessionAuth::Reject(r) => assert_eq!(r, "expired_ticket"),
            SessionAuth::Accept(_) => panic!("expired must reject"),
        }
    }

    #[test]
    fn wrong_aud_rejected() {
        let a = auth();
        let token = mint(
            PRIVATE_PEM,
            KID,
            base_claims("jti-aud"),
            Some("other-aud"),
            60,
        );
        match a.authenticate(Some(&token)) {
            SessionAuth::Reject(r) => assert_eq!(r, "invalid_ticket"),
            SessionAuth::Accept(_) => panic!("wrong aud must reject"),
        }
    }

    #[test]
    fn wrong_signature_rejected() {
        let a = auth();
        let token = mint(OTHER_PRIVATE_PEM, KID, base_claims("jti-sig"), None, 60);
        match a.authenticate(Some(&token)) {
            SessionAuth::Reject(r) => assert_eq!(r, "invalid_ticket"),
            SessionAuth::Accept(_) => panic!("wrong sig must reject"),
        }
    }

    #[test]
    fn reused_jti_rejected() {
        let a = auth();
        let token = mint(PRIVATE_PEM, KID, base_claims("jti-reuse"), None, 60);
        assert!(matches!(
            a.authenticate(Some(&token)),
            SessionAuth::Accept(_)
        ));
        match a.authenticate(Some(&token)) {
            SessionAuth::Reject(r) => assert_eq!(r, "ticket_reused"),
            SessionAuth::Accept(_) => panic!("reuse must reject"),
        }
    }

    #[test]
    fn missing_ticket_rejected() {
        let a = auth();
        match a.authenticate(None) {
            SessionAuth::Reject(r) => assert_eq!(r, "missing_ticket"),
            SessionAuth::Accept(_) => panic!("missing must reject"),
        }
        match a.authenticate(Some("   ")) {
            SessionAuth::Reject(r) => assert_eq!(r, "missing_ticket"),
            SessionAuth::Accept(_) => panic!("blank must reject"),
        }
    }

    #[test]
    fn forged_client_id_ignored_on_accept() {
        let a = auth();
        let token = mint(PRIVATE_PEM, KID, base_claims("jti-forge-only"), None, 60);
        let mut q = std::collections::HashMap::new();
        q.insert("ticket".into(), token);
        q.insert("client_id".into(), "u_someone_else".into());
        match a.authenticate_query(&q) {
            SessionAuth::Accept(identity) => {
                assert_eq!(
                    identity.id.as_deref(),
                    Some("u_3b0f0000-0000-4000-8000-000000000001")
                );
                assert_ne!(identity.id.as_deref(), Some("u_someone_else"));
            }
            SessionAuth::Reject(r) => panic!("expected accept, got {r}"),
        }
    }

    #[test]
    fn unknown_kid_rejected() {
        let a = auth();
        let mut claims = base_claims("jti-kid");
        let iat = now();
        claims.iat = iat;
        claims.nbf = iat;
        claims.exp = iat + 60;
        let mut header = Header::new(Algorithm::EdDSA);
        header.kid = Some("no-such-key".into());
        let key = EncodingKey::from_ed_pem(PRIVATE_PEM.as_bytes()).unwrap();
        let token = encode(&header, &claims, &key).unwrap();
        match a.authenticate(Some(&token)) {
            SessionAuth::Reject(r) => assert_eq!(r, "unknown_key"),
            SessionAuth::Accept(_) => panic!("unknown kid must reject"),
        }
    }

    #[test]
    fn jti_cache_fail_closed_when_full() {
        let cache = JtiCache::new();
        for i in 0..JTI_CACHE_CAP {
            cache
                .try_insert(format!("j{i}"), now() + 3600)
                .expect("insert");
        }
        assert_eq!(
            cache.try_insert("overflow".into(), now() + 3600),
            Err(AuthReject::ServerBusy)
        );
    }
}
