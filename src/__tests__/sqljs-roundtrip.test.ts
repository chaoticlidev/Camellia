/**
 * Real sql.js round-trip tests.
 *
 * These tests create an in-memory sql.js database, run the schema,
 * and verify that data survives INSERT → SELECT round-trips correctly.
 * This validates the schema, boolean handling, JSON array serialization,
 * date filtering, and the clear-all-data pattern.
 *
 * Unlike storage.test.ts (which mocks the storage module), this test
 * uses REAL sql.js to exercise the actual DB layer.
 */

import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import initSqlJs, { SqlJsStatic, Database } from "sql.js";
import { SCHEMA_SQL } from "../db/schema";

let SQL: SqlJsStatic;
let db: Database;

beforeAll(async () => {
  SQL = await initSqlJs({
    locateFile: (file: string) => {
      // Use the project's WASM file
      return new URL(`../../node_modules/sql.js/dist/${file}`, import.meta.url).href;
    },
  });
  db = new SQL.Database();
  db.run(SCHEMA_SQL);
});

describe("sql.js in-memory database round-trips", () => {
  // ---------- Daily Log ----------

  it("inserts and selects a daily log with boolean and JSON array", () => {
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, sleep_hours, sleep_quality, pain, symptoms, mood, daily_state, entry_status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "dl-1",
        "2026-07-15",
        "Normal Level of Energy",
        1, // meds_taken: boolean as int
        7.5,
        "Good Sleep",
        "No Pain",
        JSON.stringify(["Fatigue", "Brain Fog"]),
        "Good Mood",
        "Baseline",
        "Logged",
        null,
        "2026-07-15T00:00:00",
        "2026-07-15T00:00:00",
      ],
    );

    const result = db.exec("SELECT * FROM daily_log WHERE id = 'dl-1'");
    expect(result.length).toBe(1);
    expect(result[0].values.length).toBe(1);

    const row = result[0].values[0];
    const cols = result[0].columns;
    const idIdx = cols.indexOf("id");
    const medsIdx = cols.indexOf("meds_taken");
    const symptomsIdx = cols.indexOf("symptoms");
    const dateIdx = cols.indexOf("date");

    expect(row[idIdx]).toBe("dl-1");
    expect(row[dateIdx]).toBe("2026-07-15");
    // Boolean stored as integer 1
    expect(row[medsIdx]).toBe(1);
    // JSON array stored as string
    expect(row[symptomsIdx]).toBe(JSON.stringify(["Fatigue", "Brain Fog"]));
  });

  it("daily log date filtering works", () => {
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-filter-a', '2026-07-01', 'High Energy', 0, 'No Pain', '[]', 'Good Mood', 'Baseline', 'Logged', '2026-07-01T00:00:00', '2026-07-01T00:00:00')`,
    );
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-filter-b', '2026-07-20', 'Low Energy All Day', 0, 'Severe Pain', '[]', 'Awful Mood', 'Flare Day', 'Logged', '2026-07-20T00:00:00', '2026-07-20T00:00:00')`,
    );

    // Query between July 1 and July 15
    const between = db.exec(
      "SELECT id, date FROM daily_log WHERE date BETWEEN ? AND ? ORDER BY date ASC",
      ["2026-07-01", "2026-07-15"],
    );
    const ids = between[0].values.map((r: any[]) => r[0]);
    expect(ids).toContain("dl-filter-a");
    expect(ids).not.toContain("dl-filter-b");
  });

  it("boolean false round-trips correctly", () => {
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-bool', '2026-07-16', 'Normal Level of Energy', 0, 'No Pain', '[]', 'Good Mood', 'Baseline', 'Logged', '2026-07-16T00:00:00', '2026-07-16T00:00:00')`,
    );
    const result = db.exec("SELECT meds_taken FROM daily_log WHERE id = 'dl-bool'");
    expect(result[0].values[0][0]).toBe(0);
  });

  // ---------- Blood Pressure ----------

  it("inserts and selects blood pressure", () => {
    db.run(
      `INSERT INTO blood_pressure (id, date_tag, measured_at, systolic, diastolic, pulse, state, medicine, symptoms, time_tag, taken_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "bp-1",
        "@Test",
        "2026-07-15T08:00:00",
        145,
        95,
        72,
        "Sitting",
        0,
        JSON.stringify(["No Symptoms"]),
        "Morning",
        "Self",
        "2026-07-15T08:00:00",
      ],
    );

    const result = db.exec("SELECT systolic, diastolic, medicine, symptoms FROM blood_pressure WHERE id = 'bp-1'");
    expect(result[0].values[0][0]).toBe(145);
    expect(result[0].values[0][1]).toBe(95);
    expect(result[0].values[0][2]).toBe(0); // medicine=false as int
    expect(result[0].values[0][3]).toBe(JSON.stringify(["No Symptoms"])); // JSON string
  });

  // ---------- Chronic Symptom ----------

  it("inserts and selects chronic symptom with JSON arrays", () => {
    db.run(
      `INSERT INTO chronic_symptoms (id, chronic_symptom, category, status, frequency, typical_severity, relief_measures, worsening_factors, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "cs-1",
        "PEM",
        "Multi Category",
        "Active and Flaring",
        "Triggered Only",
        "Severe",
        JSON.stringify(["Rest and Pacing"]),
        JSON.stringify(["Physical Exertion", "Cognitive Exertion"]),
        "2026-01-01T00:00:00",
      ],
    );

    const result = db.exec("SELECT relief_measures, worsening_factors FROM chronic_symptoms WHERE id = 'cs-1'");
    const reliefRaw = result[0].values[0][0] as string;
    const worsenRaw = result[0].values[0][1] as string;
    expect(JSON.parse(reliefRaw)).toEqual(["Rest and Pacing"]);
    expect(JSON.parse(worsenRaw)).toEqual(["Physical Exertion", "Cognitive Exertion"]);
  });

  // ---------- Trigger ----------

  it("inserts and selects trigger", () => {
    db.run(
      `INSERT INTO triggers (id, trigger_event, date, category, intensity, frequency, associated_factors, location, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "tr-1",
        "Loud noise",
        "2026-07-15",
        "Environmental",
        "High",
        "Occasionally",
        JSON.stringify(["Stress", "Lack of Sleep"]),
        "Home",
        "2026-07-15T00:00:00",
      ],
    );

    const result = db.exec("SELECT trigger_event, intensity, associated_factors FROM triggers WHERE id = 'tr-1'");
    expect(result[0].values[0][0]).toBe("Loud noise");
    expect(result[0].values[0][1]).toBe("High");
    expect(JSON.parse(result[0].values[0][2] as string)).toEqual(["Stress", "Lack of Sleep"]);
  });

  // ---------- Medication ----------

  it("inserts and selects medication", () => {
    db.run(
      `INSERT INTO medications (id, medication_name, dosage, frequency, started_taking, with_food, status, side_effects, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "med-1",
        "Propranolol",
        "25mg",
        "Twice daily",
        "2026-01-15",
        1,
        "Active",
        JSON.stringify(["Dizziness", "Fatigue"]),
        "2026-01-01T00:00:00",
      ],
    );

    const result = db.exec("SELECT medication_name, dosage, with_food, side_effects FROM medications WHERE id = 'med-1'");
    expect(result[0].values[0][0]).toBe("Propranolol");
    expect(result[0].values[0][1]).toBe("25mg");
    expect(result[0].values[0][2]).toBe(1); // with_food=true
    expect(JSON.parse(result[0].values[0][3] as string)).toEqual(["Dizziness", "Fatigue"]);
  });

  // ---------- Condition ----------

  it("inserts and selects condition", () => {
    db.run(
      `INSERT INTO conditions (id, condition_name, diagnostic_code, date_diagnosed, health_status, category, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        "cond-1",
        "POTS",
        "G90.3",
        "2025-06-01",
        "Active",
        "Cardiovascular",
        "2026-01-01T00:00:00",
      ],
    );

    const result = db.exec("SELECT condition_name, diagnostic_code, health_status, category FROM conditions WHERE id = 'cond-1'");
    expect(result[0].values[0][0]).toBe("POTS");
    expect(result[0].values[0][1]).toBe("G90.3");
    expect(result[0].values[0][2]).toBe("Active");
    expect(result[0].values[0][3]).toBe("Cardiovascular");
  });

  // ---------- Health Provider ----------

  it("inserts and selects provider with JSON specialties", () => {
    db.run(
      `INSERT INTO health_providers (id, provider_name, type, specialties, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        "prov-1",
        "Dr. Smith",
        "Primary Care",
        JSON.stringify(["Primary Care", "Internal Medicine"]),
        "Currently Seeing",
        "2026-01-01T00:00:00",
      ],
    );

    const result = db.exec("SELECT provider_name, type, specialties FROM health_providers WHERE id = 'prov-1'");
    expect(result[0].values[0][0]).toBe("Dr. Smith");
    expect(JSON.parse(result[0].values[0][2] as string)).toEqual(["Primary Care", "Internal Medicine"]);
  });

  // ---------- Appointment ----------

  it("inserts and selects appointment", () => {
    db.run(
      `INSERT INTO appointments (id, event_name, type, date, category, status, provider_id, content, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "appt-1",
        "Checkup",
        "Appointment",
        "2026-08-01",
        "Medical Appt",
        "Upcoming",
        "prov-1",
        null,
        null,
        "2026-07-15T00:00:00",
      ],
    );

    const result = db.exec("SELECT event_name, type, date, category, status FROM appointments WHERE id = 'appt-1'");
    expect(result[0].values[0][0]).toBe("Checkup");
    expect(result[0].values[0][1]).toBe("Appointment");
    expect(result[0].values[0][2]).toBe("2026-08-01");
    expect(result[0].values[0][3]).toBe("Medical Appt");
    expect(result[0].values[0][4]).toBe("Upcoming");
  });

  // ---------- Task ----------

  it("inserts and selects task with boolean archive", () => {
    db.run(
      `INSERT INTO tasks (id, task_name, status, archive, category, energy_cost, due_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "task-1",
        "Pick up prescription",
        "Not Started",
        0,
        "For Current Me",
        "Little Energy Needed",
        "2026-07-20",
        "2026-07-15T00:00:00",
      ],
    );

    const result = db.exec("SELECT task_name, status, archive, category, energy_cost, due_date FROM tasks WHERE id = 'task-1'");
    expect(result[0].values[0][0]).toBe("Pick up prescription");
    expect(result[0].values[0][1]).toBe("Not Started");
    expect(result[0].values[0][2]).toBe(0); // archive=false
    expect(result[0].values[0][3]).toBe("For Current Me");
    expect(result[0].values[0][4]).toBe("Little Energy Needed");
    expect(result[0].values[0][5]).toBe("2026-07-20");
  });
});

