//! Daily world backups and backup-before-restore (PLAN 4.6 / D6).
//!
//! A successful backup publishes a timestamped directory by renaming a
//! partial tree into place. Retention keeps the newest
//! `VOXEL_BACKUP_RETENTION` daily snapshots (default 7) plus one snapshot
//! that is at least 14, 21, and 30 days old. A failed backup does not delete
//! older snapshots. Restore validates the snapshot path and manifest, takes
//! a mandatory pre-restore safety backup, then swaps the live save
//! (including `owners/`) into place.

use std::collections::BTreeSet;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::audit::{self, Level};
use crate::config::Config;

const DEFAULT_RETENTION: u32 = 7;
const DEFAULT_HOUR_HKT: u8 = 3;
const ANCHOR_DAYS: [i64; 3] = [14, 21, 30];
const DAY_SECS: i64 = 86_400;
const MANIFEST_NAME: &str = "manifest.json";
const WORLD_DIR_NAME: &str = "world";
const MANIFEST_SCHEMA: u32 = 1;
const LOCK_NAME: &str = ".backup.lock";
const STALE_LOCK: Duration = Duration::from_secs(6 * 60 * 60);
const COPY_ATTEMPTS: usize = 3;

/// Why a snapshot was written. Pre-restore copies are never pruned.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BackupKind {
    Daily,
    PreRestore,
}

impl BackupKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Daily => "daily",
            Self::PreRestore => "pre-restore",
        }
    }

    fn parse(raw: &str) -> Option<Self> {
        match raw {
            "daily" => Some(Self::Daily),
            "pre-restore" => Some(Self::PreRestore),
            _ => None,
        }
    }
}

/// Scheduler and path settings. `VOXEL_BACKUP_INTERVAL_SECS`, when set,
/// replaces the daily 03:00 Asia/Hong_Kong clock.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BackupSettings {
    pub enabled: bool,
    pub save_dir: PathBuf,
    pub backup_dir: PathBuf,
    pub retention: u32,
    pub interval: Option<Duration>,
    pub hour_hkt: u8,
}

impl BackupSettings {
    pub fn from_env(data_dir: &Path) -> Result<Self, String> {
        let enabled = match env_nonempty("VOXEL_BACKUP_ENABLED") {
            None => true,
            Some(raw) if raw == "1" => true,
            Some(raw) if raw == "0" => false,
            Some(raw) => {
                return Err(format!("VOXEL_BACKUP_ENABLED must be 0 or 1, got {raw}"));
            }
        };

        let retention = match env_nonempty("VOXEL_BACKUP_RETENTION") {
            None => DEFAULT_RETENTION,
            Some(raw) => {
                let value = raw.parse::<u32>().map_err(|_| {
                    format!("VOXEL_BACKUP_RETENTION must be a positive integer, got {raw}")
                })?;
                if value == 0 {
                    return Err(
                        "VOXEL_BACKUP_RETENTION must be a positive integer, got 0".to_owned()
                    );
                }
                value
            }
        };

        let interval = match env_nonempty("VOXEL_BACKUP_INTERVAL_SECS") {
            None => None,
            Some(raw) => {
                let secs = raw.parse::<u64>().map_err(|_| {
                    format!("VOXEL_BACKUP_INTERVAL_SECS must be a positive integer, got {raw}")
                })?;
                if secs == 0 {
                    return Err(
                        "VOXEL_BACKUP_INTERVAL_SECS must be a positive integer, got 0".to_owned(),
                    );
                }
                Some(Duration::from_secs(secs))
            }
        };

        let hour_hkt = match env_nonempty("VOXEL_BACKUP_HOUR") {
            None => DEFAULT_HOUR_HKT,
            Some(raw) => {
                let hour = raw.parse::<u8>().map_err(|_| {
                    format!("VOXEL_BACKUP_HOUR must be an hour from 0 to 23, got {raw}")
                })?;
                if hour > 23 {
                    return Err(format!(
                        "VOXEL_BACKUP_HOUR must be an hour from 0 to 23, got {hour}"
                    ));
                }
                hour
            }
        };

        let save_dir = data_dir.join(Config::world_name());
        let backup_dir = match env_nonempty("VOXEL_BACKUP_DIR") {
            Some(raw) => PathBuf::from(raw),
            None => default_backup_dir(data_dir),
        };
        ensure_separated(&save_dir, &backup_dir)?;

        Ok(Self {
            enabled,
            save_dir,
            backup_dir,
            retention,
            interval,
            hour_hkt,
        })
    }

    pub fn schedule_label(&self) -> String {
        match self.interval {
            Some(interval) => format!("interval:{}s", interval.as_secs()),
            None => format!("daily:{:02}:00+08:00", self.hour_hkt),
        }
    }

    /// Time until the next scheduled run. An exact clock match waits a full day
    /// so a finished 03:00 backup does not start again in the same second.
    pub fn delay_until_next(&self, now_unix: i64) -> Duration {
        if let Some(interval) = self.interval {
            return interval;
        }
        let secs = seconds_until_daily(now_unix, self.hour_hkt);
        Duration::from_secs(u64::try_from(secs).unwrap_or(86_400))
    }
}

/// One on-disk snapshot the retention rule can see.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SnapshotInfo {
    pub id: String,
    pub created_unix: i64,
    pub kind: BackupKind,
}

/// Identifiers kept and removed by [`plan_retention`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RetentionPlan {
    pub keep: BTreeSet<String>,
    pub prune: BTreeSet<String>,
}

