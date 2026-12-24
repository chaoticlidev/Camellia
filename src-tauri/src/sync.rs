/**
 * Camellia backup export/import (Phase 11, Tier 2 sync).
 *
 * Export produces a versioned `.zip` under `data/backups/` containing:
 *  - `camellia.db`          (consistent snapshot via VACUUM INTO)
 *  - `manifest.json`        (app, version, export time, file inventory)
 *  - `journals/` tree       (Markdown mirrors + recorded audio)
 *
 * Import validates the manifest, extracts journal files with path
 * traversal guards, swaps the database file (closing the live
 * connection first, clearing stale WAL sidecars), and reopens it.
 *
 * Tier 3 (user-managed cloud folder) is supported by pointing
 * `CAMELLIA_DATA_DIR` at the synced folder — see docs/SYNC_SETUP.md.
 * Tier 4 (E2E encrypted sync) is a documented future stretch, not
 * implemented here.
 */
use std::io::{Cursor, Read, Write};
use std::path::{Component, Path, PathBuf};
use tauri::{AppHandle, State};

use crate::db::{resolve_data_dir, DbState};

const MANIFEST_NAME: &str = "manifest.json";
const DB_ENTRY_NAME: &str = "camellia.db";

/// YYYYMMDD-HHMMSS (UTC) from seconds since epoch (civil-from-days).
fn timestamp_name(epoch_secs: i64) -> String {
    let days = epoch_secs.div_euclid(86_400);
    let secs_of_day = epoch_secs.rem_euclid(86_400);
    let (hour, minute, second) = (
        secs_of_day / 3600,
        (secs_of_day % 3600) / 60,
        secs_of_day % 60,
    );
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { y + 1 } else { y };
    format!("{year:04}{month:02}{day:02}-{hour:02}{minute:02}{second:02}")
}

fn epoch_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Collect relative file paths under `base` (recursive, files only).
fn collect_files(base: &Path, prefix: &str, out: &mut Vec<(PathBuf, String)>) {
    let Ok(entries) = std::fs::read_dir(base) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let rel = format!("{prefix}{name}");
        if path.is_dir() {
            collect_files(&path, &format!("{rel}/"), out);
        } else {
            out.push((path, rel));
        }
    }
}