describe("sql.js update and delete operations", () => {
  beforeEach(() => {
    // Re-create tables to get a clean state
    db.run("DELETE FROM daily_log");
    db.run("DELETE FROM blood_pressure");
    db.run("DELETE FROM tasks");
  });

  it("upserts replace existing data (INSERT OR REPLACE)", () => {
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-upd', '2026-07-15', 'Low Energy All Day', 0, 'Severe Pain', '[]', 'Awful Mood', 'Flare Day', 'Logged', '2026-07-15T00:00:00', '2026-07-15T00:00:00')`,
    );

    // Replace with new values (same id, different date would fail UNIQUE constraint)
    // Use UPDATE instead since date is UNIQUE
    db.run(
      `UPDATE daily_log SET energy = 'High Energy', pain = 'No Pain', mood = 'Good Mood', daily_state = 'Baseline', updated_at = ? WHERE id = ?`,
      ["2026-07-16T00:00:00", "dl-upd"],
    );

    const result = db.exec("SELECT energy, pain, mood, daily_state FROM daily_log WHERE id = 'dl-upd'");
    expect(result[0].values[0][0]).toBe("High Energy");
    expect(result[0].values[0][1]).toBe("No Pain");
    expect(result[0].values[0][2]).toBe("Good Mood");
    expect(result[0].values[0][3]).toBe("Baseline");
  });

  it("deletes a row", () => {
    db.run(
      `INSERT INTO tasks (id, task_name, status, archive, category, energy_cost, created_at)
       VALUES ('task-del', 'Delete me', 'Not Started', 0, 'For Current Me', 'Little Energy Needed', '2026-07-15T00:00:00')`,
    );

    let result = db.exec("SELECT COUNT(*) as cnt FROM tasks WHERE id = 'task-del'");
    expect(result[0].values[0][0]).toBe(1);

    db.run("DELETE FROM tasks WHERE id = 'task-del'");

    result = db.exec("SELECT COUNT(*) as cnt FROM tasks WHERE id = 'task-del'");
    expect(result[0].values[0][0]).toBe(0);
  });

  it("handles empty JSON arrays correctly", () => {
    db.run(
      `INSERT INTO blood_pressure (id, date_tag, measured_at, systolic, diastolic, pulse, state, medicine, symptoms, time_tag, taken_by, created_at)
       VALUES ('bp-empty', '@Test', '2026-07-15T08:00:00', 120, 80, 70, 'Sitting', 0, '[]', 'Morning', 'Self', '2026-07-15T08:00:00')`,
    );

    const result = db.exec("SELECT symptoms FROM blood_pressure WHERE id = 'bp-empty'");
    expect(JSON.parse(result[0].values[0][0] as string)).toEqual([]);
  });
});

