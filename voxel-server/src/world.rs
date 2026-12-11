//! `lc-mvp` bounded world: plaza, build zones A–D, terrain, water, trees, barrier.

use std::f64::consts::PI;
use std::path::Path;

use serde_json::json;
use voxelize::{
    Chunk, ChunkStage, IDComp, LSystem, NoiseOptions, Registry, Resources, SeededNoise,
    SessionIdentities, Space, Tree, Trees, Vec3, VoxelAccess, World, WorldConfig,
};

use crate::config::Config;
use crate::guard;
use crate::zones::{self, ZoneKind, ZonesFile, WORLD_MAX_XZ, WORLD_MIN_XZ};

const WORLD_SEED: u32 = 20_261_209;
const BASE_HEIGHT: i32 = 12;
const WATER_LEVEL: i32 = 10;
const BARRIER_HEIGHT: i32 = 48;

/// Bounded Learning Community MVP world.
pub fn setup_lc_mvp_world(registry: &Registry, save_dir: &Path) -> World {
    let save_dir = save_dir.to_string_lossy();
    let config = WorldConfig::new()
        .preload(true)
        .preload_radius(2)
        .min_chunk([-8, -8])
        .max_chunk([7, 7])
        .saving(true)
        .save_dir(save_dir.as_ref())
        .time_per_day(24000)
        .default_time(12000.0)
        .seed(WORLD_SEED)
        .water_level(WATER_LEVEL as usize)
        .build();

    let mut world = World::new(Config::world_name(), &config);

    let zones = ZonesFile::embedded();
    zones
        .validate()
        .expect("embedded zones.json must validate for worldgen");

    {
        let mut pipeline = world.pipeline_mut();
        pipeline.add_stage(TerrainStage::new(WORLD_SEED, zones.clone()));
        pipeline.add_stage(LandmarkStage::new(zones.clone()));
        pipeline.add_stage(TreePlantStage::new(WORLD_SEED, zones.clone(), registry));
        pipeline.add_stage(BarrierStage);
    }

    zones::setup_zones(&mut world, zones::default_zones_path());
    crate::chat::setup_chat(&mut world, crate::chat::default_chat_filter_path());
    guard::setup_guards(&mut world, Path::new(save_dir.as_ref()));

    world.set_client_modifier(|world, ent| {
        let client_id = {
            let ids = world.read_component::<IDComp>();
            match ids.get(ent) {
                Some(IDComp(id)) => id.clone(),
                None => return,
            }
        };
        let identities = world.read_resource::<SessionIdentities>();
        let Some(identity) = identities.get(&client_id) else {
            return;
        };
        let sub = identity
            .claims
            .get("sub")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let role = identity
            .claims
            .get("role")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let payload = json!({
            "event": "session_join",
            "sub": sub,
            "client_id": client_id,
            "role": role,
        });
        eprintln!("{payload}");
        log::info!("{payload}");
    });

    world
}

fn in_aabb(x: i32, z: i32, min: [i32; 3], max: [i32; 3]) -> bool {
    x >= min[0] && x <= max[0] && z >= min[2] && z <= max[2]
}

fn landmark_at(zones: &ZonesFile, x: i32, wz: i32) -> Option<&crate::zones::Zone> {
    zones.zones.iter().find(|zone| match zone.kind {
        ZoneKind::Spawn | ZoneKind::Build => in_aabb(x, wz, zone.min, zone.max),
        ZoneKind::Protected if zone.id == "lake" => in_aabb(x, wz, zone.min, zone.max),
        _ => false,
    })
}

/// Noise hills + dirt/grass/stone fill + lake water (adapted from upstream terrain/soiling).
struct TerrainStage {
    noise: SeededNoise,
    hill: SeededNoise,
    zones: ZonesFile,
}

impl TerrainStage {
    fn new(seed: u32, zones: ZonesFile) -> Self {
        Self {
            noise: SeededNoise::new(
                seed,
                &NoiseOptions::new()
                    .frequency(0.02)
                    .octaves(4)
                    .persistence(0.5)
                    .lacunarity(2.0)
                    .build(),
            ),
            hill: SeededNoise::new(
                seed.wrapping_add(77),
                &NoiseOptions::new()
                    .frequency(0.008)
                    .octaves(3)
                    .persistence(0.55)
                    .lacunarity(2.1)
                    .build(),
            ),
            zones,
        }
    }

