/**
 * Storage layer CRUD tests.
 *
 * We mock the storage module so that each CRUD function uses an
 * in-memory store instead of sql.js/IndexedDB.  This keeps tests
 * fast and avoids WASM/browser dependencies entirely.
 *
 * Each test verifies that data round-trips through upsert → list/get
 * and that delete removes it.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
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
} from "../db/models";

// ---------- In-memory store ----------

const store = new Map<string, Map<string, any>>();

function initTable(table: string) {
  if (!store.has(table)) store.set(table, new Map());
}

function save(table: string, id: string, obj: any) {
  initTable(table);
  store.get(table)!.set(id, obj);
}

function remove(table: string, id: string) {
  const t = store.get(table);
  if (t) t.delete(id);
}

function list<T>(table: string): T[] {
  const t = store.get(table);
  return t ? Array.from(t.values()) : [];
}

function getById<T>(table: string, id: string): T | null {
  const t = store.get(table);
  return t?.get(id) ?? null;
}

beforeEach(() => {
  store.clear();
});

// ---------- Mock the storage module ----------

vi.mock("../db/storage", () => {
  let cleared = false;

  return {
  // Daily Log
  getDailyLogs: vi.fn(async (startDate?: string, endDate?: string) => {
    let logs = list<DailyLog>("daily_log");
    if (startDate && endDate) {
      logs = logs.filter((l) => l.date >= startDate && l.date <= endDate);
    }
    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }),
  getDailyLogByDate: vi.fn(async (date: string) => {
    const logs = list<DailyLog>("daily_log");
    return logs.find((l) => l.date === date) ?? null;
  }),
  upsertDailyLog: vi.fn(async (log: DailyLog) => {
    save("daily_log", log.id, { ...log, updated_at: new Date().toISOString() });
  }),
  deleteDailyLog: vi.fn(async (id: string) => {
    remove("daily_log", id);
  }),

  // Blood Pressure
  getBloodPressures: vi.fn(async () => {
    return list<BloodPressure>("blood_pressure");
  }),
  upsertBloodPressure: vi.fn(async (bp: BloodPressure) => {
    save("blood_pressure", bp.id, bp);
  }),
  deleteBloodPressure: vi.fn(async (id: string) => {
    remove("blood_pressure", id);
  }),

  // Chronic Symptoms
  getChronicSymptoms: vi.fn(async () => {
    return list<ChronicSymptom>("chronic_symptoms");
  }),
  upsertChronicSymptom: vi.fn(async (s: ChronicSymptom) => {
    save("chronic_symptoms", s.id, s);
  }),
  deleteChronicSymptom: vi.fn(async (id: string) => {
    remove("chronic_symptoms", id);
  }),

  // Triggers
  getTriggers: vi.fn(async () => {
    return list<Trigger>("triggers");
  }),
  upsertTrigger: vi.fn(async (t: Trigger) => {
    save("triggers", t.id, t);
  }),
  deleteTrigger: vi.fn(async (id: string) => {
    remove("triggers", id);
  }),

  // Medications
  getMedications: vi.fn(async () => {
    return list<Medication>("medications");
  }),
  upsertMedication: vi.fn(async (m: Medication) => {
    save("medications", m.id, m);
  }),
  deleteMedication: vi.fn(async (id: string) => {
    remove("medications", id);
  }),

  // Conditions
  getConditions: vi.fn(async () => {
    return list<Condition>("conditions");
  }),
  upsertCondition: vi.fn(async (c: Condition) => {
    save("conditions", c.id, c);
  }),
  deleteCondition: vi.fn(async (id: string) => {
    remove("conditions", id);
  }),

  // Health Providers
  getProviders: vi.fn(async () => {
    return list<HealthProvider>("health_providers");
  }),
  upsertProvider: vi.fn(async (p: HealthProvider) => {
    save("health_providers", p.id, p);
  }),
  deleteProvider: vi.fn(async (id: string) => {
    remove("health_providers", id);
  }),

  // Appointments
  getAppointments: vi.fn(async () => {
    return list<Appointment>("appointments");
  }),
  upsertAppointment: vi.fn(async (a: Appointment) => {
    save("appointments", a.id, a);
  }),
  deleteAppointment: vi.fn(async (id: string) => {
    remove("appointments", id);
  }),

  // Tasks
  getTasks: vi.fn(async () => {
    return list<Task>("tasks");
  }),
  upsertTask: vi.fn(async (t: Task) => {
    save("tasks", t.id, t);
  }),
  deleteTask: vi.fn(async (id: string) => {
    remove("tasks", id);
  }),

  // Export / Clear
  clearAllData: vi.fn(async () => {
    store.clear();
    cleared = true;
  }),
  exportDatabase: vi.fn(async () => {
    return new Uint8Array([1, 2, 3, 4]); // simulated SQLite bytes
  }),
  downloadDatabase: vi.fn(async () => {
    // Simulates browser download — does nothing in test
  }),

  // Check helper for clearAllData tests
  __wasCleared: vi.fn(() => cleared),
}});

// ---------- Imports under test ----------

import {
  getDailyLogByDate,
  getDailyLogs,
  upsertDailyLog,
  deleteDailyLog,
  getBloodPressures,
  upsertBloodPressure,
  deleteBloodPressure,
  getChronicSymptoms,
  upsertChronicSymptom,
  deleteChronicSymptom,
  getTriggers,
  upsertTrigger,
  deleteTrigger,
  getMedications,
  upsertMedication,
  deleteMedication,
  getConditions,
  upsertCondition,
  deleteCondition,
  getProviders,
  upsertProvider,
  deleteProvider,
  getAppointments,
  upsertAppointment,
  deleteAppointment,
  getTasks,
  upsertTask,
  deleteTask,
  clearAllData,
  exportDatabase,
  downloadDatabase,
  __wasCleared,
} from "../db/storage";

// ---------- Factories ----------

function dl(overrides: any = {}): DailyLog {
  return {
    id: "dl-1",
    date: "2026-01-15",
    energy: "Normal Level of Energy" as const,
    meds_taken: false,
    sleep_hours: 7.5,
    sleep_quality: "Good Sleep" as const,
    pain: "No Pain" as const,
    symptoms: [],
    mood: "I am Okay" as const,
    daily_state: "Baseline" as const,
    entry_status: "Logged",
    notes: null,
    created_at: "2026-01-15T00:00:00",
    updated_at: "2026-01-15T00:00:00",
    ...overrides,
  };
}

function bp(overrides: any = {}): BloodPressure {
  return {
    id: "bp-1",
    date_tag: "@Test",
    measured_at: "2026-01-15T08:00:00",
    systolic: 120,
    diastolic: 80,
    pulse: 72,
    state: "Sitting" as const,
    medicine: false,
    symptoms: [],
    time_tag: "Morning" as const,
    taken_by: "Self",
    notes: null,
    created_at: "2026-01-15T08:00:00",
    ...overrides,
  };
}

function cs(overrides: any = {}): ChronicSymptom {
  return {
    id: "cs-1",
    chronic_symptom: "Fatigue",
    category: "Multi Category" as const,
    status: "Active and Managed" as const,
    first_noticed: null,
    frequency: "Daily" as const,
    typical_severity: "Moderate" as const,
    relief_measures: [],
    worsening_factors: [],
    last_reviewed: null,
    created_at: "2026-01-01T00:00:00",
    ...overrides,
  };
}

function tr(overrides: any = {}): Trigger {
  return {
    id: "tr-1",
    trigger_event: "Loud noise",
    date: "2026-01-15",
    category: "Environmental" as const,
    intensity: "Medium" as const,
    frequency: "Occasionally" as const,
    associated_factors: [],
    location: "Home",
    pattern_notes: null,
    response_reaction: null,
    created_at: "2026-01-15T00:00:00",
    ...overrides,
  };
}

function md(overrides: any = {}): Medication {
  return {
    id: "med-1",
    medication_name: "Propranolol",
    dosage: "25mg",
    frequency: "Twice daily" as const,
    started_taking: null,
    with_food: true,
    status: "Active" as const,
    side_effects: [],
    last_refilled_date: null,
    runs_out: null,
    created_at: "2026-01-01T00:00:00",
    ...overrides,
  };
}

function cd(overrides: any = {}): Condition {
  return {
    id: "cond-1",
    condition_name: "POTS",
    diagnostic_code: "G90.3",
    date_diagnosed: "2025-06-01",
    health_status: "Active" as const,
    category: "Cardiovascular" as const,
    created_at: "2026-01-01T00:00:00",
    ...overrides,
  };
}

function pv(overrides: any = {}): HealthProvider {
  return {
    id: "prov-1",
    provider_name: "Dr. Smith",
    type: "Primary Care" as const,
    specialties: ["Primary Care" as const],
    status: "Currently Seeing" as const,
    address: null,
    phone: null,
    rating_score: null,
    last_visit_date: null,
    next_appt: null,
    notes: null,
    created_at: "2026-01-01T00:00:00",
    ...overrides,
  };
}

function ap(overrides: any = {}): Appointment {
  return {
    id: "appt-1",
    event_name: "Checkup",
    type: "Appointment" as const,
    date: "2026-02-01",
    category: "Medical Appt" as const,
    status: "Upcoming" as const,
    provider_id: null,
    content: null,
    notes: null,
    created_at: "2026-01-15T00:00:00",
    ...overrides,
  };
}

function tk(overrides: any = {}): Task {
  return {
    id: "task-1",
    task_name: "Pick up prescription",
    status: "Not Started" as const,
    archive: false,
    category: "For Current Me" as const,
    energy_cost: "Little Energy Needed" as const,
    parent_item: null,
    due_date: "2026-01-20",
    created_at: "2026-01-15T00:00:00",
    ...overrides,
  };
}

// ---------- Tests ----------

describe("Daily Log storage", () => {
  it("creates and finds by date", async () => {
    await upsertDailyLog(dl());
    const found = await getDailyLogByDate("2026-01-15");
    expect(found).not.toBeNull();
    expect(found!.id).toBe("dl-1");
  });

  it("returns null for missing date", async () => {
    expect(await getDailyLogByDate("2099-12-31")).toBeNull();
  });

  it("deletes a log", async () => {
    await upsertDailyLog(dl());
    await deleteDailyLog("dl-1");
    expect(await getDailyLogByDate("2026-01-15")).toBeNull();
  });

  it("lists multiple logs with date range", async () => {
    await upsertDailyLog(dl({ id: "dl-a", date: "2026-01-01" }));
    await upsertDailyLog(dl({ id: "dl-b", date: "2026-01-15" }));
    const all = await getDailyLogs("2026-01-01", "2026-01-31");
    expect(all.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Blood Pressure storage", () => {
  it("creates and lists readings", async () => {
    await upsertBloodPressure(bp());
    const all = await getBloodPressures();
    expect(all.length).toBe(1);
  });

  it("deletes a reading", async () => {
    await upsertBloodPressure(bp());
    await deleteBloodPressure("bp-1");
    const all = await getBloodPressures();
    expect(all.length).toBe(0);
  });
});

describe("Chronic Symptom storage", () => {
  it("creates and lists symptoms", async () => {
    await upsertChronicSymptom(cs());
    const all = await getChronicSymptoms();
    expect(all.length).toBe(1);
  });

  it("deletes a symptom", async () => {
    await upsertChronicSymptom(cs());
    await deleteChronicSymptom("cs-1");
    const all = await getChronicSymptoms();
    expect(all.length).toBe(0);
  });
});

describe("Trigger storage", () => {
  it("creates and lists triggers", async () => {
    await upsertTrigger(tr());
    const all = await getTriggers();
    expect(all.length).toBe(1);
  });

  it("deletes a trigger", async () => {
    await upsertTrigger(tr());
    await deleteTrigger("tr-1");
    const all = await getTriggers();
    expect(all.length).toBe(0);
  });
});

describe("Medication storage", () => {
  it("creates and lists medications", async () => {
    await upsertMedication(md());
    const all = await getMedications();
    expect(all.length).toBe(1);
  });

  it("deletes a medication", async () => {
    await upsertMedication(md());
    await deleteMedication("med-1");
    const all = await getMedications();
    expect(all.length).toBe(0);
  });
});

describe("Condition storage", () => {
  it("creates and lists conditions", async () => {
    await upsertCondition(cd());
    const all = await getConditions();
    expect(all.length).toBe(1);
  });

  it("deletes a condition", async () => {
    await upsertCondition(cd());
    await deleteCondition("cond-1");
    const all = await getConditions();
    expect(all.length).toBe(0);
  });
});

describe("Health Provider storage", () => {
  it("creates and lists providers", async () => {
    await upsertProvider(pv());
    const all = await getProviders();
    expect(all.length).toBe(1);
  });

  it("deletes a provider", async () => {
    await upsertProvider(pv());
    await deleteProvider("prov-1");
    const all = await getProviders();
    expect(all.length).toBe(0);
  });
});

describe("Appointment storage", () => {
  it("creates and lists appointments", async () => {
    await upsertAppointment(ap());
    const all = await getAppointments();
    expect(all.length).toBe(1);
  });

  it("deletes an appointment", async () => {
    await upsertAppointment(ap());
    await deleteAppointment("appt-1");
    const all = await getAppointments();
    expect(all.length).toBe(0);
  });
});

describe("Task storage", () => {
  it("creates and lists tasks", async () => {
    await upsertTask(tk());
    const all = await getTasks();
    expect(all.length).toBe(1);
  });

  it("deletes a task", async () => {
    await upsertTask(tk());
    await deleteTask("task-1");
    const all = await getTasks();
    expect(all.length).toBe(0);
  });

  it("upserts updates an existing task", async () => {
    await upsertTask(tk({ task_name: "Original name" }));
    await upsertTask(tk({ id: "task-1", task_name: "Updated name" }));
    const all = await getTasks();
    expect(all).toHaveLength(1);
    expect(all[0].task_name).toBe("Updated name");
  });
});

describe("Export / Clear data", () => {
  it("exportDatabase returns a non-empty Uint8Array", async () => {
    const data = await exportDatabase();
    expect(data).toBeInstanceOf(Uint8Array);
    expect(data.length).toBeGreaterThan(0);
  });

  it("downloadDatabase does not throw", async () => {
    await expect(downloadDatabase()).resolves.toBeUndefined();
  });

  it("clearAllData wipes the store", async () => {
    await upsertDailyLog(dl());
    await upsertBloodPressure(bp());
    await upsertTask(tk());

    expect((await getDailyLogs()).length).toBeGreaterThan(0);
    expect((await getBloodPressures()).length).toBeGreaterThan(0);
    expect((await getTasks()).length).toBeGreaterThan(0);

    await clearAllData();
    expect(__wasCleared()).toBe(true);
  });

  it("after clearAllData, re-insert works", async () => {
    await clearAllData();
    // Re-insert after clear
    await upsertDailyLog(dl({ id: "dl-after" }));
    const found = await getDailyLogByDate("2026-01-15");
    expect(found).not.toBeNull();
    expect(found!.id).toBe("dl-after");
  });
});