/// Pure D6 retention rule. Pre-restore snapshots are omitted from `prune`.
pub fn plan_retention(snapshots: &[SnapshotInfo], now_unix: i64, retention: u32) -> RetentionPlan {
    let mut daily: Vec<&SnapshotInfo> = snapshots
        .iter()
        .filter(|snap| snap.kind == BackupKind::Daily)
        .collect();
    daily.sort_by(|a, b| {
        b.created_unix
            .cmp(&a.created_unix)
            .then_with(|| b.id.cmp(&a.id))
    });

    let mut keep = BTreeSet::new();
    let recent = usize::try_from(retention).unwrap_or(usize::MAX);
    for snap in daily.iter().take(recent) {
        keep.insert(snap.id.clone());
    }
    for days in ANCHOR_DAYS {
        let target = now_unix.saturating_sub(days.saturating_mul(DAY_SECS));
        if let Some(best) = daily
            .iter()
            .filter(|snap| snap.created_unix <= target)
            .max_by_key(|snap| snap.created_unix)
        {
            keep.insert(best.id.clone());
        }
    }

    let prune = daily
        .iter()
        .filter(|snap| !keep.contains(&snap.id))
        .map(|snap| snap.id.clone())
        .collect();
    RetentionPlan { keep, prune }
}

/// Seconds until the next `hour_hkt:00` in Asia/Hong_Kong, always in `1..=86400`.
pub fn seconds_until_daily(now_unix: i64, hour_hkt: u8) -> i64 {
    let hour = i64::from(hour_hkt.min(23));
    let hkt = now_unix.saturating_add(8 * 3600);
    let tod = hkt.rem_euclid(DAY_SECS);
    let target = hour * 3600;
    let delta = target - tod;
    if delta <= 0 {
        delta + DAY_SECS
    } else {
        delta
    }
}

