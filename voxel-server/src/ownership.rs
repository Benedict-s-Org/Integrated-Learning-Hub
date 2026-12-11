//! Per-chunk block ownership store (Phase 4 §2 / PLAN D5).
//!
//! Files: `<save_dir>/owners/<cx>_<cz>.bin`. Failures never panic; load
//! errors are fail-closed (no owners → students cannot break). Disk flush
//! failures keep memory state dirty and eventually enter maintenance mode.

use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::json;
use voxelize::{ChunkUtils, Vec3};

const CHUNK_SIZE: usize = 16;
const MAX_OWNERS: usize = 65_535;
const MAGIC: &[u8; 4] = b"LCO1";
const FLUSH_RETRY_LIMIT: u32 = 5;
const FLUSH_RETRY_GAP: Duration = Duration::from_secs(10);
const MAINTENANCE_AFTER: Duration = Duration::from_secs(5 * 60);

/// Token-bucket rate limit: 20 writes / second per client.
pub const WRITE_RATE_PER_SEC: f64 = 20.0;

#[derive(Debug, Clone)]
struct TokenBucket {
    tokens: f64,
    last: Instant,
}

impl TokenBucket {
    fn new() -> Self {
        Self {
            tokens: WRITE_RATE_PER_SEC,
            last: Instant::now(),
        }
    }

