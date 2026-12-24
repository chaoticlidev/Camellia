/**
 * Camellia storage layer.
 *
 * ARCHITECTURE:
 *   - In Tauri: routes all DB operations through Tauri IPC to a file-based
 *     SQLite database at camellia/data/camellia.db (Rust backend via rusqlite).
 *   - In browser (dev only): uses sql.js (SQLite compiled to WASM) with
 *     IndexedDB persistence. This path is for quick UI testing without Rust.
 *
 * Real data lives in camellia/data/camellia.db under Tauri.
 * IndexedDB is dev-only.
 *
 * WASM is bundled locally (public/sql-wasm.wasm) -- no CDN required.
 * Error handling wraps all DB operations to prevent white-screening.
 */

import type {
  DailyLog,
  BloodPressure,
  ChronicSymptom,
  Trigger,
  Medication,
  Condition,
  HealthProvider,
  Appointment,
  Task,
  Reminder,
  JournalEntry,
  Resource,
  RssArticle,
} from "./models";
import { isSafeHttpUrl } from "../services/urlSafety";

// ---------- Tauri detection ----------

/** Check if we are running inside a Tauri window. */
function isTauri(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      (window as any).__TAURI_INTERNALS__ !== undefined
    );
  } catch {
    return false;
  }
}

// ---------- Tauri IPC path ----------

/** Import invoke lazily so the module works without Tauri API in dev. */
let _invoke: ((cmd: string, args?: Record<string, any>) => Promise<any>) | null = null;

async function getInvoke() {
  if (_invoke) return _invoke;
  try {
    const mod = await import("@tauri-apps/api/core");
    _invoke = mod.invoke;
    return _invoke;
  } catch {
    throw new Error("Tauri API not available. Are you running in Tauri?");
  }
}

/** Execute a SELECT query via Tauri IPC. Returns rows as objects. */
async function tauriQuery<T>(sql: string, params: any[] = []): Promise<T[]> {
  const invoke = await getInvoke();
  const [columns, rows] = await invoke("query", { sql, params });
  return rows.map((row: any[]) => {
    const obj: Record<string, any> = {};
    columns.forEach((col: string, i: number) => {
      obj[col] = row[i];
    });
    return obj;
  }) as T[];
}

/** Execute a non-SELECT statement via Tauri IPC. Returns affected rows. */
async function tauriExecute(sql: string, params: any[] = []): Promise<number> {
  const invoke = await getInvoke();
  return invoke("execute", { sql, params });
}

// ---------- sql.js + IndexedDB path (dev only) ----------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let sqlDb: any = null;
let sqlJsStatic: any = null;

const DB_NAME = "camellia";
const DB_STORE = "camellia-db";
const DB_KEY = "camellia-main";

// We dynamically import schema and sql.js only in dev path
async function loadSchemaSql(): Promise<string> {
  const mod = await import("./schema");
  return mod.SCHEMA_SQL;
}

async function openSqlJsDB(): Promise<any> {
  if (sqlDb) return sqlDb;
  // sql.js is a CJS/UMD bundle: depending on how Vite prebundles it in dev,
  // the initializer can arrive as the module default export or as the
  // module namespace itself. Accept either shape instead of assuming
  // `.default` always exists (it was undefined in dev, which aborted init).
  const sqlJsModule = (await import("sql.js")) as any;
  const initSqlJs = sqlJsModule.default ?? sqlJsModule;
  const SQL = await initSqlJs({
    // The browser glue asks for `sql-wasm-browser.wasm`, but the bundled
    // public asset is named `sql-wasm.wasm` (byte-identical binaries).
    // Serving the requested name verbatim 404s into the SPA fallback HTML,
    // which then fails WASM compilation. Map any .wasm request to the
    // bundled asset.
    locateFile: (file: string) =>
      file.endsWith(".wasm") ? "/sql-wasm.wasm" : `/${file}`,
  });

  sqlJsStatic = SQL;

  const { SCHEMA_SQL } = await import("./schema");

  // Try to load from IndexedDB
  const persisted = await loadFromIDB();
  if (persisted) {
    sqlDb = new SQL.Database(new Uint8Array(persisted));
    // Additive migration: SCHEMA_SQL is all CREATE TABLE/INDEX IF NOT
    // EXISTS, so re-running it on an existing database only adds tables
    // introduced since (resources, rss_articles, app_settings, ...).
    sqlDb.run(SCHEMA_SQL);
  } else {
    sqlDb = new SQL.Database();
    sqlDb.run(SCHEMA_SQL);
    await saveToIDB();
  }

  return sqlDb;
}

function loadFromIDB(): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => {
      const tx = req.result.transaction(DB_STORE, "readonly");
      const store = tx.objectStore(DB_STORE);
      const get = store.get(DB_KEY);
      get.onsuccess = () => resolve(get.result ?? null);
      get.onerror = () => resolve(null);
    };
    req.onerror = () => resolve(null);
  });
}