pub fn unix_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| i64::try_from(elapsed.as_secs()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

/// Directory name for a snapshot taken at `now_unix`.
pub fn snapshot_id(kind: BackupKind, now_unix: i64) -> Result<String, String> {
    let stamp = compact_stamp(now_unix)?;
    Ok(match kind {
        BackupKind::Daily => stamp,
        BackupKind::PreRestore => format!("pre-restore-{stamp}"),
    })
}

/// Arguments for one backup attempt.
pub struct BackupRequest<'a> {
    pub save_dir: &'a Path,
    pub backup_dir: &'a Path,
    pub kind: BackupKind,
    pub now_unix: i64,
    pub retention: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BackupReport {
    pub id: String,
    pub path: PathBuf,
    pub file_count: usize,
    pub bytes: u64,
    pub pruned: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RestoreReport {
    pub snapshot: PathBuf,
    pub safety_backup: PathBuf,
    pub file_count: usize,
}

/// Copy `save_dir` (world files and `owners/`) into a timestamped backup directory.
/// Prunes expired daily snapshots only after the new directory is published.
pub fn create_backup(req: &BackupRequest<'_>) -> Result<BackupReport, String> {
    if let Err(err) = validate_request(req) {
        return fail_backup(req.kind, err);
    }
    let _lock = match DirLock::acquire(req.backup_dir) {
        Ok(lock) => lock,
        Err(err) => return fail_backup(req.kind, err),
    };
    create_backup_emitting(req)
}

/// Daily run used by the server scheduler.
pub fn create_scheduled_backup(settings: &BackupSettings) -> Result<BackupReport, String> {
    create_backup(&BackupRequest {
        save_dir: &settings.save_dir,
        backup_dir: &settings.backup_dir,
        kind: BackupKind::Daily,
        now_unix: unix_now(),
        retention: settings.retention,
    })
}

/// Restore `snapshot` onto `save_dir`.
///
/// Validates the path and manifest first. Then writes a pre-restore safety
/// backup. If that backup fails, the live world is not modified.
pub fn restore_snapshot(
    save_dir: &Path,
    backup_dir: &Path,
    snapshot: &Path,
    now_unix: i64,
) -> Result<RestoreReport, String> {
    let _lock = match DirLock::acquire(backup_dir) {
        Ok(lock) => lock,
        Err(err) => return fail_restore(snapshot, err),
    };

    let manifest = match load_valid_snapshot(backup_dir, snapshot) {
        Ok(manifest) => manifest,
        Err(err) => return fail_restore(snapshot, err),
    };

    let safety = match create_backup_emitting(&BackupRequest {
        save_dir,
        backup_dir,
        kind: BackupKind::PreRestore,
        now_unix,
        retention: DEFAULT_RETENTION,
    }) {
        Ok(report) => report,
        Err(err) => {
            return fail_restore(snapshot, format!("pre-restore backup failed: {err}"));
        }
    };

    match swap_world(save_dir, snapshot, &manifest) {
        Ok(file_count) => {
            let report = RestoreReport {
                snapshot: snapshot.to_path_buf(),
                safety_backup: safety.path,
                file_count,
            };
            audit::emit(
                Level::Info,
                "restore_succeeded",
                json!({
                    "result": "ok",
                    "snapshot": report.snapshot.display().to_string(),
                    "safety_backup": report.safety_backup.display().to_string(),
                    "files": report.file_count,
                }),
            );
            Ok(report)
        }
        Err(err) => fail_restore(snapshot, err),
    }
}

/// CLI restore. Reads `VOXEL_DATA_DIR` and `VOXEL_BACKUP_DIR`.
pub fn restore_cli(snapshot: &Path) -> Result<RestoreReport, String> {
    let data_dir = match env_nonempty("VOXEL_DATA_DIR") {
        Some(raw) => PathBuf::from(raw),
        None => PathBuf::from("./data/worlds"),
    };
    let settings = BackupSettings::from_env(&data_dir)?;
    restore_snapshot(
        &settings.save_dir,
        &settings.backup_dir,
        snapshot,
        unix_now(),
    )
}

fn create_backup_emitting(req: &BackupRequest<'_>) -> Result<BackupReport, String> {
    match create_backup_unlocked(req) {
        Ok(report) => {
            audit::emit(
                Level::Info,
                "backup_succeeded",
                json!({
                    "result": "ok",
                    "kind": req.kind.as_str(),
                    "id": report.id,
                    "path": report.path.display().to_string(),
                    "files": report.file_count,
                    "bytes": report.bytes,
                    "pruned": report.pruned,
                }),
            );
            Ok(report)
        }
        Err(err) => fail_backup(req.kind, err),
    }
}

fn create_backup_unlocked(req: &BackupRequest<'_>) -> Result<BackupReport, String> {
    validate_request(req)?;
    if !req.save_dir.is_dir() {
        return Err(format!(
            "save dir is not a directory: {}",
            req.save_dir.display()
        ));
    }

    let id = snapshot_id(req.kind, req.now_unix)?;
    if !is_safe_id(&id) {
        return Err(format!("refusing unsafe snapshot id {id}"));
    }
    let final_dir = req.backup_dir.join(&id);
    if final_dir.exists() {
        return Err(format!(
            "backup destination already exists: {}",
            final_dir.display()
        ));
    }

    let partial = req.backup_dir.join(format!(".{id}.partial"));
    if partial.exists() {
        fs::remove_dir_all(&partial).map_err(|err| {
            format!(
                "could not clear partial backup {}: {err}",
                partial.display()
            )
        })?;
    }
    let world_out = partial.join(WORLD_DIR_NAME);
    let copied = match copy_world(req.save_dir, &world_out) {
        Ok(copied) => copied,
        Err(err) => {
            let _ = fs::remove_dir_all(&partial);
            return Err(err);
        }
    };

    let manifest = Manifest {
        schema: MANIFEST_SCHEMA,
        kind: req.kind.as_str().to_owned(),
        world: Config::world_name().to_owned(),
        created_unix: req.now_unix,
        created_at: created_at(req.now_unix),
        files: copied.files,
        dirs: copied.dirs,
    };
    if let Err(err) = write_manifest(&partial.join(MANIFEST_NAME), &manifest) {
        let _ = fs::remove_dir_all(&partial);
        return Err(err);
    }
    if let Err(err) = fs::rename(&partial, &final_dir) {
        let _ = fs::remove_dir_all(&partial);
        return Err(format!(
            "could not publish backup {}: {err}",
            final_dir.display()
        ));
    }

    let file_count = manifest.files.len();
    let bytes = manifest.files.iter().map(|file| file.bytes).sum();
    let pruned = if req.kind == BackupKind::Daily {
        prune_expired(req.backup_dir, req.now_unix, req.retention, &id)
    } else {
        Vec::new()
    };

    Ok(BackupReport {
        id,
        path: final_dir,
        file_count,
        bytes,
        pruned,
    })
}

fn validate_request(req: &BackupRequest<'_>) -> Result<(), String> {
    if req.retention == 0 {
        return Err("retention count must be at least 1".to_owned());
    }
    if req.now_unix < 0 {
        return Err("backup timestamp must be non-negative".to_owned());
    }
    ensure_separated(req.save_dir, req.backup_dir)
}

fn fail_backup(kind: BackupKind, err: String) -> Result<BackupReport, String> {
    audit::emit(
        Level::Error,
        "backup_failed",
        json!({
            "result": "error",
            "kind": kind.as_str(),
            "error": err.clone(),
        }),
    );
    Err(err)
}

fn fail_restore(snapshot: &Path, err: String) -> Result<RestoreReport, String> {
    audit::emit(
        Level::Error,
        "restore_failed",
        json!({
            "result": "error",
            "snapshot": snapshot.display().to_string(),
            "error": err.clone(),
        }),
    );
    Err(err)
}

fn prune_expired(
    backup_dir: &Path,
    now_unix: i64,
    retention: u32,
    protect_id: &str,
) -> Vec<String> {
    let snapshots = match list_snapshots(backup_dir) {
        Ok(snapshots) => snapshots,
        Err(err) => {
            audit::emit(
                Level::Error,
                "backup_prune_failed",
                json!({
                    "result": "error",
                    "error": err,
                }),
            );
            return Vec::new();
        }
    };
    let plan = plan_retention(&snapshots, now_unix, retention);
    let mut removed = Vec::new();
    let mut errors = Vec::new();
    for id in &plan.prune {
        if id == protect_id || !is_safe_id(id) {
            continue;
        }
        let path = backup_dir.join(id);
        match fs::remove_dir_all(&path) {
            Ok(()) => removed.push(id.clone()),
            Err(err) => errors.push(format!("{id}: {err}")),
        }
    }
    removed.sort();
    if !errors.is_empty() {
        audit::emit(
            Level::Error,
            "backup_prune_failed",
            json!({
                "result": "error",
                "error": errors.join("; "),
                "removed": removed,
            }),
        );
    }
    removed
}

fn list_snapshots(backup_dir: &Path) -> Result<Vec<SnapshotInfo>, String> {
    let entries = fs::read_dir(backup_dir)
        .map_err(|err| format!("could not read backup dir {}: {err}", backup_dir.display()))?;
    let mut snapshots = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|err| format!("could not read backup entry: {err}"))?;
        let name = entry.file_name();
        let Some(id) = name.to_str() else {
            continue;
        };
        if !is_safe_id(id) {
            continue;
        }
        let file_type = entry
            .file_type()
            .map_err(|err| format!("could not stat backup {id}: {err}"))?;
        if file_type.is_symlink() || !file_type.is_dir() {
            continue;
        }
        let manifest_path = entry.path().join(MANIFEST_NAME);
        match read_manifest(&manifest_path) {
            Ok(manifest) => {
                let Some(kind) = BackupKind::parse(&manifest.kind) else {
                    log_unreadable(id, "unknown snapshot kind");
                    continue;
                };
                if manifest.schema != MANIFEST_SCHEMA {
                    log_unreadable(id, "unsupported manifest schema");
                    continue;
                }
                snapshots.push(SnapshotInfo {
                    id: id.to_owned(),
                    created_unix: manifest.created_unix,
                    kind,
                });
            }
            Err(err) => log_unreadable(id, &err),
        }
    }
    Ok(snapshots)
}

