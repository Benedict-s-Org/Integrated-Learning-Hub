mod audit;
mod auth;
mod backup;
mod blocks;
mod chat;
mod commands;
mod config;
mod guard;
mod messages;
mod ownership;
mod world;
mod zones;

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use actix_cors::Cors;
use actix_web::http::header;
use actix_web::App;
use auth::{make_ticket_authenticator, JTI_SWEEP_INTERVAL};
use backup::BackupSettings;
use blocks::setup_registry;
use config::{log_anon_warning, Config};
use log::info;
use voxelize::{permissive_session_auth, Server, Voxelize};
use world::setup_lc_mvp_world;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    if let Some(code) = cli_from_args() {
        std::process::exit(code);
    }

    let config = match Config::from_env() {
        Ok(cfg) => cfg,
        Err(message) => {
            eprintln!("lc-voxel-server: {message}");
            std::process::exit(1);
        }
    };

    let backup_settings = match BackupSettings::from_env(&config.data_dir) {
        Ok(settings) => settings,
        Err(message) => {
            eprintln!("lc-voxel-server: {message}");
            std::process::exit(1);
        }
    };

    if config.allow_anon {
        // Banner before logger init so it always shows on stderr.
        log_anon_warning(&config.addr);
    }

    let ticket_auth = match make_ticket_authenticator(&config) {
        Ok(auth) => auth,
        Err(message) => {
            eprintln!("lc-voxel-server: {message}");
            std::process::exit(1);
        }
    };

    let jti_cache = ticket_auth.jti_cache();
    actix_web::rt::spawn(async move {
        loop {
            actix_web::rt::time::sleep(JTI_SWEEP_INTERVAL).await;
            jti_cache.sweep();
        }
    });

    spawn_backup_scheduler(backup_settings);

    let allow_anon = ticket_auth.allow_anon();
    let auth_for_ws = ticket_auth.clone();
    let session_authenticator = Arc::new(move |query: &hashbrown::HashMap<String, String>| {
        let ticket = query.get("ticket").map(String::as_str);
        let has_ticket = ticket.map(|t| !t.trim().is_empty()).unwrap_or(false);
        if allow_anon && !has_ticket {
            // Debug-only anonymous path (config refuses this in release).
            return permissive_session_auth(query);
        }
        // Ticket path: server-chosen id (`u_<sub>`); client_id is ignored.
        // Upstream replaces an existing same-id socket on world join and
        // logs `session_replaced` (Phase 2 §2.3 approach a).
        auth_for_ws.authenticate(ticket)
    });

    let registry = setup_registry();
    let save_dir = config.save_dir();
    std::fs::create_dir_all(&save_dir)?;

    let mut builder = Server::new()
        .addr(&config.addr)
        .port(config.port)
        .secret(&config.join_secret)
        .registry(&registry)
        .session_authenticator(session_authenticator);

    if let Some(transport_secret) = &config.transport_secret {
        builder = builder.transport_secret(transport_secret);
    }

    let mut server = builder.build();

    server
        .add_world(setup_lc_mvp_world(&registry, &save_dir))
        .expect("Could not create lc-mvp world");

    info!(
        "lc-voxel-server listening on http://{}:{} (world={}, save_dir={}, {})",
        config.addr,
        config.port,
        Config::world_name(),
        save_dir.display(),
        config.security_summary()
    );
    eprintln!("lc-voxel-server security: {}", config.security_summary());

    let origins = config.allowed_origins.clone();
    Voxelize::run_with(server, move |voxelize| {
        let cors = build_cors(&origins);
        App::new().wrap(cors).configure(voxelize.configure())
    })
    .await
}

/// Offline ops: `--backup-now` and `--restore <snapshot>` (also used by
/// `scripts/voxel-restore.sh` and `scripts/voxel-deploy-check.mjs`).
fn cli_from_args() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.as_slice() {
        [flag] if flag == "--backup-now" => Some(run_backup_now()),
        [flag, ..] if flag == "--backup-now" => {
            eprintln!("usage: lc-voxel-server --backup-now");
            Some(2)
        }
        [flag, path] if flag == "--restore" && !path.is_empty() && !path.starts_with('-') => {
            Some(run_restore(Path::new(path)))
        }
        [flag, ..] if flag == "--restore" => {
            eprintln!(
                "usage: lc-voxel-server --restore <snapshot-dir>\n\
                 A pre-restore safety backup is mandatory; this command cannot skip it."
            );
            Some(2)
        }
        _ => None,
    }
}

fn run_backup_now() -> i32 {
    let data_dir = match std::env::var("VOXEL_DATA_DIR") {
        Ok(raw) if !raw.trim().is_empty() => std::path::PathBuf::from(raw.trim()),
        _ => std::path::PathBuf::from("./data/worlds"),
    };
    let settings = match BackupSettings::from_env(&data_dir) {
        Ok(settings) => settings,
        Err(err) => {
            eprintln!("backup-now failed: {err}");
            return 1;
        }
    };
    match backup::create_scheduled_backup(&settings) {
        Ok(report) => {
            println!(
                "Backup {} written to {} (files: {}, bytes: {}).",
                report.id,
                report.path.display(),
                report.file_count,
                report.bytes
            );
            0
        }
        Err(err) => {
            eprintln!("backup-now failed: {err}");
            1
        }
    }
}

fn run_restore(snapshot: &Path) -> i32 {
    match backup::restore_cli(snapshot) {
        Ok(report) => {
            println!(
                "Restored {} files from {} (safety backup: {}).",
                report.file_count,
                report.snapshot.display(),
                report.safety_backup.display()
            );
            0
        }
        Err(err) => {
            eprintln!("restore failed: {err}");
            1
        }
    }
}

fn spawn_backup_scheduler(settings: BackupSettings) {
    if !settings.enabled {
        info!("voxel backup scheduler disabled");
        return;
    }
    info!(
        "voxel backup scheduler started dir={} retention={} schedule={}",
        settings.backup_dir.display(),
        settings.retention,
        settings.schedule_label()
    );
    let clock_schedule = settings.interval.is_none();
    actix_web::rt::spawn(async move {
        loop {
            let delay = settings.delay_until_next(backup::unix_now());
            if !delay.is_zero() {
                actix_web::rt::time::sleep(delay).await;
            }
            let job = settings.clone();
            let joined =
                actix_web::rt::task::spawn_blocking(move || backup::create_scheduled_backup(&job))
                    .await;
            match joined {
                Ok(Ok(_)) | Ok(Err(_)) => {}
                Err(err) => log::error!("voxel backup task stopped: {err}"),
            }
            if clock_schedule {
                actix_web::rt::time::sleep(Duration::from_secs(1)).await;
            }
        }
    });
}

fn build_cors(origins: &[String]) -> Cors {
    if origins.is_empty() {
        // Debug / anon: rely on Caddy when present; allow local probes.
        return Cors::permissive();
    }

    let mut cors = Cors::default()
        .allowed_methods(vec!["GET", "POST", "OPTIONS"])
        .allowed_headers(vec![
            header::AUTHORIZATION,
            header::ACCEPT,
            header::CONTENT_TYPE,
            header::ORIGIN,
        ])
        .supports_credentials()
        .max_age(3600);

    for origin in origins {
        cors = cors.allowed_origin(origin.as_str());
    }
    cors
}