/// Export a complete, versioned backup zip. Returns the zip path.
/// When `passphrase` is non-empty the zip is age-encrypted and the
/// returned path ends in `.zip.age` instead (plain zip is removed).
#[tauri::command]
pub async fn export_backup_zip(
    app: AppHandle,
    state: State<'_, DbState>,
    passphrase: Option<String>,
) -> Result<String, String> {
    let data_dir = resolve_data_dir(&app);
    let backups_dir = data_dir.join("backups");
    std::fs::create_dir_all(&backups_dir).map_err(|e| format!("create backups dir: {e}"))?;

    let stamp = timestamp_name(epoch_secs());
    let tmp_db = backups_dir.join(format!(".export-{stamp}.db"));
    {
        let conn = state.conn.lock().map_err(|e| format!("lock db: {e}"))?;
        let _guard = crate::db::PrivilegedSqlGuard::new();
        conn.execute("VACUUM INTO ?1", rusqlite::params![tmp_db.to_string_lossy().as_ref()])
            .map_err(|e| format!("vacuum into backup snapshot: {e}"))?;
    }

    let zip_path = backups_dir.join(format!("camellia-backup-{stamp}.zip"));
    let journal_files = {
        let mut files = Vec::new();
        collect_files(&data_dir.join("journals"), "journals/", &mut files);
        files
    };
    let file_inventory: Vec<String> = std::iter::once(DB_ENTRY_NAME.to_string())
        .chain(journal_files.iter().map(|(_, rel)| rel.clone()))
        .collect();

    let manifest = serde_json::json!({
        "app": "Camellia",
        "version": env!("CARGO_PKG_VERSION"),
        "exported_at_epoch": epoch_secs(),
        "files": file_inventory,
    })
    .to_string();

    let zip_path_for_task = zip_path.clone();
    let tmp_db_for_task = tmp_db.clone();
    let result = tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let file = std::fs::File::create(&zip_path_for_task)
            .map_err(|e| format!("create backup zip: {e}"))?;
        let mut writer = zip::ZipWriter::new(file);
        let options: zip::write::SimpleFileOptions = zip::write::SimpleFileOptions::default();
        writer
            .start_file(DB_ENTRY_NAME, options)
            .map_err(|e| format!("zip db entry: {e}"))?;
        let db_bytes =
            std::fs::read(&tmp_db_for_task).map_err(|e| format!("read backup snapshot: {e}"))?;
        writer
            .write_all(&db_bytes)
            .map_err(|e| format!("write db entry: {e}"))?;
        writer
            .start_file(MANIFEST_NAME, options)
            .map_err(|e| format!("zip manifest entry: {e}"))?;
        writer
            .write_all(manifest.as_bytes())
            .map_err(|e| format!("write manifest entry: {e}"))?;
        for (source, rel) in &journal_files {
            writer
                .start_file(rel, options)
                .map_err(|e| format!("zip journal entry {rel}: {e}"))?;
            let bytes = std::fs::read(source)
                .map_err(|e| format!("read journal file {rel}: {e}"))?;
            writer
                .write_all(&bytes)
                .map_err(|e| format!("write journal entry {rel}: {e}"))?;
        }
        writer.finish().map_err(|e| format!("finish zip: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| format!("export task: {e}"))?;

    let _ = std::fs::remove_file(&tmp_db);
    result?;

    let passphrase = passphrase.unwrap_or_default();
    if passphrase.is_empty() {
        return Ok(zip_path.to_string_lossy().into_owned());
    }
    let zip_bytes = std::fs::read(&zip_path)
        .map_err(|e| format!("read backup zip for encryption: {e}"))?;
    let encrypted = encrypt_bytes_age(&zip_bytes, &passphrase)?;
    let age_path = PathBuf::from(format!("{}.age", zip_path.to_string_lossy()));
    std::fs::write(&age_path, &encrypted)
        .map_err(|e| format!("write encrypted backup: {e}"))?;
    let _ = std::fs::remove_file(&zip_path);
    Ok(age_path.to_string_lossy().into_owned())
}

/// Read up to `cap` bytes from an untrusted archive entry (audit L2:
/// crafted backups must not exhaust memory). Errors past the cap.
fn read_capped<R: Read>(reader: &mut R, cap: usize) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    reader
        .by_ref()
        .take((cap as u64) + 1)
        .read_to_end(&mut buf)
        .map_err(|e| format!("read archive entry: {e}"))?;
    if buf.len() > cap {
        return Err(format!("backup entry exceeds size limit ({cap} bytes)"));
    }
    Ok(buf)
}

/// Validate a zip entry name for extraction under `base` (no traversal).
fn safe_extract_path(base: &Path, entry_name: &str) -> Result<PathBuf, String> {
    let path = Path::new(entry_name);
    for component in path.components() {
        match component {
            Component::Normal(_) => {}
            _ => return Err(format!("unsafe path in backup: {entry_name}")),
        }
    }
    Ok(base.join(path))
}

/// Import a backup zip produced by export_backup_zip. Returns a summary.
/// Encrypted (.zip.age) backups are detected by their age header and
/// decrypted with `passphrase` when provided.
#[tauri::command]
pub async fn import_backup_zip(
    app: AppHandle,
    state: State<'_, DbState>,
    zip_path: String,
    passphrase: Option<String>,
) -> Result<serde_json::Value, String> {
    let data_dir = resolve_data_dir(&app);
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("create data dir: {e}"))?;

    // Phase 1 (blocking): validate + extract to a temp DB and journals/.
    let data_dir_task = data_dir.clone();
    let (tmp_db, journal_count) =
        tauri::async_runtime::spawn_blocking(move || -> Result<(PathBuf, usize), String> {
            let raw = std::fs::read(&zip_path)
                .map_err(|e| format!("open backup zip: {e}"))?;
            let zip_bytes = if raw.starts_with(AGE_HEADER) {
                let passphrase = passphrase
                    .as_deref()
                    .filter(|p| !p.is_empty())
                    .ok_or("this backup is encrypted — enter its passphrase")?;
                decrypt_bytes_age(&raw, passphrase)?
            } else {
                raw
            };
            let mut archive = zip::ZipArchive::new(Cursor::new(zip_bytes))
                .map_err(|e| format!("read backup zip: {e}"))?;

            let mut manifest_ok = false;
            let mut tmp_db: Option<PathBuf> = None;
            let mut journal_count = 0usize;
            // Audit L2: cumulative extracted-size budget.
            const MAX_ENTRY_BYTES: usize = 512 * 1024 * 1024;
            const MAX_TOTAL_BYTES: usize = 2 * 1024 * 1024 * 1024;
            let mut total_extracted: usize = 0;

            for i in 0..archive.len() {
                let mut entry = archive
                    .by_index(i)
                    .map_err(|e| format!("read zip entry: {e}"))?;
                let name = entry.name().to_string();
                if name == MANIFEST_NAME {
                    let manifest_bytes = read_capped(&mut entry, 1024 * 1024)?;
                    let text = String::from_utf8(manifest_bytes)
                        .map_err(|e| format!("read manifest: {e}"))?;
                    let manifest: serde_json::Value = serde_json::from_str(&text)
                        .map_err(|e| format!("parse manifest: {e}"))?;
                    if manifest.get("app").and_then(|v| v.as_str()) != Some("Camellia") {
                        return Err("backup manifest does not identify a Camellia backup".into());
                    }
                    manifest_ok = true;
                } else if name == DB_ENTRY_NAME {
                    let target = data_dir_task.join("import.tmp.db");
                    let bytes = read_capped(&mut entry, MAX_ENTRY_BYTES)
                        .map_err(|e| format!("read db entry: {e}"))?;
                    if bytes.is_empty() {
                        return Err("backup database entry is empty".into());
                    }
                    total_extracted += bytes.len();
                    if total_extracted > MAX_TOTAL_BYTES {
                        return Err("backup exceeds total size limit".into());
                    }
                    std::fs::write(&target, &bytes)
                        .map_err(|e| format!("write restored db temp: {e}"))?;
                    tmp_db = Some(target);
                } else if let Some(rest) = name.strip_prefix("journals/") {
                    if rest.is_empty() {
                        continue;
                    }
                    let target = safe_extract_path(&data_dir_task, &name)?;
                    if let Some(parent) = target.parent() {
                        std::fs::create_dir_all(parent)
                            .map_err(|e| format!("create journals dir: {e}"))?;
                    }
                    let bytes = read_capped(&mut entry, MAX_ENTRY_BYTES)
                        .map_err(|e| format!("read journal entry {name}: {e}"))?;
                    total_extracted += bytes.len();
                    if total_extracted > MAX_TOTAL_BYTES {
                        return Err("backup exceeds total size limit".into());
                    }
                    std::fs::write(&target, &bytes)
                        .map_err(|e| format!("write journal entry {name}: {e}"))?;
                    journal_count += 1;
                }
                // Unknown entries are ignored (forward compatibility).
            }
            if !manifest_ok {
                return Err("backup is missing its manifest.json".into());
            }
            match tmp_db {
                Some(path) => Ok((path, journal_count)),
                None => Err("backup is missing camellia.db".into()),
            }
        })
        .await
        .map_err(|e| format!("import task: {e}"))??;

    // Phase 2: swap the database file. Close the live connection (by
    // swapping in a connection to the temp file), clear stale WAL
    // sidecars, replace the live DB, reopen, and re-apply schema.
    let live_db = data_dir.join("camellia.db");
    {
        let mut guard = state.conn.lock().map_err(|e| format!("lock db: {e}"))?;
        let new_conn = rusqlite::Connection::open(&tmp_db)
            .map_err(|e| format!("open restored db: {e}"))?;
        *guard = new_conn; // old connection dropped here, releasing the file
    }
    for suffix in ["-wal", "-shm"] {
        let sidecar = data_dir.join(format!("camellia.db{suffix}"));
        let _ = std::fs::remove_file(sidecar);
    }
    std::fs::copy(&tmp_db, &live_db).map_err(|e| format!("install restored db: {e}"))?;
    let _ = std::fs::remove_file(&tmp_db);
    {
        let mut guard = state.conn.lock().map_err(|e| format!("lock db: {e}"))?;
        *guard = rusqlite::Connection::open(&live_db)
            .map_err(|e| format!("reopen database: {e}"))?;
        guard
            .execute_batch("PRAGMA journal_mode=WAL;")
            .map_err(|e| format!("enable WAL: {e}"))?;
        guard
            .execute_batch("PRAGMA trusted_schema=OFF;")
            .map_err(|e| format!("disable trusted schema: {e}"))?;
        guard
            .execute_batch(crate::db::SCHEMA_SQL)
            .map_err(|e| format!("apply schema after import: {e}"))?;
        crate::db::install_authorizer(&guard);
    }

    Ok(serde_json::json!({
        "restored": true,
        "journal_files": journal_count,
        "data_dir": data_dir.to_string_lossy(),
    }))
}

