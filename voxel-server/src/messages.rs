//! Denial copy from `shared/voxel/messages.json` (Phase 4 §2).

use serde::Deserialize;
use std::collections::HashMap;

const EMBEDDED_MESSAGES_JSON: &str = include_str!("../../shared/voxel/messages.json");

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct MessagesFile {
    pub schema: u32,
    pub denied: HashMap<String, String>,
}

impl MessagesFile {
    pub fn embedded() -> Self {
        serde_json::from_str(EMBEDDED_MESSAGES_JSON).expect("embedded messages.json must parse")
    }

    pub fn message(&self, code: &str) -> &str {
        self.denied
            .get(code)
            .map(String::as_str)
            .unwrap_or("Protected")
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DenyCode {
    Protected,
    NotOwner,
    OutsideZone,
    HeightLimit,
    BlockNotAllowed,
    RateLimited,
    OwnershipError,
    Maintenance,
}

impl DenyCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Protected => "protected",
            Self::NotOwner => "not_owner",
            Self::OutsideZone => "outside_zone",
            Self::HeightLimit => "height_limit",
            Self::BlockNotAllowed => "block_not_allowed",
            Self::RateLimited => "rate_limited",
            Self::OwnershipError => "ownership_error",
            Self::Maintenance => "maintenance",
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_messages_match_phase4() {
        let file = MessagesFile::embedded();
        assert_eq!(file.schema, 1);
        assert_eq!(file.message("protected"), "Protected");
        assert_eq!(file.message("not_owner"), "Not your block");
        assert_eq!(file.message("outside_zone"), "Outside build zone");
        assert_eq!(file.message("height_limit"), "Build height limit reached");
        assert_eq!(
            file.message("block_not_allowed"),
            "You can't use this block"
        );
        assert_eq!(file.message("rate_limited"), "Slow down a little");
        assert_eq!(
            file.message("ownership_error"),
            "Could not save your block. Please try again."
        );
        assert_eq!(
            file.message("maintenance"),
            "Building is paused for maintenance."
        );
    }
}