fn log_unreadable(id: &str, err: &str) {
    audit::emit(
        Level::Error,
        "backup_snapshot_unreadable",
        json!({
            "result": "error",
            "id": id,
            "error": err,
        }),
    );
}

struct CopiedWorld {
    files: Vec<ManifestFile>,
    dirs: Vec<String>,
}

fn copy_world(save_dir: &Path, world_out: &Path) -> Result<CopiedWorld, String> {
    let tree = read_tree(save_dir)?;
    fs::create_dir_all(world_out)
        .map_err(|err| format!("could not create {}: {err}", world_out.display()))?;
    for dir in &tree.dirs {
        let dest = world_out.join(relative_from_manifest(dir)?);
        fs::create_dir_all(&dest)
            .map_err(|err| format!("could not create {}: {err}", dest.display()))?;
    }
    let mut files = Vec::with_capacity(tree.files.len());
    for file in &tree.files {
        let dest = world_out.join(relative_from_manifest(&file.rel)?);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("could not create {}: {err}", parent.display()))?;
        }
        let (bytes, sha256) = copy_stable(&file.abs, &dest)?;
        files.push(ManifestFile {
            path: file.rel.clone(),
            sha256,
            bytes,
        });
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(CopiedWorld {
        files,
        dirs: tree.dirs,
    })
}

struct TreeFile {
    rel: String,
    abs: PathBuf,
}

struct Tree {
    files: Vec<TreeFile>,
    dirs: Vec<String>,
}

fn read_tree(root: &Path) -> Result<Tree, String> {
    let mut files = Vec::new();
    let mut dirs = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let entries =
            fs::read_dir(&dir).map_err(|err| format!("could not read {}: {err}", dir.display()))?;
        for entry in entries {
            let entry = entry.map_err(|err| format!("could not read directory entry: {err}"))?;
            let path = entry.path();
            let file_type = entry
                .file_type()
                .map_err(|err| format!("could not stat {}: {err}", path.display()))?;
            if file_type.is_symlink() {
                return Err(format!("refusing to back up symlink {}", path.display()));
            }
            let rel = path
                .strip_prefix(root)
                .map_err(|_| format!("path escaped save dir: {}", path.display()))?;
            let rel = to_manifest_path(rel)?;
            if file_type.is_dir() {
                dirs.push(rel);
                stack.push(path);
            } else if file_type.is_file() {
                files.push(TreeFile { rel, abs: path });
            } else {
                return Err(format!("unsupported file type at {}", path.display()));
            }
        }
    }
    dirs.sort();
    files.sort_by(|a, b| a.rel.cmp(&b.rel));
    Ok(Tree { files, dirs })
}

fn copy_stable(src: &Path, dest: &Path) -> Result<(u64, String), String> {
    let mut last_err = format!("file changed while copying {}", src.display());
    for _ in 0..COPY_ATTEMPTS {
        let bytes = fs::copy(src, dest).map_err(|err| {
            format!(
                "could not copy {} to {}: {err}",
                src.display(),
                dest.display()
            )
        })?;
        sync_file(dest)?;
        let src_hash = sha256_file(src)?;
        let dst_hash = sha256_file(dest)?;
        if src_hash == dst_hash {
            return Ok((bytes, dst_hash));
        }
        last_err = format!("file changed while copying {}", src.display());
    }
    let _ = fs::remove_file(dest);
    Err(last_err)
}

fn sync_file(path: &Path) -> Result<(), String> {
    // Windows rejects sync_all on a read-only handle (os error 5).
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .map_err(|err| format!("could not open {}: {err}", path.display()))?;
    file.sync_all()
        .map_err(|err| format!("could not sync {}: {err}", path.display()))
}

