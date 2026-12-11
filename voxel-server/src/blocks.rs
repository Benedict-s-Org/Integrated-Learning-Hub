//! Block registry loaded from `shared/voxel/blocks.json` (Phase 4 §1 / D4).

use serde::Deserialize;
use voxelize::{Block, Registry};

const EMBEDDED_BLOCKS_JSON: &str = include_str!("../../shared/voxel/blocks.json");

#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BlockDef {
    pub id: u32,
    pub name: String,
    pub label: String,
    pub color: String,
    pub student_place: bool,
    pub student_break: String,
    pub admin_only: bool,
    #[serde(default)]
    pub staff_allowed: Option<bool>,
    #[serde(default)]
    pub transparent: bool,
    #[serde(default)]
    pub hotbar: Option<u32>,
    #[serde(default)]
    pub worldgen: bool,
}

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct BlocksFile {
    pub schema: u32,
    pub blocks: Vec<BlockDef>,
}

impl BlocksFile {
    pub fn from_str(raw: &str) -> Result<Self, String> {
        serde_json::from_str(raw).map_err(|e| format!("blocks.json parse error: {e}"))
    }

    pub fn embedded() -> Self {
        Self::from_str(EMBEDDED_BLOCKS_JSON).expect("embedded blocks.json must parse")
    }

    pub fn validate(&self) -> Result<(), String> {
        let mut ids = std::collections::HashSet::new();
        let mut names = std::collections::HashSet::new();

        for block in &self.blocks {
            if block.id == 0 {
                return Err("id 0 is reserved for air".to_owned());
            }
            if !ids.insert(block.id) {
                return Err(format!("duplicate block id {}", block.id));
            }
            if !names.insert(block.name.clone()) {
                return Err(format!("duplicate block name \"{}\"", block.name));
            }
            if (1..=12).contains(&block.id) && !block.student_place {
                return Err(format!(
                    "block id {} (\"{}\") must have studentPlace: true",
                    block.id, block.name
                ));
            }
        }

        for required in 1u32..=12 {
            if !ids.contains(&required) {
                return Err(format!(
                    "missing required student-placeable block id {required}"
                ));
            }
        }

        Ok(())
    }

    /// Lookup helpers for raw_update_guard (C4.2) and tests.
    #[allow(dead_code)]
    pub fn by_name(&self, name: &str) -> Option<&BlockDef> {
        self.blocks
            .iter()
            .find(|b| b.name.eq_ignore_ascii_case(name))
    }

    #[allow(dead_code)]
    pub fn by_id(&self, id: u32) -> Option<&BlockDef> {
        self.blocks.iter().find(|b| b.id == id)
    }
}

/// Register every block from the shared JSON into a Voxelize [`Registry`].
pub fn setup_registry() -> Registry {
    let file = BlocksFile::embedded();
    file.validate()
        .unwrap_or_else(|err| panic!("blocks.json invalid: {err}"));

    let mut registry = Registry::new();
    let mut built = Vec::with_capacity(file.blocks.len());

    for def in &file.blocks {
        let mut builder = Block::new(&def.name).id(def.id);

        if def.transparent {
            builder = builder.is_transparent(true);
        }

        match def.name.as_str() {
            "water" => {
                builder = builder
                    .is_transparent(true)
                    .is_see_through(true)
                    .is_fluid(true)
                    .is_passable(true)
                    .light_reduce(true);
            }
            "leaves" | "glass" => {
                builder = builder
                    .is_transparent(true)
                    .is_see_through(true)
                    .light_reduce(true);
            }
            "barrier" => {
                // Visible in admin debug; solid collision so players cannot leave.
                builder = builder.is_transparent(true).is_see_through(true);
            }
            _ => {}
        }

        built.push(builder.build());
    }

    registry.register_blocks(&built);
    registry
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_blocks_pass_validation() {
        let file = BlocksFile::embedded();
        file.validate().expect("embedded blocks valid");
        assert_eq!(file.schema, 1);
        assert!(file.by_id(1).unwrap().student_place);
        assert_eq!(file.by_name("barrier").unwrap().id, 100);
        assert!(file.by_name("barrier").unwrap().admin_only);
        assert_eq!(file.by_name("zone_floor_a").unwrap().color, "#f4a261");
        assert_eq!(file.by_name("zone_floor_b").unwrap().color, "#2a9d8f");
        assert_eq!(file.by_name("zone_floor_c").unwrap().color, "#e9c46a");
        assert_eq!(file.by_name("zone_floor_d").unwrap().color, "#8ab4f8");
    }

    #[test]
    fn rejects_duplicate_ids() {
        let raw = r##"{
          "schema": 1,
          "blocks": [
            {"id":1,"name":"dirt","label":"Dirt","color":"#7a5230","studentPlace":true,"studentBreak":"own","adminOnly":false},
            {"id":1,"name":"other","label":"Other","color":"#000000","studentPlace":true,"studentBreak":"own","adminOnly":false}
          ]
        }"##;
        let file = BlocksFile::from_str(raw).unwrap();
        let err = file.validate().unwrap_err();
        assert!(err.contains("duplicate"), "{err}");
    }

    #[test]
    fn setup_registry_registers_phase4_ids() {
        let registry = setup_registry();
        assert_eq!(registry.get_block_by_name("dirt").id, 1);
        assert_eq!(registry.get_block_by_name("grass").id, 2);
        assert_eq!(registry.get_block_by_name("barrier").id, 100);
        assert_eq!(registry.get_block_by_name("zone_floor_a").id, 54);
        assert!(registry.get_block_by_name("water").is_fluid);
    }
}