    fn height_at(&self, vx: i32, vz: i32) -> i32 {
        if let Some(zone) = landmark_at(&self.zones, vx, vz) {
            if zone.kind == ZoneKind::Spawn || zone.kind == ZoneKind::Build {
                return BASE_HEIGHT;
            }
            if zone.id == "lake" {
                return WATER_LEVEL - 3;
            }
        }
        let n = self.noise.get2d(vx, vz);
        let h = self.hill.get2d(vx, vz);
        let delta = (n * 3.0 + h * 8.0).round() as i32;
        (BASE_HEIGHT + delta).clamp(4, 36)
    }
}

impl ChunkStage for TerrainStage {
    fn name(&self) -> String {
        "LC Terrain".to_owned()
    }

    fn process(&self, mut chunk: Chunk, resources: Resources, _: Option<Space>) -> Chunk {
        let registry = resources.registry;
        let stone = registry.get_block_by_name("stone").id;
        let dirt = registry.get_block_by_name("dirt").id;
        let grass = registry.get_block_by_name("grass").id;
        let sand = registry.get_block_by_name("sand").id;
        let water = registry.get_block_by_name("water").id;

        let Vec3(min_x, _, min_z) = chunk.min;
        let Vec3(max_x, _, max_z) = chunk.max;

        for vx in min_x..max_x {
            for vz in min_z..max_z {
                let height = self.height_at(vx, vz);
                let in_lake = self
                    .zones
                    .zones
                    .iter()
                    .any(|z| z.id == "lake" && in_aabb(vx, vz, z.min, z.max));

                for vy in 0..=height.max(WATER_LEVEL) {
                    if vy > height {
                        if in_lake && vy <= WATER_LEVEL {
                            chunk.set_voxel(vx, vy, vz, water);
                        }
                        continue;
                    }

                    if vy == height {
                        if in_lake || height < WATER_LEVEL {
                            chunk.set_voxel(vx, vy, vz, sand);
                        } else {
                            chunk.set_voxel(vx, vy, vz, grass);
                        }
                    } else if vy >= height - 2 {
                        chunk.set_voxel(vx, vy, vz, dirt);
                    } else {
                        chunk.set_voxel(vx, vy, vz, stone);
                    }
                }

                if in_lake {
                    for vy in (height + 1)..=WATER_LEVEL {
                        if registry.is_air(chunk.get_voxel(vx, vy, vz)) {
                            chunk.set_voxel(vx, vy, vz, water);
                        }
                    }
                }
            }
        }

        chunk
    }
}

/// Spawn plaza tiles, coloured build-zone floors, and a centre sign.
struct LandmarkStage {
    zones: ZonesFile,
}

impl LandmarkStage {
    fn new(zones: ZonesFile) -> Self {
        Self { zones }
    }
}

impl ChunkStage for LandmarkStage {
    fn name(&self) -> String {
        "LC Landmarks".to_owned()
    }

    fn process(&self, mut chunk: Chunk, resources: Resources, _: Option<Space>) -> Chunk {
        let registry = resources.registry;
        let plaza = registry.get_block_by_name("plaza_tile").id;
        let sign = registry.get_block_by_name("sign").id;
        let floor_a = registry.get_block_by_name("zone_floor_a").id;
        let floor_b = registry.get_block_by_name("zone_floor_b").id;
        let floor_c = registry.get_block_by_name("zone_floor_c").id;
        let floor_d = registry.get_block_by_name("zone_floor_d").id;

        let Vec3(min_x, _, min_z) = chunk.min;
        let Vec3(max_x, _, max_z) = chunk.max;

        for zone in &self.zones.zones {
            let floor_id = match zone.kind {
                ZoneKind::Spawn => Some(plaza),
                ZoneKind::Build => match zone.floor.as_deref() {
                    Some("zone_floor_a") => Some(floor_a),
                    Some("zone_floor_b") => Some(floor_b),
                    Some("zone_floor_c") => Some(floor_c),
                    Some("zone_floor_d") => Some(floor_d),
                    _ => None,
                },
                ZoneKind::Protected => None,
            };
            let Some(floor_id) = floor_id else {
                continue;
            };

            let y = BASE_HEIGHT;

            for vx in min_x.max(zone.min[0])..max_x.min(zone.max[0] + 1) {
                for vz in min_z.max(zone.min[2])..max_z.min(zone.max[2] + 1) {
                    // Clear a short column above the floor so the pad is walkable.
                    for clear_y in (y + 1)..=(y + 4) {
                        chunk.set_voxel(vx, clear_y, vz, 0);
                    }
                    chunk.set_voxel(vx, y, vz, floor_id);
                    for fill_y in 0..y {
                        if registry.is_air(chunk.get_voxel(vx, fill_y, vz)) {
                            chunk.set_voxel(vx, fill_y, vz, registry.get_block_by_name("stone").id);
                        }
                    }
                }
            }
        }

        // Centre sign on the plaza (only when this chunk owns 0,0).
        if min_x <= 0 && 0 < max_x && min_z <= 0 && 0 < max_z {
            chunk.set_voxel(0, BASE_HEIGHT + 1, 0, sign);
        }

        chunk
    }
}

