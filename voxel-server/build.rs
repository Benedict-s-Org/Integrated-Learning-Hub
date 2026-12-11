//! Compile-time validation of `shared/voxel/blocks.json` (Phase 4 §1).
//!
//! Fails the build when IDs or names duplicate, or when IDs 1–12 are not
//! `studentPlace: true`.

use std::collections::HashSet;
use std::env;
use std::fs;
use std::path::PathBuf;
use std::process;

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let blocks_path = manifest_dir.join("../shared/voxel/blocks.json");
    println!("cargo:rerun-if-changed={}", blocks_path.display());

    let raw = match fs::read_to_string(&blocks_path) {
        Ok(s) => s,
        Err(err) => {
            eprintln!(
                "build.rs: cannot read blocks.json at {}: {err}",
                blocks_path.display()
            );
            process::exit(1);
        }
    };

    let doc: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(err) => {
            eprintln!("build.rs: blocks.json is not valid JSON: {err}");
            process::exit(1);
        }
    };

    let blocks = match doc.get("blocks").and_then(|b| b.as_array()) {
        Some(arr) => arr,
        None => {
            eprintln!("build.rs: blocks.json missing top-level \"blocks\" array");
            process::exit(1);
        }
    };

    let mut ids = HashSet::new();
    let mut names = HashSet::new();

    for (index, block) in blocks.iter().enumerate() {
        let id = match block.get("id").and_then(|v| v.as_u64()) {
            Some(id) => id,
            None => {
                eprintln!("build.rs: blocks[{index}] missing numeric \"id\"");
                process::exit(1);
            }
        };
        if id == 0 {
            eprintln!("build.rs: id 0 is reserved for air and must not appear in blocks.json");
            process::exit(1);
        }
        if !ids.insert(id) {
            eprintln!("build.rs: duplicate block id {id}");
            process::exit(1);
        }

        let name = match block.get("name").and_then(|v| v.as_str()) {
            Some(name) if !name.is_empty() => name.to_owned(),
            _ => {
                eprintln!("build.rs: blocks[{index}] missing non-empty \"name\"");
                process::exit(1);
            }
        };
        if !names.insert(name.clone()) {
            eprintln!("build.rs: duplicate block name \"{name}\"");
            process::exit(1);
        }

        if (1..=12).contains(&id) {
            let student_place = block
                .get("studentPlace")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if !student_place {
                eprintln!("build.rs: block id {id} (\"{name}\") must have studentPlace: true");
                process::exit(1);
            }
        }
    }

    for required in 1u64..=12 {
        if !ids.contains(&required) {
            eprintln!("build.rs: missing required student-placeable block id {required}");
            process::exit(1);
        }
    }
}