describe("clearAllData pattern (DROP + re-run schema)", () => {
  it("drops tables and re-creates schema without error", () => {
    // Insert some data
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-clear', '2026-07-15', 'Normal Level of Energy', 1, 'No Pain', '[]', 'Good Mood', 'Baseline', 'Logged', '2026-07-15T00:00:00', '2026-07-15T00:00:00')`,
    );

    const tables = [
      "daily_log", "blood_pressure", "chronic_symptoms", "triggers",
      "medications", "conditions", "health_providers", "appointments", "tasks",
      "reminders", "journals", "resources", "rss_articles", "app_settings",
      "medication_symptoms", "trigger_symptoms", "daily_log_symptoms",
      "condition_medications", "condition_providers",
    ];
    for (const table of tables) {
      db.run(`DROP TABLE IF EXISTS ${table}`);
    }
    const indexes = [
      "idx_daily_log_date", "idx_bp_measured_at", "idx_bp_date_tag",
      "idx_medications_status", "idx_conditions_status",
      "idx_appointments_date", "idx_tasks_status",
      "idx_reminders_at", "idx_reminders_enabled",
      "idx_journals_date", "idx_resources_category",
      "idx_rss_articles_feed", "idx_rss_articles_fetched",
    ];
    for (const idx of indexes) {
      db.run(`DROP INDEX IF EXISTS ${idx}`);
    }

    // Verify tables are gone (exec returns empty array when no tables)
    const tablesResult = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    expect(tablesResult.length).toBe(0);

    // Re-run schema
    db.run(SCHEMA_SQL);

    // Verify tables exist again
    const tablesAfter = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    const tableNames = tablesAfter[0].values.map((r: any[]) => r[0]);
    expect(tableNames).toContain("daily_log");
    expect(tableNames).toContain("blood_pressure");
    expect(tableNames).toContain("tasks");
    expect(tableNames).toContain("medication_symptoms");
    expect(tableNames).toContain("condition_providers");

    // Verify we can insert into re-created tables
    db.run(
      `INSERT INTO daily_log (id, date, energy, meds_taken, pain, symptoms, mood, daily_state, entry_status, created_at, updated_at)
       VALUES ('dl-after-clear', '2026-07-16', 'High Energy', 0, 'No Pain', '[]', 'Good Mood', 'Baseline', 'Logged', '2026-07-16T00:00:00', '2026-07-16T00:00:00')`,
    );
    const reinsert = db.exec("SELECT id FROM daily_log WHERE id = 'dl-after-clear'");
    expect(reinsert[0].values[0][0]).toBe("dl-after-clear");
  });
});