/// Sparse oak-style trees outside plazas / build pads / lake (upstream Trees API).
struct TreePlantStage {
    trees: Trees,
    zones: ZonesFile,
}

impl TreePlantStage {
    fn new(seed: u32, zones: ZonesFile, registry: &Registry) -> Self {
        let log = registry.get_block_by_name("log").id;
        let leaves = registry.get_block_by_name("leaves").id;

        let mut trees = Trees::new(
            seed,
            &NoiseOptions::new()
                .frequency(0.35)
                .lacunarity(2.9)
                .seed(123_123)
                .build(),
        );
        trees.set_threshold(4.2);

        // Tree::new(leaf_id, trunk_id) — same order as upstream examples.
        let oak = Tree::new(leaves, log)
            .leaf_height(3)
            .leaf_radius(2)
            .branch_initial_radius(1)
            .branch_initial_length(5)
            .branch_dy_angle(PI / 4.0)
            .branch_drot_angle(PI / 4.0)
            .system(LSystem::new().axiom("F%[F%]").iterations(1).build())
            .build();
        trees.register("Oak", oak);

        Self { trees, zones }
    }
}

impl ChunkStage for TreePlantStage {
    fn name(&self) -> String {
        "LC Trees".to_owned()
    }

    fn process(&self, mut chunk: Chunk, resources: Resources, _: Option<Space>) -> Chunk {
        let registry = resources.registry;
        let grass = registry.get_block_by_name("grass").id;
        let dirt = registry.get_block_by_name("dirt").id;

        for vx in chunk.min.0..chunk.max.0 {
            for vz in chunk.min.2..chunk.max.2 {
                if landmark_at(&self.zones, vx, vz).is_some() {
                    continue;
                }
                // Keep a clear ring near world edge for the barrier wall.
                if vx <= WORLD_MIN_XZ + 2
                    || vx >= WORLD_MAX_XZ - 2
                    || vz <= WORLD_MIN_XZ + 2
                    || vz >= WORLD_MAX_XZ - 2
                {
                    continue;
                }

                let height = chunk.get_max_height(vx, vz) as i32;
                let id = chunk.get_voxel(vx, height, vz);
                if id != grass && id != dirt {
                    continue;
                }
                if height <= WATER_LEVEL {
                    continue;
                }

                if self.trees.should_plant(&Vec3(vx, height, vz)) {
                    for (Vec3(ux, uy, uz), block_id) in
                        self.trees.generate("Oak", &Vec3(vx, height, vz))
                    {
                        chunk.set_voxel(ux, uy, uz, block_id);
                    }
                }
            }
        }

        chunk
    }
}

/// Unbreakable barrier ring on the world AABB edge.
struct BarrierStage;

impl ChunkStage for BarrierStage {
    fn name(&self) -> String {
        "LC Barrier".to_owned()
    }

    fn process(&self, mut chunk: Chunk, resources: Resources, _: Option<Space>) -> Chunk {
        let barrier = resources.registry.get_block_by_name("barrier").id;
        let Vec3(min_x, _, min_z) = chunk.min;
        let Vec3(max_x, _, max_z) = chunk.max;

        for vx in min_x..max_x {
            for vz in min_z..max_z {
                let on_edge = vx == WORLD_MIN_XZ
                    || vx == WORLD_MAX_XZ
                    || vz == WORLD_MIN_XZ
                    || vz == WORLD_MAX_XZ;
                if !on_edge {
                    continue;
                }
                for vy in 0..=BARRIER_HEIGHT {
                    chunk.set_voxel(vx, vy, vz, barrier);
                }
            }
        }

        chunk
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::blocks::setup_registry;
    use crate::zones::ZonesStore;

    #[test]
    fn setup_registry_exposes_worldgen_blocks() {
        let registry = setup_registry();
        assert_eq!(registry.get_block_by_name("plaza_tile").id, 53);
        assert_eq!(registry.get_block_by_name("barrier").id, 100);
    }

    #[test]
    fn world_inserts_zones_store() {
        let registry = setup_registry();
        let dir = std::env::temp_dir().join(format!(
            "lc-mvp-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let world = setup_lc_mvp_world(&registry, &dir);
        let store = world.read_resource::<ZonesStore>();
        assert_eq!(store.file.world, "lc-mvp");
        assert!(store.file.zone_at(0, 10, 0).is_some());
    }
}
