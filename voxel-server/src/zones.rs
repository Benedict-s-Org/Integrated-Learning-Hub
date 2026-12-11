//! Zone AABB store + `/zones reload` (Phase 4 §2 / PLAN 4.1).

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::json;
use voxelize::World;

/// Inclusive world block bounds for `lc-mvp` (`min_chunk[-8,-8]`..`max_chunk[7,7]`, chunk 16).
pub const WORLD_MIN_XZ: i32 = -128;
pub const WORLD_MAX_XZ: i32 = 127;
pub const WORLD_MIN_Y: i32 = 0;
pub const WORLD_MAX_Y: i32 = 255;

const EMBEDDED_ZONES_JSON: &str = include_str!("../config/zones.json");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ZoneKind {
    Build,
    Spawn,
    Protected,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Zone {
    pub id: String,
    pub kind: ZoneKind,
    pub label: String,
    pub min: [i32; 3],
    pub max: [i32; 3],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub floor: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_height: Option<i32>,
}

impl Zone {
    #[allow(dead_code)] // used by zone_at / C4.2 guards
    pub fn contains(&self, x: i32, y: i32, z: i32) -> bool {
        x >= self.min[0]
            && x <= self.max[0]
            && y >= self.min[1]
            && y <= self.max[1]
            && z >= self.min[2]
            && z <= self.max[2]
    }

    pub fn overlaps_xz_y(&self, other: &Zone) -> bool {
        aabb_overlap(self.min, self.max, other.min, other.max)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ZonesFile {
    pub schema: u32,
    pub world: String,
    #[serde(default)]
    pub updated_at: Option<String>,
    pub default_kind: ZoneKind,
    pub zones: Vec<Zone>,
}

impl ZonesFile {
    pub fn from_str(raw: &str) -> Result<Self, String> {
        serde_json::from_str(raw).map_err(|e| format!("zones.json parse error: {e}"))
    }

    pub fn embedded() -> Self {
        Self::from_str(EMBEDDED_ZONES_JSON).expect("embedded zones.json must parse")
    }

    pub fn load_path(path: &Path) -> Result<Self, String> {
        let raw =
            fs::read_to_string(path).map_err(|e| format!("cannot read {}: {e}", path.display()))?;
        Self::from_str(&raw)
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.world != "lc-mvp" {
            return Err(format!(
                "unexpected world \"{}\" (expected lc-mvp)",
                self.world
            ));
        }

        let mut ids = std::collections::HashSet::new();
        for zone in &self.zones {
            if !ids.insert(zone.id.clone()) {
                return Err(format!("duplicate zone id \"{}\"", zone.id));
            }
            if zone.min[0] > zone.max[0] || zone.min[1] > zone.max[1] || zone.min[2] > zone.max[2] {
                return Err(format!("zone \"{}\" has min > max on an axis", zone.id));
            }
            if !within_world_bounds(zone.min, zone.max) {
                return Err(format!(
                    "zone \"{}\" extends outside world bounds [{WORLD_MIN_XZ},{WORLD_MIN_Y},{WORLD_MIN_XZ}]..[{WORLD_MAX_XZ},{WORLD_MAX_Y},{WORLD_MAX_XZ}]",
                    zone.id
                ));
            }
        }

        let builds: Vec<&Zone> = self
            .zones
            .iter()
            .filter(|z| z.kind == ZoneKind::Build)
            .collect();
        let spawns: Vec<&Zone> = self
            .zones
            .iter()
            .filter(|z| z.kind == ZoneKind::Spawn)
            .collect();

        for i in 0..builds.len() {
            for j in (i + 1)..builds.len() {
                if builds[i].overlaps_xz_y(builds[j]) {
                    return Err(format!(
                        "build zones \"{}\" and \"{}\" overlap",
                        builds[i].id, builds[j].id
                    ));
                }
            }
            for spawn in &spawns {
                if builds[i].overlaps_xz_y(spawn) {
                    return Err(format!(
                        "build zone \"{}\" overlaps spawn \"{}\"",
                        builds[i].id, spawn.id
                    ));
                }
            }
        }

        Ok(())
    }

    #[allow(dead_code)] // used by C4.2 guards and tests
    pub fn zone_at(&self, x: i32, y: i32, z: i32) -> Option<&Zone> {
        self.zones.iter().find(|zone| zone.contains(x, y, z))
    }
}

/// Live zones resource kept on the world ECS. Invalid reloads keep the previous
/// snapshot and emit `zones_reload_failed`.
#[derive(Debug, Clone)]
pub struct ZonesStore {
    pub file: ZonesFile,
    pub path: PathBuf,
}

impl ZonesStore {
    pub fn load_or_embedded(path: PathBuf) -> Self {
        let file = match ZonesFile::load_path(&path).and_then(|f| {
            f.validate()?;
            Ok(f)
        }) {
            Ok(f) => f,
            Err(err) => {
                log::warn!(
                    "zones: failed to load {}: {err}; using embedded defaults",
                    path.display()
                );
                let embedded = ZonesFile::embedded();
                embedded
                    .validate()
                    .expect("embedded zones.json must validate");
                embedded
            }
        };
        Self { file, path }
    }

    /// Attempt reload from disk. On failure, keep previous and return Err.
    pub fn try_reload(&mut self) -> Result<usize, String> {
        let next = ZonesFile::load_path(&self.path)?;
        next.validate()?;
        let count = next.zones.len();
        self.file = next;
        Ok(count)
    }

    #[allow(dead_code)] // used by C4.2 guards and tests
    pub fn zone_at(&self, x: i32, y: i32, z: i32) -> Option<&Zone> {
        self.file.zone_at(x, y, z)
    }
}

fn within_world_bounds(min: [i32; 3], max: [i32; 3]) -> bool {
    min[0] >= WORLD_MIN_XZ
        && max[0] <= WORLD_MAX_XZ
        && min[2] >= WORLD_MIN_XZ
        && max[2] <= WORLD_MAX_XZ
        && min[1] >= WORLD_MIN_Y
        && max[1] <= WORLD_MAX_Y
}

fn aabb_overlap(a_min: [i32; 3], a_max: [i32; 3], b_min: [i32; 3], b_max: [i32; 3]) -> bool {
    a_min[0] <= b_max[0]
        && a_max[0] >= b_min[0]
        && a_min[1] <= b_max[1]
        && a_max[1] >= b_min[1]
        && a_min[2] <= b_max[2]
        && a_max[2] >= b_min[2]
}

pub fn default_zones_path() -> PathBuf {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("config/zones.json");
    if manifest.exists() {
        return manifest;
    }
    PathBuf::from("config/zones.json")
}

/// Wire `/kick`, `/tp`, `/zones reload`, `/save`, and `/chatfilter reload`.
pub fn install_command_handle(world: &mut World) {
    crate::commands::install(world);
}

/// Insert [`ZonesStore`] and command handler onto a world.
pub fn setup_zones(world: &mut World, path: PathBuf) {
    let store = ZonesStore::load_or_embedded(path);
    world.set_extra_init_data(
        "lc:zones",
        serde_json::to_value(&store.file).unwrap_or(json!({})),
    );
    world.ecs_mut().insert(store);
    install_command_handle(world);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_zones_validate() {
        let file = ZonesFile::embedded();
        file.validate().expect("embedded zones valid");
        assert_eq!(file.zone_at(0, 10, 0).unwrap().kind, ZoneKind::Spawn);
        assert_eq!(file.zone_at(50, 10, 0).unwrap().id, "build-a");
        assert_eq!(file.zone_at(-50, 10, 0).unwrap().id, "build-b");
        assert!(file.zone_at(200, 10, 200).is_none());
    }

    #[test]
    fn rejects_overlapping_build_zones() {
        let mut file = ZonesFile::embedded();
        file.zones.push(Zone {
            id: "build-x".into(),
            kind: ZoneKind::Build,
            label: "Overlap".into(),
            min: [40, 1, -24],
            max: [50, 10, 0],
            floor: None,
            max_height: Some(48),
        });
        let err = file.validate().unwrap_err();
        assert!(err.contains("overlap"), "{err}");
    }

    #[test]
    fn rejects_build_overlap_with_spawn() {
        let mut file = ZonesFile::embedded();
        // Replace build-a with one that overlaps spawn.
        if let Some(z) = file.zones.iter_mut().find(|z| z.id == "build-a") {
            z.min = [-10, 1, -10];
            z.max = [10, 20, 10];
        }
        let err = file.validate().unwrap_err();
        assert!(err.contains("spawn") || err.contains("overlap"), "{err}");
    }

    #[test]
    fn rejects_out_of_world_bounds() {
        let mut file = ZonesFile::embedded();
        if let Some(z) = file.zones.iter_mut().find(|z| z.id == "lake") {
            z.max = [200, 20, 200];
        }
        let err = file.validate().unwrap_err();
        assert!(err.contains("outside world bounds"), "{err}");
    }

    #[test]
    fn inclusive_aabb_edges() {
        let file = ZonesFile::embedded();
        let spawn = file.zones.iter().find(|z| z.id == "spawn").unwrap();
        assert!(spawn.contains(-24, 0, -24));
        assert!(spawn.contains(23, 63, 23));
        assert!(!spawn.contains(24, 0, 0));
    }

    #[test]
    fn try_reload_keeps_previous_on_invalid() {
        let dir = tempfile_dir();
        let path = dir.join("zones.json");
        fs::write(&path, EMBEDDED_ZONES_JSON).unwrap();
        let mut store = ZonesStore::load_or_embedded(path.clone());
        let before = store.file.clone();

        fs::write(
            &path,
            r#"{
              "schema":1,"world":"lc-mvp","defaultKind":"protected",
              "zones":[
                {"id":"spawn","kind":"spawn","label":"S","min":[-24,0,-24],"max":[23,63,23]},
                {"id":"build-a","kind":"build","label":"A","min":[-10,1,-10],"max":[10,20,10]}
              ]
            }"#,
        )
        .unwrap();

        let err = store.try_reload().unwrap_err();
        assert!(err.contains("spawn") || err.contains("overlap"), "{err}");
        assert_eq!(store.file, before);
    }

    fn tempfile_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "lc-zones-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }
}
