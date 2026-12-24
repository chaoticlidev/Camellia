/**
 * Camellia database module.
 *
 * Provides generic SQLite commands via Tauri IPC.
 * The database lives at camellia/data/camellia.db.
 */

use std::fs;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};
use rusqlite::hooks::{AuthAction, AuthContext, Authorization};
use rusqlite::{Connection, types::Value as SqlValue};

/// Global database state.
pub struct DbState {
    pub conn: Mutex<Connection>,
}

/// Privileged-SQL switch for the authorizer below. Dedicated commands
/// (clear_data drops, VACUUM INTO snapshots, schema re-apply after
/// import) hold the connection lock while the guard is alive, so no
/// generic query/execute can interleave into the privileged window.
static PRIVILEGED_SQL: AtomicBool = AtomicBool::new(false);

pub(crate) struct PrivilegedSqlGuard;

impl PrivilegedSqlGuard {
    pub(crate) fn new() -> Self {
        PRIVILEGED_SQL.store(true, Ordering::SeqCst);
        Self
    }
}

impl Drop for PrivilegedSqlGuard {
    fn drop(&mut self) {
        PRIVILEGED_SQL.store(false, Ordering::SeqCst);
    }
}

/// SQLite authorizer (audit M1): the generic query/execute IPC surface
/// may only SELECT/READ/INSERT/UPDATE/DELETE (and transactions) on the
/// app tables. ATTACH, PRAGMA, DROP, CREATE, VACUUM, etc. are denied
/// unless a dedicated command holds the privileged guard.
pub(crate) fn install_authorizer(conn: &Connection) {
    conn.authorizer(Some(|ctx: AuthContext<'_>| {
        if PRIVILEGED_SQL.load(Ordering::SeqCst) {
            return Authorization::Allow;
        }
        match ctx.action {
            AuthAction::Select
            | AuthAction::Read { .. }
            | AuthAction::Insert { .. }
            | AuthAction::Update { .. }
            | AuthAction::Delete { .. }
            | AuthAction::Transaction { .. }
            | AuthAction::Savepoint { .. } => Authorization::Allow,
            // Aggregates/scalars the app legitimately uses; everything
            // else (load_extension, readfile/writefile, ...) is denied.
            AuthAction::Function { function_name } => {
                const SAFE_FUNCTIONS: &[&str] = &[
                    "COUNT", "SUM", "AVG", "MIN", "MAX", "TOTAL", "GROUP_CONCAT",
                    "COALESCE", "IFNULL", "NULLIF", "ABS", "LENGTH", "LOWER",
                    "UPPER", "TRIM", "DATE", "TIME", "DATETIME", "STRFTIME",
                    "ROUND", "HEX", "REPLACE", "SUBSTR", "INSTR", "TYPEOF",
                ];
                if SAFE_FUNCTIONS
                    .iter()
                    .any(|f| f.eq_ignore_ascii_case(function_name))
                {
                    Authorization::Allow
                } else {
                    Authorization::Deny
                }
            }
            _ => Authorization::Deny,
        }
    }));
}

/// The SQL schema to create all tables.
pub(crate) const SCHEMA_SQL: &str = r#"
-- UUID generation is handled in application code (crypto.randomUUID).
-- Timestamps use ISO-8601 text stored as DATETIME.