    /// Consume one token. Returns false when the client is over the limit.
    fn try_take(&mut self) -> bool {
        let now = Instant::now();
        let elapsed = now.duration_since(self.last).as_secs_f64();
        self.last = now;
        self.tokens = (self.tokens + elapsed * WRITE_RATE_PER_SEC).min(WRITE_RATE_PER_SEC);
        if self.tokens >= 1.0 {
            self.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

#[derive(Debug, Default, Clone)]
struct ChunkOwners {
    /// Local (lx, y, lz) → owner index into [`OwnershipStore::idx_to_sub`].
    cells: HashMap<(u8, u16, u8), u16>,
}

type ChunkCellMap = HashMap<(u8, u16, u8), u16>;

/// In-memory + disk-backed ownership for `lc-mvp`.
#[derive(Debug)]
pub struct OwnershipStore {
    owners_dir: PathBuf,
    sub_to_idx: HashMap<String, u16>,
    idx_to_sub: Vec<String>,
    chunks: HashMap<(i32, i32), ChunkOwners>,
    dirty: HashSet<(i32, i32)>,
    /// Chunks whose on-disk load failed (treated as empty / fail-closed).
    load_failed: HashSet<(i32, i32)>,
    loaded: HashSet<(i32, i32)>,
    ownership_ok: bool,
    maintenance: bool,
    flush_fail_count: u32,
    first_flush_fail_at: Option<Instant>,
    last_flush_attempt: Option<Instant>,
    rate_limits: HashMap<String, TokenBucket>,
}

impl OwnershipStore {
    pub fn new(save_dir: impl AsRef<Path>) -> Self {
        let owners_dir = save_dir.as_ref().join("owners");
        if let Err(err) = fs::create_dir_all(&owners_dir) {
            log::error!(
                "{}",
                json!({
                    "event": "ownership_dir_create_failed",
                    "path": owners_dir.display().to_string(),
                    "error": err.to_string(),
                })
            );
        }
        Self {
            owners_dir,
            sub_to_idx: HashMap::new(),
            idx_to_sub: Vec::new(),
            chunks: HashMap::new(),
            dirty: HashSet::new(),
            load_failed: HashSet::new(),
            loaded: HashSet::new(),
            ownership_ok: true,
            maintenance: false,
            flush_fail_count: 0,
            first_flush_fail_at: None,
            last_flush_attempt: None,
            rate_limits: HashMap::new(),
        }
    }

    /// Exposed for `/health` (`ownership_ok`) and C4.3 `/save`.
    #[allow(dead_code)]
    pub fn ownership_ok(&self) -> bool {
        self.ownership_ok
    }

    /// Owned cells currently held in memory (the `owners` count on `/save`).
    pub fn cell_count(&self) -> usize {
        self.chunks.values().map(|chunk| chunk.cells.len()).sum()
    }

    pub fn maintenance(&self) -> bool {
        self.maintenance
    }

    /// Force-enter or clear maintenance (tests / ops recovery).
    #[allow(dead_code)]
    pub fn set_maintenance(&mut self, on: bool) {
        self.maintenance = on;
    }

    pub fn try_rate_limit(&mut self, client_id: &str) -> bool {
        let bucket = self
            .rate_limits
            .entry(client_id.to_owned())
            .or_insert_with(TokenBucket::new);
        bucket.try_take()
    }

    fn chunk_coords(x: i32, y: i32, z: i32) -> (i32, i32) {
        let c = ChunkUtils::map_voxel_to_chunk(x, y, z, CHUNK_SIZE);
        (c.0, c.1)
    }

    fn local_coords(x: i32, y: i32, z: i32) -> Option<(u8, u16, u8)> {
        if !(0..=65535).contains(&y) {
            return None;
        }
        let local = ChunkUtils::map_voxel_to_chunk_local(x, y, z, CHUNK_SIZE);
        Some((local.0 as u8, y as u16, local.2 as u8))
    }

    fn chunk_path(&self, cx: i32, cz: i32) -> PathBuf {
        self.owners_dir.join(format!("{cx}_{cz}.bin"))
    }

    fn ensure_chunk_loaded(&mut self, cx: i32, cz: i32) {
        if self.loaded.contains(&(cx, cz)) {
            return;
        }
        self.loaded.insert((cx, cz));
        let path = self.chunk_path(cx, cz);
        if !path.exists() {
            self.chunks.entry((cx, cz)).or_default();
            return;
        }
        match Self::read_chunk_file(&path) {
            Ok((local_subs, cells)) => {
                let mut mapped = HashMap::new();
                for ((lx, y, lz), local_idx) in cells {
                    let Some(sub) = local_subs.get(local_idx as usize) else {
                        continue;
                    };
                    match self.intern_owner(sub) {
                        Ok(idx) => {
                            mapped.insert((lx, y, lz), idx);
                        }
                        Err(_) => {
                            log::error!(
                                "{}",
                                json!({
                                    "event": "ownership_write_failed",
                                    "reason": "owner_index_exhausted_on_load",
                                    "chunk": [cx, cz],
                                })
                            );
                        }
                    }
                }
                self.chunks.insert((cx, cz), ChunkOwners { cells: mapped });
            }
            Err(err) => {
                log::error!(
                    "{}",
                    json!({
                        "event": "ownership_load_failed",
                        "chunk": [cx, cz],
                        "error": err,
                    })
                );
                self.load_failed.insert((cx, cz));
                self.chunks.insert((cx, cz), ChunkOwners::default());
            }
        }
    }

    fn intern_owner(&mut self, sub: &str) -> Result<u16, ()> {
        if let Some(&idx) = self.sub_to_idx.get(sub) {
            return Ok(idx);
        }
        if self.idx_to_sub.len() >= MAX_OWNERS {
            return Err(());
        }
        let idx = self.idx_to_sub.len() as u16;
        self.idx_to_sub.push(sub.to_owned());
        self.sub_to_idx.insert(sub.to_owned(), idx);
        Ok(idx)
    }

    pub fn get(&mut self, pos: &Vec3<i32>) -> Option<String> {
        let (cx, cz) = Self::chunk_coords(pos.0, pos.1, pos.2);
        let local = Self::local_coords(pos.0, pos.1, pos.2)?;
        self.ensure_chunk_loaded(cx, cz);
        let chunk = self.chunks.get(&(cx, cz))?;
        let idx = *chunk.cells.get(&local)?;
        self.idx_to_sub.get(idx as usize).cloned()
    }

    /// Set owner for `pos`. Returns Err when the owner index is exhausted
    /// (caller must refuse the block write with `ownership_error`).
    pub fn set(&mut self, pos: &Vec3<i32>, sub: &str) -> Result<(), ()> {
        let (cx, cz) = Self::chunk_coords(pos.0, pos.1, pos.2);
        let local = Self::local_coords(pos.0, pos.1, pos.2).ok_or(())?;
        self.ensure_chunk_loaded(cx, cz);
        let idx = self.intern_owner(sub)?;
        let chunk = self.chunks.entry((cx, cz)).or_default();
        chunk.cells.insert(local, idx);
        self.dirty.insert((cx, cz));
        Ok(())
    }

    pub fn clear(&mut self, pos: &Vec3<i32>) {
        let (cx, cz) = Self::chunk_coords(pos.0, pos.1, pos.2);
        let Some(local) = Self::local_coords(pos.0, pos.1, pos.2) else {
            return;
        };
        self.ensure_chunk_loaded(cx, cz);
        if let Some(chunk) = self.chunks.get_mut(&(cx, cz)) {
            if chunk.cells.remove(&local).is_some() {
                self.dirty.insert((cx, cz));
            }
        }
    }

    /// Flush every dirty chunk. Safe to call repeatedly.
    pub fn flush_dirty(&mut self) -> Result<usize, String> {
        let now = Instant::now();
        if let Some(last) = self.last_flush_attempt {
            if !self.dirty.is_empty()
                && self.flush_fail_count > 0
                && now.duration_since(last) < FLUSH_RETRY_GAP
            {
                return Err("flush backoff".to_owned());
            }
        }
        self.last_flush_attempt = Some(now);

        let dirty: Vec<(i32, i32)> = self.dirty.iter().copied().collect();
        let mut flushed = 0usize;
        let mut errors = Vec::new();

        for (cx, cz) in dirty {
            match self.write_chunk(cx, cz) {
                Ok(()) => {
                    self.dirty.remove(&(cx, cz));
                    flushed += 1;
                }
                Err(err) => errors.push(format!("{cx}_{cz}: {err}")),
            }
        }

        if errors.is_empty() {
            self.flush_fail_count = 0;
            self.first_flush_fail_at = None;
            self.ownership_ok = true;
            if self.maintenance {
                self.maintenance = false;
                log::info!(
                    "{}",
                    json!({
                        "event": "ownership_flush_recovered",
                        "world": "lc-mvp",
                    })
                );
            }
            return Ok(flushed);
        }

        self.flush_fail_count = self.flush_fail_count.saturating_add(1);
        if self.first_flush_fail_at.is_none() {
            self.first_flush_fail_at = Some(now);
        }
        let error = crate::audit::limit_chars(&errors.join("; "), 500);
        crate::audit::emit(
            crate::audit::Level::Error,
            "ownership_flush_failed",
            json!({
                "result": "error",
                "error": &error,
                "fail_count": self.flush_fail_count,
                "world": "lc-mvp",
            }),
        );

        if self.flush_fail_count >= FLUSH_RETRY_LIMIT {
            self.ownership_ok = false;
        }
        if let Some(first) = self.first_flush_fail_at {
            if now.duration_since(first) >= MAINTENANCE_AFTER {
                self.maintenance = true;
            }
        }
        Err(error)
    }

    /// Full snapshot flush (admin `/save` and persistence tests).
    pub fn flush_all(&mut self) -> Result<usize, String> {
        // Mark every loaded chunk dirty so a full snapshot is written.
        for key in self.chunks.keys().copied().collect::<Vec<_>>() {
            self.dirty.insert(key);
        }
        self.flush_dirty()
    }

    fn write_chunk(&self, cx: i32, cz: i32) -> Result<(), String> {
        let chunk = self.chunks.get(&(cx, cz)).cloned().unwrap_or_default();
        let path = self.chunk_path(cx, cz);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }

        // Build a compact local owner table for this chunk only.
        let mut local_subs: Vec<String> = Vec::new();
        let mut global_to_local: HashMap<u16, u16> = HashMap::new();
        let mut entries: Vec<(u8, u16, u8, u16)> = Vec::new();

        for (&(lx, y, lz), &gidx) in &chunk.cells {
            let local_idx = if let Some(&li) = global_to_local.get(&gidx) {
                li
            } else {
                let sub = self
                    .idx_to_sub
                    .get(gidx as usize)
                    .cloned()
                    .unwrap_or_default();
                let li = local_subs.len() as u16;
                local_subs.push(sub);
                global_to_local.insert(gidx, li);
                li
            };
            entries.push((lx, y, lz, local_idx));
        }

        let tmp = path.with_extension("bin.tmp");
        {
            let mut file = File::create(&tmp).map_err(|e| e.to_string())?;
            file.write_all(MAGIC).map_err(|e| e.to_string())?;
            file.write_all(&(local_subs.len() as u32).to_le_bytes())
                .map_err(|e| e.to_string())?;
            for sub in &local_subs {
                let bytes = sub.as_bytes();
                if bytes.len() > u16::MAX as usize {
                    return Err("owner sub too long".to_owned());
                }
                file.write_all(&(bytes.len() as u16).to_le_bytes())
                    .map_err(|e| e.to_string())?;
                file.write_all(bytes).map_err(|e| e.to_string())?;
            }
            file.write_all(&(entries.len() as u32).to_le_bytes())
                .map_err(|e| e.to_string())?;
            for (lx, y, lz, idx) in entries {
                file.write_all(&[lx]).map_err(|e| e.to_string())?;
                file.write_all(&y.to_le_bytes())
                    .map_err(|e| e.to_string())?;
                file.write_all(&[lz]).map_err(|e| e.to_string())?;
                file.write_all(&idx.to_le_bytes())
                    .map_err(|e| e.to_string())?;
            }
            file.sync_all().map_err(|e| e.to_string())?;
        }
        fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
        Ok(())
    }

    fn read_chunk_file(path: &Path) -> Result<(Vec<String>, ChunkCellMap), String> {
        let mut file = File::open(path).map_err(|e| e.to_string())?;
        let mut magic = [0u8; 4];
        file.read_exact(&mut magic).map_err(|e| e.to_string())?;
        if &magic != MAGIC {
            return Err(format!("bad magic {:?}", magic));
        }
        let mut buf4 = [0u8; 4];
        file.read_exact(&mut buf4).map_err(|e| e.to_string())?;
        let n_subs = u32::from_le_bytes(buf4) as usize;
        let mut local_subs = Vec::with_capacity(n_subs);
        for _ in 0..n_subs {
            let mut buf2 = [0u8; 2];
            file.read_exact(&mut buf2).map_err(|e| e.to_string())?;
            let len = u16::from_le_bytes(buf2) as usize;
            let mut bytes = vec![0u8; len];
            file.read_exact(&mut bytes).map_err(|e| e.to_string())?;
            let s = String::from_utf8(bytes).map_err(|e| e.to_string())?;
            local_subs.push(s);
        }
        file.read_exact(&mut buf4).map_err(|e| e.to_string())?;
        let n_entries = u32::from_le_bytes(buf4) as usize;
        let mut cells = HashMap::with_capacity(n_entries);
        for _ in 0..n_entries {
            let mut lx = [0u8; 1];
            let mut yb = [0u8; 2];
            let mut lz = [0u8; 1];
            let mut idxb = [0u8; 2];
            file.read_exact(&mut lx).map_err(|e| e.to_string())?;
            file.read_exact(&mut yb).map_err(|e| e.to_string())?;
            file.read_exact(&mut lz).map_err(|e| e.to_string())?;
            file.read_exact(&mut idxb).map_err(|e| e.to_string())?;
            cells.insert(
                (lx[0], u16::from_le_bytes(yb), lz[0]),
                u16::from_le_bytes(idxb),
            );
        }
        Ok((local_subs, cells))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "lc-own-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn set_get_clear_and_persist() {
        let dir = temp_dir();
        let mut store = OwnershipStore::new(&dir);
        let pos = Vec3(50, 13, 0);
        store.set(&pos, "student-a").unwrap();
        assert_eq!(store.get(&pos).as_deref(), Some("student-a"));
        store.flush_all().unwrap();

        let mut reloaded = OwnershipStore::new(&dir);
        assert_eq!(reloaded.get(&pos).as_deref(), Some("student-a"));
        reloaded.clear(&pos);
        reloaded.flush_all().unwrap();
        let mut again = OwnershipStore::new(&dir);
        assert_eq!(again.get(&pos), None);
    }

    #[test]
    fn rate_limit_caps_at_20_per_second() {
        let dir = temp_dir();
        let mut store = OwnershipStore::new(&dir);
        let mut allowed = 0;
        for _ in 0..40 {
            if store.try_rate_limit("c1") {
                allowed += 1;
            }
        }
        assert_eq!(allowed, 20);
    }

    #[test]
    fn corrupt_file_is_fail_closed() {
        let dir = temp_dir();
        let owners = dir.join("owners");
        fs::create_dir_all(&owners).unwrap();
        fs::write(owners.join("3_0.bin"), b"not-a-valid-file").unwrap();
        let mut store = OwnershipStore::new(&dir);
        // Chunk 3,0 covers x≈48..63
        let pos = Vec3(50, 13, 0);
        assert_eq!(store.get(&pos), None);
        assert!(store.load_failed.contains(&(3, 0)));
    }

    #[test]
    fn flush_failure_emits_structured_audit_without_secrets() {
        let dir = temp_dir();
        let blocker = dir.join("not-a-directory");
        fs::write(&blocker, b"x").unwrap();
        let mut store = OwnershipStore::new(&blocker);
        store.set(&Vec3(50, 13, 0), "student-a").unwrap();
        crate::audit::start_capture();
        let err = store.flush_dirty().unwrap_err();
        assert!(!err.is_empty());
        let lines = crate::audit::take_capture();
        let line = lines
            .iter()
            .find(|line| line.contains("ownership_flush_failed"))
            .expect("ownership_flush_failed");
        let value: serde_json::Value = serde_json::from_str(line).unwrap();
        assert_eq!(value["event"], "ownership_flush_failed");
        assert_eq!(value["result"], "error");
        assert_eq!(value["world"], "lc-mvp");
        assert!(value["ts"].as_str().unwrap().ends_with("+08:00"));
        assert!(!line.contains("student-a"));
        assert!(!line.contains("eyJ"));
        assert!(!line.contains('\n'));
    }
}
