//! Filesystem workflow for daily backups and backup-before-restore.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use super::{create_backup, restore_snapshot, snapshot_id, BackupKind, BackupRequest};

const DAY: i64 = 86_400;

struct TempDir(PathBuf);

impl TempDir {
    fn new(label: &str) -> Self {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir().join(format!("lc-bak-{label}-{nanos}"));
        fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn write_world(save: &Path, terrain: &[u8], owner: &[u8]) {
    fs::create_dir_all(save.join("owners")).unwrap();
    fs::write(save.join("terrain.bin"), terrain).unwrap();
    fs::write(save.join("owners").join("0_0.bin"), owner).unwrap();
}

fn snapshot_names(backup_dir: &Path) -> BTreeSet<String> {
    fs::read_dir(backup_dir)
        .unwrap()
        .map(|entry| entry.unwrap())
        .filter(|entry| entry.path().is_dir())
        .map(|entry| entry.file_name().into_string().unwrap())
        .filter(|name| !name.starts_with('.'))
        .collect()
}

#[test]
fn backup_copies_world_and_owners_into_a_timestamped_dir() {
    let root = TempDir::new("create");
    let save = root.path().join("worlds").join("lc-mvp");
    let backups = root.path().join("backups");
    write_world(&save, b"terrain-v1", b"owner-v1");
    fs::create_dir_all(save.join("chunks")).unwrap();
    fs::write(save.join("chunks").join("0_0.dat"), b"chunk").unwrap();

    let now = 1_700_000_000;
    let report = create_backup(&BackupRequest {
        save_dir: &save,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: now,
        retention: 7,
    })
    .unwrap();

    assert_eq!(report.id, snapshot_id(BackupKind::Daily, now).unwrap());
    assert_eq!(report.file_count, 3);
    let world = report.path.join("world");
    assert_eq!(fs::read(world.join("terrain.bin")).unwrap(), b"terrain-v1");
    assert_eq!(
        fs::read(world.join("owners").join("0_0.bin")).unwrap(),
        b"owner-v1"
    );
    assert_eq!(
        fs::read(world.join("chunks").join("0_0.dat")).unwrap(),
        b"chunk"
    );
    assert!(report.path.join("manifest.json").is_file());
    assert!(!backups.join(format!(".{}.partial", report.id)).exists());
}

#[test]
fn retention_prunes_old_dailies_and_a_failed_backup_does_not() {
    let root = TempDir::new("prune");
    let save = root.path().join("worlds").join("lc-mvp");
    let backups = root.path().join("backups");
    write_world(&save, b"terrain", b"owner");

    let final_now = 1_800_000_000_i64;
    let mut planted = BTreeSet::new();
    for days_ago in [40_i64, 30, 21, 14, 8, 2, 1] {
        let report = create_backup(&BackupRequest {
            save_dir: &save,
            backup_dir: &backups,
            kind: BackupKind::Daily,
            now_unix: final_now - days_ago * DAY,
            retention: 100,
        })
        .unwrap();
        planted.insert((days_ago, report.id));
    }
    let id = |days: i64| {
        planted
            .iter()
            .find(|(age, _)| *age == days)
            .unwrap()
            .1
            .clone()
    };

    let newest = create_backup(&BackupRequest {
        save_dir: &save,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: final_now,
        retention: 2,
    })
    .unwrap();
    let names = snapshot_names(&backups);
    assert!(names.contains(&newest.id));
    assert!(names.contains(&id(1)));
    assert!(names.contains(&id(14)));
    assert!(names.contains(&id(21)));
    assert!(names.contains(&id(30)));
    assert!(!names.contains(&id(2)));
    assert!(!names.contains(&id(8)));
    assert!(!names.contains(&id(40)));
    assert_eq!(names.len(), 5);

    let before_failure = snapshot_names(&backups);
    let err = create_backup(&BackupRequest {
        save_dir: &save,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: final_now,
        retention: 1,
    })
    .unwrap_err();
    assert!(err.contains("already exists"), "{err}");
    assert_eq!(snapshot_names(&backups), before_failure);

    let missing = root.path().join("missing-save");
    let err = create_backup(&BackupRequest {
        save_dir: &missing,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: final_now + DAY,
        retention: 1,
    })
    .unwrap_err();
    assert!(err.contains("save dir"), "{err}");
    assert_eq!(snapshot_names(&backups), before_failure);
}

#[test]
fn restore_requires_a_pre_restore_backup_then_replaces_world_and_owners() {
    let root = TempDir::new("restore");
    let save = root.path().join("worlds").join("lc-mvp");
    let backups = root.path().join("backups");
    write_world(&save, b"terrain-v1", b"owner-v1");

    let snapshot_at = 1_700_000_000;
    let snapshot = create_backup(&BackupRequest {
        save_dir: &save,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: snapshot_at,
        retention: 7,
    })
    .unwrap();

    write_world(&save, b"terrain-v2", b"owner-v2");
    fs::write(save.join("extra.bin"), b"only-v2").unwrap();

    let restore_at = snapshot_at + 100;
    let blocked = backups.join(snapshot_id(BackupKind::PreRestore, restore_at).unwrap());
    fs::write(&blocked, b"not-a-directory").unwrap();
    let err = restore_snapshot(&save, &backups, &snapshot.path, restore_at).unwrap_err();
    assert!(err.contains("pre-restore"), "{err}");
    assert_eq!(fs::read(save.join("terrain.bin")).unwrap(), b"terrain-v2");
    assert_eq!(
        fs::read(save.join("owners").join("0_0.bin")).unwrap(),
        b"owner-v2"
    );
    assert_eq!(fs::read(save.join("extra.bin")).unwrap(), b"only-v2");

    fs::remove_file(&blocked).unwrap();
    let outside = root.path().join("outside-snapshot");
    fs::create_dir_all(&outside).unwrap();
    let err = restore_snapshot(&save, &backups, &outside, restore_at).unwrap_err();
    assert!(
        err.contains("direct child") || err.contains("snapshot"),
        "{err}"
    );
    assert_eq!(fs::read(save.join("terrain.bin")).unwrap(), b"terrain-v2");
    assert!(!backups
        .join(snapshot_id(BackupKind::PreRestore, restore_at).unwrap())
        .exists());

    let terrain = snapshot.path.join("world").join("terrain.bin");
    let original = fs::read(&terrain).unwrap();
    fs::write(&terrain, b"tampered").unwrap();
    let err = restore_snapshot(&save, &backups, &snapshot.path, restore_at).unwrap_err();
    assert!(err.contains("integrity"), "{err}");
    assert_eq!(fs::read(save.join("terrain.bin")).unwrap(), b"terrain-v2");
    fs::write(&terrain, original).unwrap();

    let report = restore_snapshot(&save, &backups, &snapshot.path, restore_at).unwrap();
    assert_eq!(fs::read(save.join("terrain.bin")).unwrap(), b"terrain-v1");
    assert_eq!(
        fs::read(save.join("owners").join("0_0.bin")).unwrap(),
        b"owner-v1"
    );
    assert!(!save.join("extra.bin").exists());
    assert_eq!(
        fs::read(report.safety_backup.join("world").join("terrain.bin")).unwrap(),
        b"terrain-v2"
    );
    assert_eq!(
        fs::read(
            report
                .safety_backup
                .join("world")
                .join("owners")
                .join("0_0.bin")
        )
        .unwrap(),
        b"owner-v2"
    );
    assert!(report
        .safety_backup
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with("pre-restore-"));

    let later = create_backup(&BackupRequest {
        save_dir: &save,
        backup_dir: &backups,
        kind: BackupKind::Daily,
        now_unix: restore_at + DAY,
        retention: 1,
    })
    .unwrap();
    let names = snapshot_names(&backups);
    assert!(names.contains(&later.id));
    assert!(names.contains(
        &report
            .safety_backup
            .file_name()
            .unwrap()
            .to_string_lossy()
            .into_owned()
    ));
}