fn load_valid_snapshot(backup_dir: &Path, snapshot: &Path) -> Result<Manifest, String> {
    let backup_root = canonicalize_dir(backup_dir, "backup directory")?;
    let snapshot_meta = fs::symlink_metadata(snapshot)
        .map_err(|_| format!("snapshot path does not exist: {}", snapshot.display()))?;
    if snapshot_meta.file_type().is_symlink() {
        return Err(format!(
            "refusing symlink snapshot path: {}",
            snapshot.display()
        ));
    }
    if !snapshot_meta.is_dir() {
        return Err(format!(
            "snapshot path is not a directory: {}",
            snapshot.display()
        ));
    }
    let snapshot_root = fs::canonicalize(snapshot)
        .map_err(|err| format!("could not resolve snapshot path: {err}"))?;
    if snapshot_root.parent() != Some(backup_root.as_path()) {
        return Err("snapshot must be a direct child of the backup directory".to_owned());
    }
    let id = snapshot_root
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    if !is_safe_id(id) {
        return Err(format!("refusing snapshot id {id}"));
    }

    let manifest = read_manifest(&snapshot_root.join(MANIFEST_NAME))?;
    if manifest.schema != MANIFEST_SCHEMA {
        return Err(format!("unsupported manifest schema {}", manifest.schema));
    }
    if BackupKind::parse(&manifest.kind).is_none() {
        return Err(format!("unsupported snapshot kind {}", manifest.kind));
    }
    if manifest.world != Config::world_name() {
        return Err(format!(
            "snapshot world is {}, expected {}",
            manifest.world,
            Config::world_name()
        ));
    }
    verify_tree(&snapshot_root.join(WORLD_DIR_NAME), &manifest)?;
    Ok(manifest)
}

fn verify_tree(world_dir: &Path, manifest: &Manifest) -> Result<(), String> {
    if !world_dir.is_dir() {
        return Err("snapshot is missing the world directory".to_owned());
    }
    let tree = read_tree(world_dir)?;
    let expected_dirs: BTreeSet<&str> = manifest.dirs.iter().map(String::as_str).collect();
    let actual_dirs: BTreeSet<&str> = tree.dirs.iter().map(String::as_str).collect();
    if expected_dirs != actual_dirs {
        return Err("snapshot directory listing does not match the manifest".to_owned());
    }
    if tree.files.len() != manifest.files.len() {
        return Err("snapshot file listing does not match the manifest".to_owned());
    }
    let mut listed = BTreeSet::new();
    for file in &manifest.files {
        let rel = relative_from_manifest(&file.path)?;
        if !listed.insert(file.path.clone()) {
            return Err(format!("duplicate manifest path {}", file.path));
        }
        let abs = world_dir.join(&rel);
        let actual = tree
            .files
            .iter()
            .find(|item| item.rel == file.path)
            .ok_or_else(|| format!("manifest path is missing on disk: {}", file.path))?;
        let hash = sha256_file(&actual.abs)?;
        if hash != file.sha256 {
            return Err(format!("snapshot integrity check failed for {}", file.path));
        }
        let meta =
            fs::metadata(&abs).map_err(|err| format!("could not stat {}: {err}", file.path))?;
        if meta.len() != file.bytes {
            return Err(format!("snapshot size check failed for {}", file.path));
        }
    }
    for file in &tree.files {
        if !listed.contains(&file.rel) {
            return Err(format!("unexpected file in snapshot: {}", file.rel));
        }
    }
    Ok(())
}

fn swap_world(save_dir: &Path, snapshot: &Path, manifest: &Manifest) -> Result<usize, String> {
    if !save_dir.is_dir() {
        return Err(format!(
            "save dir is not a directory: {}",
            save_dir.display()
        ));
    }
    let parent = save_dir
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or_else(|| format!("save dir has no parent: {}", save_dir.display()))?;
    let name = save_dir
        .file_name()
        .ok_or_else(|| format!("save dir has no name: {}", save_dir.display()))?;
    let staging = parent.join(format!(".{}.restore-staging", name.to_string_lossy()));
    let displaced = parent.join(format!(".{}.restore-displaced", name.to_string_lossy()));
    if displaced.exists() {
        return Err(format!(
            "refusing to restore while {} exists from an interrupted restore",
            displaced.display()
        ));
    }
    if staging.exists() {
        fs::remove_dir_all(&staging).map_err(|err| {
            format!(
                "could not clear restore staging {}: {err}",
                staging.display()
            )
        })?;
    }

    let snapshot_root = fs::canonicalize(snapshot)
        .map_err(|err| format!("could not resolve snapshot path: {err}"))?;
    if let Err(err) = stage_world(&snapshot_root.join(WORLD_DIR_NAME), &staging, manifest) {
        let _ = fs::remove_dir_all(&staging);
        return Err(err);
    }

    if let Err(err) = fs::rename(save_dir, &displaced) {
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("could not move live world aside: {err}"));
    }
    if let Err(err) = fs::rename(&staging, save_dir) {
        let rollback = fs::rename(&displaced, save_dir);
        let _ = fs::remove_dir_all(&staging);
        return match rollback {
            Ok(()) => Err(format!(
                "restore swap failed ({err}); live world rolled back"
            )),
            Err(rollback_err) => Err(format!(
                "restore swap failed ({err}) and rollback failed ({rollback_err}); displaced world is at {}",
                displaced.display()
            )),
        };
    }
    if let Err(err) = fs::remove_dir_all(&displaced) {
        audit::emit(
            Level::Error,
            "restore_cleanup_failed",
            json!({
                "result": "error",
                "path": displaced.display().to_string(),
                "error": err.to_string(),
            }),
        );
    }
    Ok(manifest.files.len())
}