async function saveToIDB(): Promise<void> {
  if (!sqlDb) return;
  const data = sqlDb.export();
  const buffer = data.buffer;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE);
    };
    req.onsuccess = () => {
      const tx = req.result.transaction(DB_STORE, "readwrite");
      const store = tx.objectStore(DB_STORE);
      store.put(buffer, DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });
}

// ---------- Shared helpers ----------

function parseJSON<T>(val: string | null, fallback: T): T {
  if (!val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function boolToInt(v: boolean): number {
  return v ? 1 : 0;
}

function intToBool(v: number): boolean {
  return v === 1;
}

// ---------- Unified API: detect path and delegate ----------

/** Get or initialise the database. (No-op under Tauri -- connection is server-side.) */
export async function getDatabase(): Promise<any> {
  if (isTauri()) return null;
  return openSqlJsDB();
}

/** Force-persist the current database state to IndexedDB. (Dev only.) */
export async function persistDatabase(): Promise<void> {
  if (isTauri()) return; // Tauri writes to disk directly
  await saveToIDB();
}

/**
 * Replace the browser database with imported .db bytes (Tier 2 import,
 * browser path). Desktop import goes through the Rust backup command.
 * Returns false under Tauri (caller should use import_backup_zip).
 */
export async function importDatabaseBytes(bytes: ArrayBuffer): Promise<boolean> {
  if (isTauri()) return false;
  await getDatabase(); // ensures sqlJsStatic is initialized
  if (!sqlJsStatic) return false;
  const { SCHEMA_SQL } = await import("./schema");
  sqlDb = new sqlJsStatic.Database(new Uint8Array(bytes));
  sqlDb.run(SCHEMA_SQL);
  await saveToIDB();
  return true;
}

// ---------- Export / Clear ----------

/**
 * Export the current database as a downloadable .db file.
 * Returns the raw Uint8Array of the SQLite database.
 */
export async function exportDatabase(): Promise<Uint8Array> {
  try {
    if (isTauri()) {
      const invoke = await getInvoke();
      const bytes: number[] = await invoke("export_db");
      return new Uint8Array(bytes);
    }
    const d = await getDatabase();
    return d.export();
  } catch (err) {
    console.error("Failed to export database:", err);
    throw new Error(
      `Database export failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Download the database as a file. Triggers a browser download dialog.
 */
export async function downloadDatabase(): Promise<void> {
  try {
    const data = await exportDatabase();
    const blob = new Blob([data], { type: "application/x-sqlite3" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camellia-backup-${new Date().toISOString().split("T")[0]}.db`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error("Failed to download database:", err);
    throw new Error(
      `Database download failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Clear all user data. Drops all tables, re-runs schema, and persists.
 * This is destructive and irreversible.
 */
export async function clearAllData(): Promise<void> {
  try {
    if (isTauri()) {
      const invoke = await getInvoke();
      await invoke("clear_data");
      return;
    }
    const d = await getDatabase();
    // Drop all user tables
    const tables = [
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
    for (const table of tables) {
      d.run(`DROP TABLE IF EXISTS ${table}`);
    }
    // Drop all indexes
    const indexes = [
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
    for (const idx of indexes) {
      d.run(`DROP INDEX IF EXISTS ${idx}`);
    }
    // Re-run schema to recreate tables
    const { SCHEMA_SQL } = await import("./schema");
    d.run(SCHEMA_SQL);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to clear all data:", err);
    throw new Error(
      `Clear all data failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Daily Log ----------

const DL_COLS =
  "id,date,energy,meds_taken,sleep_hours,sleep_quality,pain,symptoms,mood,daily_state,entry_status,notes,created_at,updated_at";

function rowToDailyLog(row: Record<string, any>): DailyLog {
  return {
    id: row.id,
    date: row.date,
    energy: row.energy,
    meds_taken: intToBool(row.meds_taken),
    sleep_hours: row.sleep_hours,
    sleep_quality: row.sleep_quality,
    pain: row.pain,
    symptoms: parseJSON(row.symptoms, []),
    mood: row.mood,
    daily_state: row.daily_state,
    entry_status: row.entry_status,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getDailyLogs(
  startDate?: string,
  endDate?: string,
): Promise<DailyLog[]> {
  try {
    if (isTauri()) {
      let sql = `SELECT ${DL_COLS} FROM daily_log`;
      const params: any[] = [];
      if (startDate && endDate) {
        sql += " WHERE date BETWEEN ? AND ?";
        params.push(startDate, endDate);
      } else if (startDate) {
        sql += " WHERE date >= ?";
        params.push(startDate);
      }
      sql += " ORDER BY date DESC";
      const rows = await tauriQuery<Record<string, any>>(sql, params);
      return rows.map(rowToDailyLog);
    }
    const d = await getDatabase();
    let sql = `SELECT ${DL_COLS} FROM daily_log`;
    const params: any[] = [];
    if (startDate && endDate) {
      sql += " WHERE date BETWEEN ? AND ?";
      params.push(startDate, endDate);
    } else if (startDate) {
      sql += " WHERE date >= ?";
      params.push(startDate);
    }
    sql += " ORDER BY date DESC";
    const result = d.exec(sql, params);
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToDailyLog);
  } catch (err) {
    console.error("Failed to get daily logs:", err);
    return [];
  }
}

export async function getDailyLogByDate(
  date: string,
): Promise<DailyLog | null> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${DL_COLS} FROM daily_log WHERE date = ?`,
        [date],
      );
      if (rows.length === 0) return null;
      return rowToDailyLog(rows[0]);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${DL_COLS} FROM daily_log WHERE date = ?`,
      [date],
    );
    if (result.length === 0 || result[0].values.length === 0) return null;
    return rowToDailyLog(rowsToObjects(result[0].values, result[0].columns)[0]);
  } catch (err) {
    console.error("Failed to get daily log by date:", err);
    return null;
  }
}

export async function upsertDailyLog(log: DailyLog): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO daily_log (id,date,energy,meds_taken,sleep_hours,sleep_quality,pain,symptoms,mood,daily_state,entry_status,notes,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          log.id,
          log.date,
          log.energy,
          boolToInt(log.meds_taken),
          log.sleep_hours,
          log.sleep_quality,
          log.pain,
          JSON.stringify(log.symptoms),
          log.mood,
          log.daily_state,
          log.entry_status,
          log.notes,
          log.created_at,
          new Date().toISOString(),
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO daily_log (id,date,energy,meds_taken,sleep_hours,sleep_quality,pain,symptoms,mood,daily_state,entry_status,notes,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        log.id,
        log.date,
        log.energy,
        boolToInt(log.meds_taken),
        log.sleep_hours,
        log.sleep_quality,
        log.pain,
        JSON.stringify(log.symptoms),
        log.mood,
        log.daily_state,
        log.entry_status,
        log.notes,
        log.created_at,
        new Date().toISOString(),
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert daily log:", err);
    throw new Error(
      `Failed to save daily log: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteDailyLog(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM daily_log WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM daily_log WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete daily log:", err);
    throw new Error(
      `Failed to delete daily log: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Blood Pressure ----------

const BP_COLS =
  "id,date_tag,measured_at,systolic,diastolic,pulse,state,medicine,symptoms,time_tag,taken_by,notes,created_at";

function rowToBP(row: Record<string, any>): BloodPressure {
  return {
    id: row.id,
    date_tag: row.date_tag,
    measured_at: row.measured_at,
    systolic: row.systolic,
    diastolic: row.diastolic,
    pulse: row.pulse,
    state: row.state,
    medicine: intToBool(row.medicine),
    symptoms: parseJSON(row.symptoms, []),
    time_tag: row.time_tag,
    taken_by: row.taken_by,
    notes: row.notes,
    created_at: row.created_at,
  };
}

export async function getBloodPressures(
  startDate?: string,
  endDate?: string,
): Promise<BloodPressure[]> {
  try {
    if (isTauri()) {
      let sql = `SELECT ${BP_COLS} FROM blood_pressure`;
      const params: any[] = [];
      if (startDate && endDate) {
        sql += " WHERE measured_at BETWEEN ? AND ?";
        params.push(startDate, endDate);
      }
      sql += " ORDER BY measured_at DESC";
      const rows = await tauriQuery<Record<string, any>>(sql, params);
      return rows.map(rowToBP);
    }
    const d = await getDatabase();
    let sql = `SELECT ${BP_COLS} FROM blood_pressure`;
    const params: any[] = [];
    if (startDate && endDate) {
      sql += " WHERE measured_at BETWEEN ? AND ?";
      params.push(startDate, endDate);
    }
    sql += " ORDER BY measured_at DESC";
    const result = d.exec(sql, params);
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToBP);
  } catch (err) {
    console.error("Failed to get blood pressures:", err);
    return [];
  }
}

export async function upsertBloodPressure(bp: BloodPressure): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO blood_pressure (id,date_tag,measured_at,systolic,diastolic,pulse,state,medicine,symptoms,time_tag,taken_by,notes,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          bp.id,
          bp.date_tag,
          bp.measured_at,
          bp.systolic,
          bp.diastolic,
          bp.pulse,
          bp.state,
          boolToInt(bp.medicine),
          JSON.stringify(bp.symptoms),
          bp.time_tag,
          bp.taken_by,
          bp.notes,
          bp.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO blood_pressure (id,date_tag,measured_at,systolic,diastolic,pulse,state,medicine,symptoms,time_tag,taken_by,notes,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        bp.id,
        bp.date_tag,
        bp.measured_at,
        bp.systolic,
        bp.diastolic,
        bp.pulse,
        bp.state,
        boolToInt(bp.medicine),
        JSON.stringify(bp.symptoms),
        bp.time_tag,
        bp.taken_by,
        bp.notes,
        bp.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert blood pressure:", err);
    throw new Error(
      `Failed to save blood pressure: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteBloodPressure(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM blood_pressure WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM blood_pressure WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete blood pressure:", err);
    throw new Error(
      `Failed to delete blood pressure: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Chronic Symptoms ----------

const CS_COLS =
  "id,chronic_symptom,category,status,first_noticed,frequency,typical_severity,relief_measures,worsening_factors,last_reviewed,created_at";

function rowToChronicSymptom(row: Record<string, any>): ChronicSymptom {
  return {
    id: row.id,
    chronic_symptom: row.chronic_symptom,
    category: row.category,
    status: row.status,
    first_noticed: row.first_noticed,
    frequency: row.frequency,
    typical_severity: row.typical_severity,
    relief_measures: parseJSON(row.relief_measures, []),
    worsening_factors: parseJSON(row.worsening_factors, []),
    last_reviewed: row.last_reviewed,
    created_at: row.created_at,
  };
}

export async function getChronicSymptoms(): Promise<ChronicSymptom[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${CS_COLS} FROM chronic_symptoms ORDER BY created_at DESC`,
      );
      return rows.map(rowToChronicSymptom);
    }
    const d = await getDatabase();
    const result = d.exec(`SELECT ${CS_COLS} FROM chronic_symptoms ORDER BY created_at DESC`);
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToChronicSymptom,
    );
  } catch (err) {
    console.error("Failed to get chronic symptoms:", err);
    return [];
  }
}

export async function upsertChronicSymptom(s: ChronicSymptom): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO chronic_symptoms (id,chronic_symptom,category,status,first_noticed,frequency,typical_severity,relief_measures,worsening_factors,last_reviewed,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          s.id,
          s.chronic_symptom,
          s.category,
          s.status,
          s.first_noticed,
          s.frequency,
          s.typical_severity,
          JSON.stringify(s.relief_measures),
          JSON.stringify(s.worsening_factors),
          s.last_reviewed,
          s.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO chronic_symptoms (id,chronic_symptom,category,status,first_noticed,frequency,typical_severity,relief_measures,worsening_factors,last_reviewed,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        s.id,
        s.chronic_symptom,
        s.category,
        s.status,
        s.first_noticed,
        s.frequency,
        s.typical_severity,
        JSON.stringify(s.relief_measures),
        JSON.stringify(s.worsening_factors),
        s.last_reviewed,
        s.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert chronic symptom:", err);
    throw new Error(
      `Failed to save chronic symptom: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteChronicSymptom(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM chronic_symptoms WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM chronic_symptoms WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete chronic symptom:", err);
    throw new Error(
      `Failed to delete chronic symptom: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Triggers ----------

const TR_COLS =
  "id,trigger_event,date,category,intensity,frequency,associated_factors,location,pattern_notes,response_reaction,created_at";

function rowToTrigger(row: Record<string, any>): Trigger {
  return {
    id: row.id,
    trigger_event: row.trigger_event,
    date: row.date,
    category: row.category,
    intensity: row.intensity,
    frequency: row.frequency,
    associated_factors: parseJSON(row.associated_factors, []),
    location: row.location,
    pattern_notes: row.pattern_notes,
    response_reaction: row.response_reaction,
    created_at: row.created_at,
  };
}

export async function getTriggers(): Promise<Trigger[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${TR_COLS} FROM triggers ORDER BY date DESC`,
      );
      return rows.map(rowToTrigger);
    }
    const d = await getDatabase();
    const result = d.exec(`SELECT ${TR_COLS} FROM triggers ORDER BY date DESC`);
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToTrigger);
  } catch (err) {
    console.error("Failed to get triggers:", err);
    return [];
  }
}

export async function upsertTrigger(t: Trigger): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO triggers (id,trigger_event,date,category,intensity,frequency,associated_factors,location,pattern_notes,response_reaction,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          t.id,
          t.trigger_event,
          t.date,
          t.category,
          t.intensity,
          t.frequency,
          JSON.stringify(t.associated_factors),
          t.location,
          t.pattern_notes,
          t.response_reaction,
          t.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO triggers (id,trigger_event,date,category,intensity,frequency,associated_factors,location,pattern_notes,response_reaction,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        t.id,
        t.trigger_event,
        t.date,
        t.category,
        t.intensity,
        t.frequency,
        JSON.stringify(t.associated_factors),
        t.location,
        t.pattern_notes,
        t.response_reaction,
        t.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert trigger:", err);
    throw new Error(
      `Failed to save trigger: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteTrigger(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM triggers WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM triggers WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete trigger:", err);
    throw new Error(
      `Failed to delete trigger: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Medications ----------

const MED_COLS =
  "id,medication_name,dosage,frequency,started_taking,with_food,status,side_effects,last_refilled_date,runs_out,created_at";

function rowToMedication(row: Record<string, any>): Medication {
  return {
    id: row.id,
    medication_name: row.medication_name,
    dosage: row.dosage,
    frequency: row.frequency,
    started_taking: row.started_taking,
    with_food: intToBool(row.with_food),
    status: row.status,
    side_effects: parseJSON(row.side_effects, []),
    last_refilled_date: row.last_refilled_date,
    runs_out: row.runs_out,
    created_at: row.created_at,
  };
}

export async function getMedications(): Promise<Medication[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${MED_COLS} FROM medications ORDER BY created_at DESC`,
      );
      return rows.map(rowToMedication);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${MED_COLS} FROM medications ORDER BY created_at DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToMedication,
    );
  } catch (err) {
    console.error("Failed to get medications:", err);
    return [];
  }
}

export async function upsertMedication(m: Medication): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO medications (id,medication_name,dosage,frequency,started_taking,with_food,status,side_effects,last_refilled_date,runs_out,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          m.id,
          m.medication_name,
          m.dosage,
          m.frequency,
          m.started_taking,
          boolToInt(m.with_food),
          m.status,
          JSON.stringify(m.side_effects),
          m.last_refilled_date,
          m.runs_out,
          m.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO medications (id,medication_name,dosage,frequency,started_taking,with_food,status,side_effects,last_refilled_date,runs_out,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        m.id,
        m.medication_name,
        m.dosage,
        m.frequency,
        m.started_taking,
        boolToInt(m.with_food),
        m.status,
        JSON.stringify(m.side_effects),
        m.last_refilled_date,
        m.runs_out,
        m.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert medication:", err);
    throw new Error(
      `Failed to save medication: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteMedication(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM medications WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM medications WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete medication:", err);
    throw new Error(
      `Failed to delete medication: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Conditions ----------

const COND_COLS =
  "id,condition_name,diagnostic_code,date_diagnosed,health_status,category,created_at";

function rowToCondition(row: Record<string, any>): Condition {
  return {
    id: row.id,
    condition_name: row.condition_name,
    diagnostic_code: row.diagnostic_code,
    date_diagnosed: row.date_diagnosed,
    health_status: row.health_status,
    category: row.category,
    created_at: row.created_at,
  };
}

export async function getConditions(): Promise<Condition[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${COND_COLS} FROM conditions ORDER BY created_at DESC`,
      );
      return rows.map(rowToCondition);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${COND_COLS} FROM conditions ORDER BY created_at DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToCondition,
    );
  } catch (err) {
    console.error("Failed to get conditions:", err);
    return [];
  }
}

export async function upsertCondition(c: Condition): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO conditions (id,condition_name,diagnostic_code,date_diagnosed,health_status,category,created_at)
         VALUES (?,?,?,?,?,?,?)`,
        [
          c.id,
          c.condition_name,
          c.diagnostic_code,
          c.date_diagnosed,
          c.health_status,
          c.category,
          c.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO conditions (id,condition_name,diagnostic_code,date_diagnosed,health_status,category,created_at)
       VALUES (?,?,?,?,?,?,?)`,
      [
        c.id,
        c.condition_name,
        c.diagnostic_code,
        c.date_diagnosed,
        c.health_status,
        c.category,
        c.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert condition:", err);
    throw new Error(
      `Failed to save condition: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteCondition(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM conditions WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM conditions WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete condition:", err);
    throw new Error(
      `Failed to delete condition: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Health Providers ----------

const PROV_COLS =
  "id,provider_name,type,specialties,status,address,phone,rating_score,last_visit_date,next_appt,notes,created_at";

function rowToProvider(row: Record<string, any>): HealthProvider {
  return {
    id: row.id,
    provider_name: row.provider_name,
    type: row.type,
    specialties: parseJSON(row.specialties, []),
    status: row.status,
    address: row.address,
    phone: row.phone,
    rating_score: row.rating_score,
    last_visit_date: row.last_visit_date,
    next_appt: row.next_appt,
    notes: row.notes,
    created_at: row.created_at,
  };
}

export async function getProviders(): Promise<HealthProvider[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${PROV_COLS} FROM health_providers ORDER BY created_at DESC`,
      );
      return rows.map(rowToProvider);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${PROV_COLS} FROM health_providers ORDER BY created_at DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToProvider,
    );
  } catch (err) {
    console.error("Failed to get providers:", err);
    return [];
  }
}

export async function upsertProvider(p: HealthProvider): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO health_providers (id,provider_name,type,specialties,status,address,phone,rating_score,last_visit_date,next_appt,notes,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          p.id,
          p.provider_name,
          p.type,
          JSON.stringify(p.specialties),
          p.status,
          p.address,
          p.phone,
          p.rating_score,
          p.last_visit_date,
          p.next_appt,
          p.notes,
          p.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO health_providers (id,provider_name,type,specialties,status,address,phone,rating_score,last_visit_date,next_appt,notes,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        p.id,
        p.provider_name,
        p.type,
        JSON.stringify(p.specialties),
        p.status,
        p.address,
        p.phone,
        p.rating_score,
        p.last_visit_date,
        p.next_appt,
        p.notes,
        p.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert provider:", err);
    throw new Error(
      `Failed to save provider: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteProvider(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM health_providers WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM health_providers WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete provider:", err);
    throw new Error(
      `Failed to delete provider: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Appointments ----------

const APPT_COLS =
  "id,event_name,type,date,category,status,provider_id,content,notes,created_at";

function rowToAppointment(row: Record<string, any>): Appointment {
  return {
    id: row.id,
    event_name: row.event_name,
    type: row.type,
    date: row.date,
    category: row.category,
    status: row.status,
    provider_id: row.provider_id,
    content: row.content,
    notes: row.notes,
    created_at: row.created_at,
  };
}

export async function getAppointments(): Promise<Appointment[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${APPT_COLS} FROM appointments ORDER BY date DESC`,
      );
      return rows.map(rowToAppointment);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${APPT_COLS} FROM appointments ORDER BY date DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToAppointment,
    );
  } catch (err) {
    console.error("Failed to get appointments:", err);
    return [];
  }
}

export async function upsertAppointment(a: Appointment): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO appointments (id,event_name,type,date,category,status,provider_id,content,notes,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          a.id,
          a.event_name,
          a.type,
          a.date,
          a.category,
          a.status,
          a.provider_id,
          a.content,
          a.notes,
          a.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO appointments (id,event_name,type,date,category,status,provider_id,content,notes,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        a.id,
        a.event_name,
        a.type,
        a.date,
        a.category,
        a.status,
        a.provider_id,
        a.content,
        a.notes,
        a.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert appointment:", err);
    throw new Error(
      `Failed to save appointment: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteAppointment(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM appointments WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM appointments WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete appointment:", err);
    throw new Error(
      `Failed to delete appointment: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Tasks ----------

const TASK_COLS =
  "id,task_name,status,archive,category,energy_cost,parent_item,due_date,created_at";

function rowToTask(row: Record<string, any>): Task {
  return {
    id: row.id,
    task_name: row.task_name,
    status: row.status,
    archive: intToBool(row.archive),
    category: row.category,
    energy_cost: row.energy_cost,
    parent_item: row.parent_item,
    due_date: row.due_date,
    created_at: row.created_at,
  };
}

export async function getTasks(): Promise<Task[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${TASK_COLS} FROM tasks ORDER BY created_at DESC`,
      );
      return rows.map(rowToTask);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${TASK_COLS} FROM tasks ORDER BY created_at DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToTask);
  } catch (err) {
    console.error("Failed to get tasks:", err);
    return [];
  }
}

export async function upsertTask(t: Task): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO tasks (id,task_name,status,archive,category,energy_cost,parent_item,due_date,created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [
          t.id,
          t.task_name,
          t.status,
          boolToInt(t.archive),
          t.category,
          t.energy_cost,
          t.parent_item,
          t.due_date,
          t.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO tasks (id,task_name,status,archive,category,energy_cost,parent_item,due_date,created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        t.id,
        t.task_name,
        t.status,
        boolToInt(t.archive),
        t.category,
        t.energy_cost,
        t.parent_item,
        t.due_date,
        t.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert task:", err);
    throw new Error(
      `Failed to save task: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteTask(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM tasks WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM tasks WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete task:", err);
    throw new Error(
      `Failed to delete task: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Reminders ----------

const REM_COLS =
  "id,reminder_type,title,message,reminder_at,repeat,enabled,medication_id,appointment_id,created_at";

function rowToReminder(row: Record<string, any>): Reminder {
  return {
    id: row.id,
    reminder_type: row.reminder_type,
    title: row.title,
    message: row.message,
    reminder_at: row.reminder_at,
    repeat: row.repeat,
    enabled: intToBool(row.enabled),
    medication_id: row.medication_id,
    appointment_id: row.appointment_id,
    created_at: row.created_at,
  };
}

export async function getReminders(): Promise<Reminder[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${REM_COLS} FROM reminders ORDER BY reminder_at ASC`,
      );
      return rows.map(rowToReminder);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${REM_COLS} FROM reminders ORDER BY reminder_at ASC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToReminder);
  } catch (err) {
    console.error("Failed to get reminders:", err);
    return [];
  }
}

export async function getEnabledReminders(): Promise<Reminder[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${REM_COLS} FROM reminders WHERE enabled = 1 ORDER BY reminder_at ASC`,
      );
      return rows.map(rowToReminder);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${REM_COLS} FROM reminders WHERE enabled = 1 ORDER BY reminder_at ASC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToReminder);
  } catch (err) {
    console.error("Failed to get enabled reminders:", err);
    return [];
  }
}

export async function upsertReminder(r: Reminder): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO reminders (id,reminder_type,title,message,reminder_at,repeat,enabled,medication_id,appointment_id,created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          r.id,
          r.reminder_type,
          r.title,
          r.message,
          r.reminder_at,
          r.repeat,
          boolToInt(r.enabled),
          r.medication_id,
          r.appointment_id,
          r.created_at,
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO reminders (id,reminder_type,title,message,reminder_at,repeat,enabled,medication_id,appointment_id,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        r.id,
        r.reminder_type,
        r.title,
        r.message,
        r.reminder_at,
        r.repeat,
        boolToInt(r.enabled),
        r.medication_id,
        r.appointment_id,
        r.created_at,
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert reminder:", err);
    throw new Error(
      `Failed to save reminder: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteReminder(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM reminders WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM reminders WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete reminder:", err);
    throw new Error(
      `Failed to delete reminder: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- Journals ----------

const JNL_COLS =
  "id,title,content,source,audio_file_name,tags,date,mood,created_at,updated_at";

function rowToJournalEntry(row: Record<string, any>): JournalEntry {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    source: row.source,
    audioFileName: row.audio_file_name,
    tags: parseJSON(row.tags, []),
    date: row.date,
    mood: row.mood,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getJournals(
  startDate?: string,
  endDate?: string,
): Promise<JournalEntry[]> {
  try {
    if (isTauri()) {
      let sql = `SELECT ${JNL_COLS} FROM journals`;
      const params: any[] = [];
      if (startDate && endDate) {
        sql += " WHERE date BETWEEN ? AND ?";
        params.push(startDate, endDate);
      } else if (startDate) {
        sql += " WHERE date >= ?";
        params.push(startDate);
      }
      sql += " ORDER BY date DESC, created_at DESC";
      const rows = await tauriQuery<Record<string, any>>(sql, params);
      return rows.map(rowToJournalEntry);
    }
    const d = await getDatabase();
    let sql = `SELECT ${JNL_COLS} FROM journals`;
    const params: any[] = [];
    if (startDate && endDate) {
      sql += " WHERE date BETWEEN ? AND ?";
      params.push(startDate, endDate);
    } else if (startDate) {
      sql += " WHERE date >= ?";
      params.push(startDate);
    }
    sql += " ORDER BY date DESC, created_at DESC";
    const result = d.exec(sql, params);
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(
      rowToJournalEntry,
    );
  } catch (err) {
    console.error("Failed to get journals:", err);
    return [];
  }
}

export async function upsertJournal(entry: JournalEntry): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        `INSERT OR REPLACE INTO journals (id,title,content,source,audio_file_name,tags,date,mood,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          entry.id,
          entry.title,
          entry.content,
          entry.source,
          entry.audioFileName,
          JSON.stringify(entry.tags),
          entry.date,
          entry.mood,
          entry.created_at,
          new Date().toISOString(),
        ],
      );
      return;
    }
    const d = await getDatabase();
    d.run(
      `INSERT OR REPLACE INTO journals (id,title,content,source,audio_file_name,tags,date,mood,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        entry.id,
        entry.title,
        entry.content,
        entry.source,
        entry.audioFileName,
        JSON.stringify(entry.tags),
        entry.date,
        entry.mood,
        entry.created_at,
        new Date().toISOString(),
      ],
    );
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert journal:", err);
    throw new Error(
      `Failed to save journal: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteJournal(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM journals WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM journals WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete journal:", err);
    throw new Error(
      `Failed to delete journal: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- App settings (DB-backed persistence) ----------

/**
 * Durable key/value settings store (theme, MIA, accessibility, feed URLs,
 * custom boredom activities). Backed by the app_settings table so values
 * survive regardless of webview localStorage behavior (origin splits
 * between browser dev hosts, WebView2 profile resets, etc.). Callers keep
 * a localStorage mirror for synchronous first paint; see appSettings.ts.
 */
export async function getAppSetting(key: string): Promise<string | null> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        "SELECT value FROM app_settings WHERE key = ?",
        [key],
      );
      return rows.length > 0 ? (rows[0].value as string) : null;
    }
    const d = await getDatabase();
    const result = d.exec("SELECT value FROM app_settings WHERE key = ?", [key]);
    if (result.length === 0 || result[0].values.length === 0) return null;
    return result[0].values[0][0] as string;
  } catch (err) {
    console.error("Failed to get app setting:", err);
    return null;
  }
}

export async function deleteAppSetting(key: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM app_settings WHERE key = ?", [key]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM app_settings WHERE key = ?", [key]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete app setting:", err);
  }
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute(
        "INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)",
        [key, value],
      );
      return;
    }
    const d = await getDatabase();
    d.run("INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)", [
      key,
      value,
    ]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to set app setting:", err);
  }
}

// ---------- Resources (Phase 10) ----------

const RES_COLS =
  "id,title,url,description,category,tags,created_at,updated_at";

function rowToResource(row: Record<string, any>): Resource {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    description: row.description,
    category: row.category,
    tags: parseJSON(row.tags, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getResources(): Promise<Resource[]> {
  try {
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${RES_COLS} FROM resources ORDER BY created_at DESC`,
        [],
      );
      return rows.map(rowToResource);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${RES_COLS} FROM resources ORDER BY created_at DESC`,
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToResource);
  } catch (err) {
    console.error("Failed to get resources:", err);
    return [];
  }
}

export async function upsertResource(resource: Resource): Promise<void> {
  try {
    // Defense in depth (audit L1): never persist non-http(s) URLs
    // (e.g. a javascript: link from a hostile feed) as clickable links.
    const safeUrl =
      resource.url && isSafeHttpUrl(resource.url) ? resource.url : "";
    const params = [
      resource.id,
      resource.title,
      safeUrl,
      resource.description,
      resource.category,
      JSON.stringify(resource.tags),
      resource.created_at,
      new Date().toISOString(),
    ];
    const sql = `INSERT OR REPLACE INTO resources (${RES_COLS})
         VALUES (?,?,?,?,?,?,?,?)`;
    if (isTauri()) {
      await tauriExecute(sql, params);
      return;
    }
    const d = await getDatabase();
    d.run(sql, params);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert resource:", err);
    throw new Error(
      `Failed to save resource: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function deleteResource(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM resources WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM resources WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete resource:", err);
    throw new Error(
      `Failed to delete resource: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ---------- RSS article cache (Phase 10) ----------

const RSS_COLS =
  "id,feed_url,title,link,summary,published_at,fetched_at,is_read";

/** Stable article id from its link (djb2 hex). Pure; unit-tested. */
export function rssArticleId(link: string): string {
  let hash = 5381;
  for (let i = 0; i < link.length; i++) {
    hash = ((hash << 5) + hash + link.charCodeAt(i)) >>> 0;
  }
  return `rss-${hash.toString(16)}`;
}

function rowToRssArticle(row: Record<string, any>): RssArticle {
  return {
    id: row.id,
    feed_url: row.feed_url,
    title: row.title,
    link: row.link,
    summary: row.summary,
    published_at: row.published_at ?? null,
    fetched_at: row.fetched_at,
    is_read: intToBool(Number(row.is_read)),
  };
}

export async function upsertRssArticles(articles: RssArticle[]): Promise<void> {
  if (articles.length === 0) return;
  try {
    const sql = `INSERT OR REPLACE INTO rss_articles (${RSS_COLS})
         VALUES (?,?,?,?,?,?,?,?)`;
    if (isTauri()) {
      for (const a of articles) {
        await tauriExecute(sql, [
          a.id, a.feed_url, a.title, a.link, a.summary,
          a.published_at, a.fetched_at, boolToInt(a.is_read),
        ]);
      }
      return;
    }
    const d = await getDatabase();
    for (const a of articles) {
      d.run(sql, [
        a.id, a.feed_url, a.title, a.link, a.summary,
        a.published_at, a.fetched_at, boolToInt(a.is_read),
      ]);
    }
    await saveToIDB();
  } catch (err) {
    console.error("Failed to upsert RSS articles:", err);
    throw new Error(
      `Failed to cache RSS articles: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function getRssArticles(feedUrl?: string): Promise<RssArticle[]> {
  try {
    const where = feedUrl ? " WHERE feed_url = ?" : "";
    const order = " ORDER BY COALESCE(published_at, fetched_at) DESC, fetched_at DESC";
    if (isTauri()) {
      const rows = await tauriQuery<Record<string, any>>(
        `SELECT ${RSS_COLS} FROM rss_articles${where}${order}`,
        feedUrl ? [feedUrl] : [],
      );
      return rows.map(rowToRssArticle);
    }
    const d = await getDatabase();
    const result = d.exec(
      `SELECT ${RSS_COLS} FROM rss_articles${where}${order}`,
      feedUrl ? [feedUrl] : [],
    );
    if (result.length === 0) return [];
    return rowsToObjects(result[0].values, result[0].columns).map(rowToRssArticle);
  } catch (err) {
    console.error("Failed to get RSS articles:", err);
    return [];
  }
}

export async function markRssArticleRead(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("UPDATE rss_articles SET is_read = 1 WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("UPDATE rss_articles SET is_read = 1 WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to mark RSS article read:", err);
  }
}

export async function deleteRssArticle(id: string): Promise<void> {
  try {
    if (isTauri()) {
      await tauriExecute("DELETE FROM rss_articles WHERE id = ?", [id]);
      return;
    }
    const d = await getDatabase();
    d.run("DELETE FROM rss_articles WHERE id = ?", [id]);
    await saveToIDB();
  } catch (err) {
    console.error("Failed to delete RSS article:", err);
  }
}

// ---------- sql.js helpers (dev only) ----------

function rowsToObjects(rows: any[][], columns: string[]): Record<string, any>[] {
  return rows.map((row) => {
    const obj: Record<string, any> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}