-- -----------------------------------------------------------------
-- 3.1 Daily Log
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_log (
  id               TEXT PRIMARY KEY,
  date             TEXT NOT NULL UNIQUE,           -- YYYY-MM-DD
  energy           TEXT NOT NULL DEFAULT 'Normal Level of Energy',
  meds_taken       INTEGER NOT NULL DEFAULT 0,     -- boolean
  sleep_hours      REAL,
  sleep_quality    TEXT,
  pain             TEXT NOT NULL DEFAULT 'No Pain',
  symptoms         TEXT NOT NULL DEFAULT '[]',     -- JSON array
  mood             TEXT NOT NULL DEFAULT 'I am Okay',
  daily_state      TEXT NOT NULL DEFAULT 'Baseline',
  entry_status     TEXT NOT NULL DEFAULT 'Logged',
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.2 Blood Pressure Tracker
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_pressure (
  id               TEXT PRIMARY KEY,
  date_tag         TEXT NOT NULL,                  -- e.g. "@July 12, 2026"
  measured_at      TEXT NOT NULL,                  -- ISO-8601 datetime
  systolic         INTEGER NOT NULL,
  diastolic        INTEGER NOT NULL,
  pulse            INTEGER,
  state            TEXT NOT NULL DEFAULT 'Sitting',
  medicine         INTEGER NOT NULL DEFAULT 0,     -- boolean
  symptoms         TEXT NOT NULL DEFAULT '[]',     -- JSON array
  time_tag         TEXT NOT NULL DEFAULT 'Morning',
  taken_by         TEXT NOT NULL DEFAULT 'Self',
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.3 Chronic Symptoms
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chronic_symptoms (
  id               TEXT PRIMARY KEY,
  chronic_symptom  TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Multi Category',
  status           TEXT NOT NULL DEFAULT 'Active and Managed',
  first_noticed    TEXT,
  frequency        TEXT NOT NULL DEFAULT 'Unpredictable',
  typical_severity TEXT NOT NULL DEFAULT 'Variable',
  relief_measures  TEXT NOT NULL DEFAULT '[]',     -- JSON array
  worsening_factors TEXT NOT NULL DEFAULT '[]',    -- JSON array
  last_reviewed    TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.4 Triggers and Correlations
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS triggers (
  id               TEXT PRIMARY KEY,
  trigger_event    TEXT NOT NULL,
  date             TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Physical',
  intensity        TEXT NOT NULL DEFAULT 'Medium',
  frequency        TEXT NOT NULL DEFAULT 'Occasionally',
  associated_factors TEXT NOT NULL DEFAULT '[]',   -- JSON array
  location         TEXT,
  pattern_notes    TEXT,
  response_reaction TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.5 Medications
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medications (
  id               TEXT PRIMARY KEY,
  medication_name  TEXT NOT NULL,
  dosage           TEXT,
  frequency        TEXT NOT NULL DEFAULT 'Once daily',
  started_taking   TEXT,
  with_food        INTEGER NOT NULL DEFAULT 0,     -- boolean
  status           TEXT NOT NULL DEFAULT 'Active',
  side_effects     TEXT NOT NULL DEFAULT '[]',     -- JSON array
  last_refilled_date TEXT,
  runs_out         TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.6 Conditions
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conditions (
  id               TEXT PRIMARY KEY,
  condition_name   TEXT NOT NULL,
  diagnostic_code  TEXT,
  date_diagnosed   TEXT,
  health_status    TEXT NOT NULL DEFAULT 'Active',
  category         TEXT NOT NULL DEFAULT 'Multi Category',
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.8 Health Providers
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS health_providers (
  id               TEXT PRIMARY KEY,
  provider_name    TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'Primary Care',
  specialties      TEXT NOT NULL DEFAULT '[]',     -- JSON array
  status           TEXT NOT NULL DEFAULT 'Currently Seeing',
  address          TEXT,
  phone            TEXT,
  rating_score     INTEGER,
  last_visit_date  TEXT,
  next_appt        TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.9 Appointments and Events
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id               TEXT PRIMARY KEY,
  event_name       TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'Appointment',
  date             TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Medical Appt',
  status           TEXT NOT NULL DEFAULT 'Not scheduled',
  provider_id      TEXT,
  content          TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES health_providers(id)
);

-- -----------------------------------------------------------------
-- 3.10 Tasks (What to Do)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id               TEXT PRIMARY KEY,
  task_name        TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Not Started',
  archive          INTEGER NOT NULL DEFAULT 0,
  category         TEXT NOT NULL DEFAULT 'For Current Me',
  energy_cost      TEXT NOT NULL DEFAULT 'Little Energy Needed',
  parent_item      TEXT,
  due_date         TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (parent_item) REFERENCES tasks(id)
);

-- -----------------------------------------------------------------
-- 3.11 Reminders
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reminders (
  id               TEXT PRIMARY KEY,
  reminder_type    TEXT NOT NULL DEFAULT 'Custom',
  title            TEXT NOT NULL,
  message          TEXT,
  reminder_at      TEXT NOT NULL,
  repeat           TEXT NOT NULL DEFAULT 'None',
  enabled          INTEGER NOT NULL DEFAULT 1,
  medication_id    TEXT,
  appointment_id   TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE SET NULL,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
);

-- -----------------------------------------------------------------
-- Medication-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medication_symptoms (
  medication_id    TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (medication_id, symptom_id),
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Trigger-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trigger_symptoms (
  trigger_id       TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (trigger_id, symptom_id),
  FOREIGN KEY (trigger_id) REFERENCES triggers(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Daily Log-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_log_symptoms (
  daily_log_id     TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (daily_log_id, symptom_id),
  FOREIGN KEY (daily_log_id) REFERENCES daily_log(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Condition-Medication link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS condition_medications (
  condition_id     TEXT NOT NULL,
  medication_id    TEXT NOT NULL,
  PRIMARY KEY (condition_id, medication_id),
  FOREIGN KEY (condition_id) REFERENCES conditions(id) ON DELETE CASCADE,
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Condition-Provider link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS condition_providers (
  condition_id     TEXT NOT NULL,
  provider_id      TEXT NOT NULL,
  PRIMARY KEY (condition_id, provider_id),
  FOREIGN KEY (condition_id) REFERENCES conditions(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_id) REFERENCES health_providers(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- 7.3 Journal
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journals (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  content          TEXT NOT NULL DEFAULT '',
  source           TEXT NOT NULL DEFAULT 'Typed',
  audio_file_name  TEXT,
  tags             TEXT NOT NULL DEFAULT '[]',
  date             TEXT NOT NULL,
  mood             TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 7.4 Resources, RSS cache, and app settings (Phase 10)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS resources (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  url              TEXT NOT NULL DEFAULT '',
  description      TEXT NOT NULL DEFAULT '',
  category         TEXT NOT NULL DEFAULT 'Article',
  tags             TEXT NOT NULL DEFAULT '[]',
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rss_articles (
  id               TEXT PRIMARY KEY,
  feed_url         TEXT NOT NULL DEFAULT '',
  title            TEXT NOT NULL DEFAULT '',
  link             TEXT NOT NULL DEFAULT '',
  summary          TEXT NOT NULL DEFAULT '',
  published_at     TEXT,
  fetched_at       TEXT NOT NULL DEFAULT (datetime('now')),
  is_read          INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
  key              TEXT PRIMARY KEY,
  value            TEXT NOT NULL DEFAULT ''
);

-- -----------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_daily_log_date ON daily_log(date);
CREATE INDEX IF NOT EXISTS idx_bp_measured_at ON blood_pressure(measured_at);
CREATE INDEX IF NOT EXISTS idx_bp_date_tag ON blood_pressure(date_tag);
CREATE INDEX IF NOT EXISTS idx_medications_status ON medications(status);
CREATE INDEX IF NOT EXISTS idx_conditions_status ON conditions(health_status);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_reminders_at ON reminders(reminder_at);
CREATE INDEX IF NOT EXISTS idx_reminders_enabled ON reminders(enabled);
CREATE INDEX IF NOT EXISTS idx_journals_date ON journals(date);
CREATE INDEX IF NOT EXISTS idx_resources_category ON resources(category);
CREATE INDEX IF NOT EXISTS idx_rss_articles_feed ON rss_articles(feed_url);
CREATE INDEX IF NOT EXISTS idx_rss_articles_fetched ON rss_articles(fetched_at);
"#;

/// Convert a JSON value to a SQLite value.
fn json_to_sqlite(v: &serde_json::Value) -> SqlValue {
    match v {
        serde_json::Value::Null => SqlValue::Null,
        serde_json::Value::Bool(b) => SqlValue::Integer(*b as i64),
        serde_json::Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
            } else {
                SqlValue::Null
            }
        }
        serde_json::Value::String(s) => SqlValue::Text(s.clone()),
        _ => SqlValue::Text(v.to_string()),
    }
}

/// Initialize the database: create data directory, open connection, run schema.
/// The database lives at camellia/data/camellia.db relative to the current directory.
/**
 * Resolve the canonical data directory (database, models, journals,
 * backups). Precedence:
 *  1. `CAMELLIA_DATA_DIR` env var (Tier 3 cloud-sync: point at your own
 *     OneDrive/Dropbox/Syncthing folder; see docs/SYNC_SETUP.md).
 *  2. Tauri app-data dir + `data` (correct for installed apps, whose
 *     working directory is unpredictable).
 *  3. `<cwd>/data` fallback (early init failures).
 */
pub fn resolve_data_dir(app: &AppHandle) -> std::path::PathBuf {
    if let Ok(env_dir) = std::env::var("CAMELLIA_DATA_DIR") {
        let trimmed = env_dir.trim();
        if !trimmed.is_empty() {
            return std::path::PathBuf::from(trimmed);
        }
    }
    if let Ok(app_data) = app.path().app_data_dir() {
        return app_data.join("data");
    }
    std::env::current_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join("data")
}

/// Recursively copy a directory tree (best-effort migration helper).
fn copy_tree(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copy_tree(&from, &to)?;
        } else {
            fs::copy(&from, &to)?;
        }
    }
    Ok(())
}

pub fn init_database(app_handle: &AppHandle) -> Result<DbState, Box<dyn std::error::Error>> {
    let data_dir = resolve_data_dir(app_handle);
    fs::create_dir_all(&data_dir)?;

    let db_path = data_dir.join("camellia.db");

    // One-time migration from the legacy `<cwd>/data` location (dev runs
    // before app-data resolution): copy, never move, and only when the
    // resolved location has no database yet. Originals stay untouched.
    if !db_path.exists() {
        if let Ok(cwd) = std::env::current_dir() {
            let legacy_dir = cwd.join("data");
            let legacy_db = legacy_dir.join("camellia.db");
            let same = fs::canonicalize(&legacy_dir).ok() == fs::canonicalize(&data_dir).ok()
                && fs::canonicalize(&legacy_dir).is_ok();
            if legacy_db.exists() && !same {
                if let Err(e) = copy_tree(&legacy_dir, &data_dir) {
                    eprintln!("Camellia: legacy data migration failed ({e}); starting fresh at {}", data_dir.display());
                } else {
                    eprintln!("Camellia: migrated existing data into {}", data_dir.display());
                }
            }
        }
    }
    let conn = Connection::open(&db_path)?;

    // Enable WAL mode for better concurrency
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    // Enable foreign keys
    conn.execute_batch("PRAGMA foreign_keys=ON;")?;
    // Untrusted schema objects (views/triggers from a restored DB) must
    // not gain implicit privileges (audit M1).
    conn.execute_batch("PRAGMA trusted_schema=OFF;")?;

    // Run schema
    conn.execute_batch(SCHEMA_SQL)?;

    // Restrict the generic IPC SQL surface (audit M1).
    install_authorizer(&conn);

    Ok(DbState {
        conn: Mutex::new(conn),
    })
}

// ---------- Generic commands ----------

/// Query the database with a SELECT statement.
/// Returns column names and rows.
#[tauri::command]
pub fn query(
    state: State<'_, DbState>,
    sql: String,
    params: Vec<serde_json::Value>,
) -> Result<(Vec<String>, Vec<Vec<serde_json::Value>>), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let columns: Vec<String> = stmt
        .column_names()
        .iter()
        .map(|s| s.to_string())
        .collect();

    let param_values: Vec<SqlValue> = params.iter().map(json_to_sqlite).collect();
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = param_values
        .iter()
        .map(|v| v as &dyn rusqlite::types::ToSql)
        .collect();

    let mut rows_iter = stmt
        .query(param_refs.as_slice())
        .map_err(|e| e.to_string())?;

    let mut rows = Vec::new();
        while let Some(row) = rows_iter.next().map_err(|e| e.to_string())? {
            let mut values = Vec::new();
            for (i, _) in columns.iter().enumerate() {
                // Get the raw SQLite value type
                let raw_val = row.get::<_, rusqlite::types::Value>(i)
                    .map_err(|e| e.to_string())?;

                // Convert the raw value to JSON properly
                let json_val = match raw_val {
                    rusqlite::types::Value::Null => serde_json::Value::Null,
                    rusqlite::types::Value::Integer(i) => serde_json::json!(i),
                    rusqlite::types::Value::Real(f) => serde_json::json!(f),
                    rusqlite::types::Value::Text(s) => serde_json::json!(s),
                    rusqlite::types::Value::Blob(b) => serde_json::json!(format!("{:?}", b)), 
                };
                values.push(json_val);
            }
            rows.push(values);
        }

    Ok((columns, rows))
}

/// Execute a non-SELECT statement (INSERT, UPDATE, DELETE, etc.).
/// Returns the number of rows affected.
#[tauri::command]
pub fn execute(
    state: State<'_, DbState>,
    sql: String,
    params: Vec<serde_json::Value>,
) -> Result<usize, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;

    let param_values: Vec<SqlValue> = params.iter().map(json_to_sqlite).collect();
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = param_values
        .iter()
        .map(|v| v as &dyn rusqlite::types::ToSql)
        .collect();

    let affected = conn
        .execute(&sql, param_refs.as_slice())
        .map_err(|e| e.to_string())?;

    Ok(affected)
}

/// Export the entire database as raw bytes.
#[tauri::command]
pub fn export_db(app: AppHandle, state: State<'_, DbState>) -> Result<Vec<u8>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _guard = PrivilegedSqlGuard::new();

    // Unique temp file inside the app's own backups dir (audit L2):
    // a fixed predictable name in the shared OS temp dir could be
    // pre-created or symlink-swapped by another local process.
    let backups_dir = resolve_data_dir(&app).join("backups");
    fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let temp_path = backups_dir.join(format!(
        ".export-{}-{}.db",
        std::process::id(),
        stamp
    ));
    conn.execute(
        "VACUUM INTO ?1",
        rusqlite::params![temp_path.to_string_lossy().as_ref()],
    )
    .map_err(|e| e.to_string())?;

    let bytes = fs::read(&temp_path).map_err(|e| e.to_string())?;
    fs::remove_file(&temp_path).ok(); // ignore cleanup errors

    Ok(bytes)
}

/// Clear all user data. Drops all tables, re-runs schema.
#[tauri::command]
pub fn clear_data(state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _guard = PrivilegedSqlGuard::new();

    let tables = [
        "daily_log",
        "blood_pressure",
        "chronic_symptoms",
        "triggers",
        "medications",
        "conditions",
        "health_providers",
        "appointments",
        "tasks",
        "reminders",
        "journals",
        "resources",
        "rss_articles",
        "app_settings",
        "medication_symptoms",
        "trigger_symptoms",
        "daily_log_symptoms",
        "condition_medications",
        "condition_providers",
    ];

    for table in tables {
        conn.execute_batch(&format!("DROP TABLE IF EXISTS {};", table))
            .map_err(|e| e.to_string())?;
    }

    // Drop all indexes
    let indexes = [
        "idx_daily_log_date",
        "idx_bp_measured_at",
        "idx_bp_date_tag",
        "idx_medications_status",
        "idx_conditions_status",
        "idx_appointments_date",
        "idx_tasks_status",
        "idx_reminders_at",
        "idx_reminders_enabled",
        "idx_journals_date",
        "idx_resources_category",
        "idx_rss_articles_feed",
        "idx_rss_articles_fetched",
    ];

    for idx in indexes {
        conn.execute_batch(&format!("DROP INDEX IF EXISTS {};", idx))
            .map_err(|e| e.to_string())?;
    }

    // Re-run schema to recreate tables
    conn.execute_batch(SCHEMA_SQL)
        .map_err(|e| e.to_string())?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn authorizer_allows_dml_and_denies_escape_hatches() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("CREATE TABLE t (id TEXT PRIMARY KEY, v TEXT);")
            .unwrap();
        install_authorizer(&conn);

        // Normal app operations keep working.
        conn.execute("INSERT INTO t (id, v) VALUES ('1', 'a')", [])
            .unwrap();
        conn.execute("UPDATE t SET v = 'b' WHERE id = '1'", [])
            .unwrap();
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM t", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1);
        conn.execute("DELETE FROM t WHERE id = '1'", []).unwrap();

        // Escape hatches are denied at the connection level (audit M1):
        // arbitrary SQL over IPC cannot ATTACH files, DROP, VACUUM, PRAGMA.
        assert!(conn.execute("ATTACH DATABASE 'x.db' AS x", []).is_err());
        assert!(conn.execute("DROP TABLE t", []).is_err());
        assert!(conn.execute("PRAGMA journal_mode=WAL", []).is_err());
        assert!(conn.execute("VACUUM", []).is_err());
        assert!(conn.execute("CREATE TABLE evil (id TEXT)", []).is_err());

        // The privileged guard re-allows dedicated operations only.
        {
            let _guard = PrivilegedSqlGuard::new();
            conn.execute("DROP TABLE t", []).unwrap();
        }
        assert!(conn.execute("DROP TABLE t", []).is_err());
    }
}