fn stage_world(world_dir: &Path, staging: &Path, manifest: &Manifest) -> Result<(), String> {
    fs::create_dir_all(staging)
        .map_err(|err| format!("could not create {}: {err}", staging.display()))?;
    for dir in &manifest.dirs {
        let dest = staging.join(relative_from_manifest(dir)?);
        fs::create_dir_all(&dest)
            .map_err(|err| format!("could not create {}: {err}", dest.display()))?;
    }
    for file in &manifest.files {
        let rel = relative_from_manifest(&file.path)?;
        let src = world_dir.join(&rel);
        let dest = staging.join(&rel);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|err| format!("could not create {}: {err}", parent.display()))?;
        }
        fs::copy(&src, &dest).map_err(|err| {
            format!(
                "could not stage {} to {}: {err}",
                src.display(),
                dest.display()
            )
        })?;
        let hash = sha256_file(&dest)?;
        if hash != file.sha256 {
            return Err(format!(
                "staged copy failed integrity check for {}",
                file.path
            ));
        }
    }
    Ok(())
}

#[derive(Debug, Serialize, Deserialize)]
struct Manifest {
    schema: u32,
    kind: String,
    world: String,
    created_unix: i64,
    created_at: String,
    files: Vec<ManifestFile>,
    dirs: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ManifestFile {
    path: String,
    sha256: String,
    bytes: u64,
}

fn write_manifest(path: &Path, manifest: &Manifest) -> Result<(), String> {
    let body = serde_json::to_vec_pretty(manifest)
        .map_err(|err| format!("could not encode manifest: {err}"))?;
    let partial = path.with_file_name(".manifest.json.partial");
    {
        let mut file = File::create(&partial)
            .map_err(|err| format!("could not write {}: {err}", partial.display()))?;
        file.write_all(&body)
            .map_err(|err| format!("could not write {}: {err}", partial.display()))?;
        file.sync_all()
            .map_err(|err| format!("could not sync {}: {err}", partial.display()))?;
    }
    fs::rename(&partial, path)
        .map_err(|err| format!("could not publish manifest {}: {err}", path.display()))
}

fn read_manifest(path: &Path) -> Result<Manifest, String> {
    let file = File::open(path)
        .map_err(|err| format!("could not open manifest {}: {err}", path.display()))?;
    serde_json::from_reader(file)
        .map_err(|err| format!("could not parse manifest {}: {err}", path.display()))
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file =
        File::open(path).map_err(|err| format!("could not hash {}: {err}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let read = file
            .read(&mut buf)
            .map_err(|err| format!("could not hash {}: {err}", path.display()))?;
        if read == 0 {
            break;
        }
        hasher.update(&buf[..read]);
    }
    Ok(hex_encode(&hasher.finalize()))
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(HEX[usize::from(byte >> 4)] as char);
        out.push(HEX[usize::from(byte & 0x0f)] as char);
    }
    out
}

fn relative_from_manifest(path: &str) -> Result<PathBuf, String> {
    if path.is_empty()
        || path.starts_with('/')
        || path.starts_with('\\')
        || path.contains(':')
        || path.contains('\\')
    {
        return Err(format!("unsafe manifest path: {path}"));
    }
    let mut out = PathBuf::new();
    for part in path.split('/') {
        if part.is_empty() || part == "." || part == ".." {
            return Err(format!("unsafe manifest path: {path}"));
        }
        out.push(part);
    }
    Ok(out)
}

fn to_manifest_path(rel: &Path) -> Result<String, String> {
    let mut parts = Vec::new();
    for component in rel.components() {
        match component {
            Component::Normal(part) => parts.push(part.to_string_lossy().into_owned()),
            _ => return Err(format!("unsafe relative path {}", rel.display())),
        }
    }
    Ok(parts.join("/"))
}

fn is_safe_id(id: &str) -> bool {
    !id.is_empty()
        && !id.starts_with('.')
        && id
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '-' | '+' | '_'))
}

fn created_at(now_unix: i64) -> String {
    match u128::try_from(now_unix) {
        Ok(secs) => crate::audit::format_hkt_ms(secs.saturating_mul(1000)),
        Err(_) => "1970-01-01T08:00:00.000+08:00".to_owned(),
    }
}

fn compact_stamp(now_unix: i64) -> Result<String, String> {
    let pretty = created_at(now_unix);
    if pretty.len() != 29 || !pretty.ends_with("+08:00") {
        return Err("could not format backup timestamp".to_owned());
    }
    let year = &pretty[0..4];
    let month = &pretty[5..7];
    let day = &pretty[8..10];
    let hour = &pretty[11..13];
    let minute = &pretty[14..16];
    let second = &pretty[17..19];
    Ok(format!("{year}{month}{day}T{hour}{minute}{second}+0800"))
}

fn default_backup_dir(data_dir: &Path) -> PathBuf {
    match data_dir.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join("backups").join("daily"),
        _ => PathBuf::from("backups").join("daily"),
    }
}

fn ensure_separated(save_dir: &Path, backup_dir: &Path) -> Result<(), String> {
    let save = logical_path(save_dir);
    let backup = logical_path(backup_dir);
    if save == backup || logical_nested(&save, &backup) || logical_nested(&backup, &save) {
        return Err("backup directory must not overlap the world save directory".to_owned());
    }
    if save_dir.exists() && backup_dir.exists() {
        if let (Ok(save_real), Ok(backup_real)) =
            (save_dir.canonicalize(), backup_dir.canonicalize())
        {
            if save_real == backup_real
                || save_real.starts_with(&backup_real)
                || backup_real.starts_with(&save_real)
            {
                return Err("backup directory must not overlap the world save directory".to_owned());
            }
        }
    }
    Ok(())
}