/// Current resolved data directory (for display in Settings/docs).
#[tauri::command]
pub fn get_data_dir(app: AppHandle) -> String {
    resolve_data_dir(&app).to_string_lossy().into_owned()
}

/// Age header prefix for encrypted backup files.
const AGE_HEADER: &[u8] = b"age-encryption.org";

/// Encrypt bytes with an age passphrase (scrypt work factor, X25519-free
/// passphrase mode). Output is a self-contained age file.
fn encrypt_bytes_age(plaintext: &[u8], passphrase: &str) -> Result<Vec<u8>, String> {
    let encryptor = age::Encryptor::with_user_passphrase(passphrase.to_string().into());
    let mut out = Vec::new();
    let mut writer = encryptor
        .wrap_output(&mut out)
        .map_err(|e| format!("age encrypt init: {e}"))?;
    writer
        .write_all(plaintext)
        .map_err(|e| format!("age encrypt write: {e}"))?;
    writer.finish().map_err(|e| format!("age encrypt finish: {e}"))?;
    Ok(out)
}

/// Decrypt age bytes with a passphrase. Wrong passphrases error out.
fn decrypt_bytes_age(ciphertext: &[u8], passphrase: &str) -> Result<Vec<u8>, String> {
    let decryptor = age::Decryptor::new(Cursor::new(ciphertext))
        .map_err(|e| format!("not an age-encrypted backup: {e}"))?;
    let identity = age::scrypt::Identity::new(passphrase.to_string().into());
    let mut reader = decryptor
        .decrypt(std::iter::once(&identity as &dyn age::Identity))
        .map_err(|e| format!("age decrypt (wrong passphrase?): {e}"))?;
    let mut out = Vec::new();
    reader
        .read_to_end(&mut out)
        .map_err(|e| format!("age decrypt read: {e}"))?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timestamp_name_formats_epoch() {
        // 2026-12-21T09:05:03Z = 1797419103? compute via known epoch:
        // 2026-01-01T00:00:00Z = 1767225600; +354 days (Dec 21) + 9:05:03.
        let ts = 1_767_225_600 + 354 * 86_400 + 9 * 3600 + 5 * 60 + 3;
        assert_eq!(timestamp_name(ts), "20261221-090503");
        assert_eq!(timestamp_name(0), "19700101-000000");
    }

    #[test]
    fn safe_extract_path_rejects_traversal() {
        let base = Path::new("data");
        assert!(safe_extract_path(base, "journals/2026/12/a.md").is_ok());
        assert!(safe_extract_path(base, "../escape").is_err());
        assert!(safe_extract_path(base, "journals/../../escape").is_err());
        assert!(safe_extract_path(base, "/absolute/path").is_err());
    }

    #[test]
    fn age_roundtrip_and_wrong_passphrase() {
        let plaintext = b"camellia backup bytes PK\x03\x04 fake zip";
        let encrypted = encrypt_bytes_age(plaintext, "correct horse battery staple").unwrap();
        assert!(encrypted.starts_with(AGE_HEADER));
        let decrypted = decrypt_bytes_age(&encrypted, "correct horse battery staple").unwrap();
        assert_eq!(decrypted, plaintext);
        assert!(decrypt_bytes_age(&encrypted, "wrong passphrase").is_err());
    }

    #[test]
    fn zip_roundtrip_extracts_manifest_and_db() {
        // Build a tiny in-memory backup zip and read it back via ZipArchive.
        let mut buf = Cursor::new(Vec::new());
        {
            let mut writer = zip::ZipWriter::new(&mut buf);
            let options: zip::write::SimpleFileOptions =
                zip::write::SimpleFileOptions::default();
            writer.start_file(DB_ENTRY_NAME, options).unwrap();
            writer.write_all(b"fake-db-bytes").unwrap();
            writer.start_file(MANIFEST_NAME, options).unwrap();
            writer
                .write_all(br#"{"app":"Camellia","version":"1.0.0"}"#)
                .unwrap();
            writer.finish().unwrap();
        }
        let mut archive = zip::ZipArchive::new(Cursor::new(buf.into_inner())).unwrap();
        assert_eq!(archive.len(), 2);
        let mut manifest_text = String::new();
        archive
            .by_name(MANIFEST_NAME)
            .unwrap()
            .read_to_string(&mut manifest_text)
            .unwrap();
        let manifest: serde_json::Value = serde_json::from_str(&manifest_text).unwrap();
        assert_eq!(manifest["app"], "Camellia");
    }
}