fn logical_path(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    out
}

fn logical_nested(child: &Path, parent: &Path) -> bool {
    child.starts_with(parent) && child != parent
}

fn env_nonempty(key: &str) -> Option<String> {
    match std::env::var(key) {
        Ok(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_owned())
            }
        }
        Err(_) => None,
    }
}

fn canonicalize_dir(path: &Path, what: &str) -> Result<PathBuf, String> {
    let meta = fs::symlink_metadata(path)
        .map_err(|_| format!("{what} does not exist: {}", path.display()))?;
    if meta.file_type().is_symlink() {
        return Err(format!("refusing symlink {what}: {}", path.display()));
    }
    if !meta.is_dir() {
        return Err(format!("{what} is not a directory: {}", path.display()));
    }
    fs::canonicalize(path).map_err(|err| format!("could not resolve {what}: {err}"))
}

struct DirLock {
    path: PathBuf,
}

impl DirLock {
    fn acquire(backup_dir: &Path) -> Result<Self, String> {
        Self::try_acquire(backup_dir, true)
    }

    fn try_acquire(backup_dir: &Path, steal_stale: bool) -> Result<Self, String> {
        fs::create_dir_all(backup_dir).map_err(|err| {
            format!(
                "could not create backup dir {}: {err}",
                backup_dir.display()
            )
        })?;
        let path = backup_dir.join(LOCK_NAME);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                let _ = writeln!(file, "lc-voxel-backup");
                let _ = file.sync_all();
                Ok(Self { path })
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => {
                if steal_stale && lock_is_stale(&path) {
                    let _ = fs::remove_file(&path);
                    return Self::try_acquire(backup_dir, false);
                }
                Err("backup already in progress".to_owned())
            }
            Err(err) => Err(format!("could not lock backup dir: {err}")),
        }
    }
}

impl Drop for DirLock {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

fn lock_is_stale(path: &Path) -> bool {
    fs::metadata(path)
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|modified| modified.elapsed().ok())
        .is_some_and(|age| age > STALE_LOCK)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Mutex, OnceLock};

    fn env_lock() -> &'static Mutex<()> {
        static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
        LOCK.get_or_init(|| Mutex::new(()))
    }

    fn clear_backup_env() {
        for key in [
            "VOXEL_BACKUP_ENABLED",
            "VOXEL_BACKUP_DIR",
            "VOXEL_BACKUP_RETENTION",
            "VOXEL_BACKUP_INTERVAL_SECS",
            "VOXEL_BACKUP_HOUR",
        ] {
            std::env::remove_var(key);
        }
    }

    fn daily(id: &str, created_unix: i64) -> SnapshotInfo {
        SnapshotInfo {
            id: id.to_owned(),
            created_unix,
            kind: BackupKind::Daily,
        }
    }

    #[test]
    fn retention_keeps_seven_recent_and_anchor_days() {
        let now = 1_800_000_000;
        let ages = [0, 1, 2, 3, 4, 5, 6, 8, 10, 14, 16, 21, 25, 30, 40];
        let snapshots: Vec<SnapshotInfo> = ages
            .iter()
            .map(|age| daily(&format!("d{age}"), now - age * DAY_SECS))
            .chain(std::iter::once(SnapshotInfo {
                id: "safety".to_owned(),
                created_unix: now - 100 * DAY_SECS,
                kind: BackupKind::PreRestore,
            }))
            .collect();
        let plan = plan_retention(&snapshots, now, 7);
        let prune: BTreeSet<_> = ["d8", "d10", "d16", "d25", "d40"]
            .into_iter()
            .map(str::to_owned)
            .collect();
        assert_eq!(plan.prune, prune);
        assert!(!plan.prune.contains("safety"));
        assert!(plan.keep.contains("d0"));
        assert!(plan.keep.contains("d6"));
        assert!(plan.keep.contains("d14"));
        assert!(plan.keep.contains("d21"));
        assert!(plan.keep.contains("d30"));
        assert!(!plan.keep.contains("safety"));
    }

    #[test]
    fn retention_anchor_uses_newest_snapshot_at_least_that_old() {
        let now = 1_800_000_000;
        let snapshots = vec![
            daily("newest", now),
            daily("age40", now - 40 * DAY_SECS),
            daily("age45", now - 45 * DAY_SECS),
        ];
        let plan = plan_retention(&snapshots, now, 1);
        assert!(plan.keep.contains("newest"));
        assert!(plan.keep.contains("age40"));
        assert!(plan.prune.contains("age45"));
    }

    #[test]
    fn daily_clock_is_0300_hong_kong() {
        assert_eq!(seconds_until_daily(0, 3), 19 * 3600);
        let at_0300 = -5 * 3600;
        assert_eq!(seconds_until_daily(at_0300, 3), DAY_SECS);
        assert_eq!(seconds_until_daily(at_0300 - 1, 3), 1);
        assert_eq!(
            snapshot_id(BackupKind::Daily, 0).unwrap(),
            "19700101T080000+0800"
        );
        assert_eq!(
            snapshot_id(BackupKind::PreRestore, 0).unwrap(),
            "pre-restore-19700101T080000+0800"
        );
    }

    #[test]
    fn interval_overrides_daily_clock() {
        let settings = BackupSettings {
            enabled: true,
            save_dir: PathBuf::from("save"),
            backup_dir: PathBuf::from("backups"),
            retention: 7,
            interval: Some(Duration::from_secs(15)),
            hour_hkt: 3,
        };
        assert_eq!(settings.delay_until_next(0), Duration::from_secs(15));
        assert_eq!(settings.schedule_label(), "interval:15s");
    }

    #[test]
    fn settings_read_schedule_and_retention() {
        let _guard = env_lock().lock().unwrap();
        clear_backup_env();
        let data = PathBuf::from("./data/worlds");
        let settings = BackupSettings::from_env(&data).expect("defaults");
        assert!(settings.enabled);
        assert_eq!(settings.retention, 7);
        assert_eq!(settings.hour_hkt, 3);
        assert!(settings.interval.is_none());
        assert_eq!(settings.save_dir, data.join("lc-mvp"));
        assert_eq!(settings.backup_dir, PathBuf::from("./data/backups/daily"));
        assert_eq!(settings.schedule_label(), "daily:03:00+08:00");
        assert_eq!(settings.delay_until_next(0), Duration::from_secs(19 * 3600));

        std::env::set_var("VOXEL_BACKUP_ENABLED", "0");
        std::env::set_var("VOXEL_BACKUP_RETENTION", "4");
        std::env::set_var("VOXEL_BACKUP_INTERVAL_SECS", "120");
        std::env::set_var("VOXEL_BACKUP_HOUR", "5");
        std::env::set_var("VOXEL_BACKUP_DIR", "D:/voxel-backups");
        let settings = BackupSettings::from_env(&data).expect("overrides");
        assert!(!settings.enabled);
        assert_eq!(settings.retention, 4);
        assert_eq!(settings.interval, Some(Duration::from_secs(120)));
        assert_eq!(settings.hour_hkt, 5);
        assert_eq!(settings.backup_dir, PathBuf::from("D:/voxel-backups"));

        std::env::set_var("VOXEL_BACKUP_RETENTION", "0");
        let err = BackupSettings::from_env(&data).expect_err("zero retention");
        assert!(err.contains("VOXEL_BACKUP_RETENTION"), "{err}");
        clear_backup_env();
    }

    #[test]
    fn unsafe_manifest_paths_are_rejected() {
        assert!(relative_from_manifest("../owners/0_0.bin").is_err());
        assert!(relative_from_manifest("/etc/passwd").is_err());
        assert!(relative_from_manifest("owners/../../secret").is_err());
        assert_eq!(
            relative_from_manifest("owners/0_0.bin").unwrap(),
            PathBuf::from("owners").join("0_0.bin")
        );
    }

    #[test]
    fn backup_logs_are_single_line_json() {
        let root = std::env::temp_dir().join(format!(
            "lc-bak-log-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let save = root.join("worlds").join("lc-mvp");
        let backups = root.join("backups");
        fs::create_dir_all(save.join("owners")).unwrap();
        fs::write(save.join("terrain.bin"), b"terrain").unwrap();
        fs::write(save.join("owners").join("0_0.bin"), b"owner").unwrap();

        crate::audit::start_capture();
        let report = create_backup(&BackupRequest {
            save_dir: &save,
            backup_dir: &backups,
            kind: BackupKind::Daily,
            now_unix: 1_700_000_000,
            retention: 7,
        })
        .expect("backup");
        let lines = crate::audit::take_capture();
        let line = lines
            .iter()
            .find(|line| line.contains("backup_succeeded"))
            .expect("success log");
        assert!(!line.contains('\n'));
        let value: serde_json::Value = serde_json::from_str(line).unwrap();
        assert_eq!(value["event"], "backup_succeeded");
        assert_eq!(value["result"], "ok");
        assert_eq!(value["kind"], "daily");
        assert_eq!(value["files"], 2);
        assert_eq!(value["world"], "lc-mvp");
        assert!(value["ts"].as_str().unwrap().ends_with("+08:00"));
        assert!(!line.contains("eyJ"));
        assert!(!line.contains("ticket"));
        let copied = fs::read(
            report
                .path
                .join(WORLD_DIR_NAME)
                .join("owners")
                .join("0_0.bin"),
        )
        .unwrap();
        assert_eq!(copied, b"owner");

        crate::audit::start_capture();
        let missing = root.join("missing-save");
        let err = create_backup(&BackupRequest {
            save_dir: &missing,
            backup_dir: &backups,
            kind: BackupKind::Daily,
            now_unix: 1_700_000_100,
            retention: 7,
        })
        .expect_err("missing save");
        assert!(err.contains("save dir"), "{err}");
        let lines = crate::audit::take_capture();
        let line = lines
            .iter()
            .find(|line| line.contains("backup_failed"))
            .expect("failure log");
        let value: serde_json::Value = serde_json::from_str(line).unwrap();
        assert_eq!(value["event"], "backup_failed");
        assert_eq!(value["result"], "error");
        assert!(value["ts"].as_str().unwrap().ends_with("+08:00"));
        assert!(!line.contains('\n'));
        let _ = fs::remove_dir_all(&root);
    }
}

#[cfg(test)]
#[path = "backup_workflow_tests.rs"]
mod workflow_tests;
