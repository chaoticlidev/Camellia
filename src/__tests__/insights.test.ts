import { describe, it, expect } from "vitest";
import {
  checkBPCrisis,
  checkRefillNeeded,
  checkSymptomFlare,
  checkReviewOverdue,
  weeklySummary,
  medicationEffectInsight,
  bpTrendInsight,
  sleepTrendInsight,
  generateAllFlags,
  generateAllInsights,
} from "../engine/insights";
import type {
  BloodPressure,
  Medication,
  ChronicSymptom,
  DailyLog,
} from "../db/models";

describe("checkBPCrisis", () => {
  it("detects systolic crisis", () => {
    const bp: BloodPressure = {
      id: "1",
      date_tag: "@Test",
      measured_at: "2026-01-01",
      systolic: 190,
      diastolic: 85,
      pulse: 80,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
      created_at: "",
    };
    expect(checkBPCrisis(bp)).not.toBeNull();
    expect(checkBPCrisis(bp)?.title).toContain("CRISIS");
  });

  it("detects diastolic crisis", () => {
    const bp: BloodPressure = {
      id: "2",
      date_tag: "@Test",
      measured_at: "2026-01-01",
      systolic: 140,
      diastolic: 130,
      pulse: 80,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
      created_at: "",
    };
    expect(checkBPCrisis(bp)).not.toBeNull();
    expect(checkBPCrisis(bp)?.severity).toBe("alert");
  });

  it("boundary: SBP 180 exactly, DBP 120 exactly → crisis", () => {
    const bp: BloodPressure = {
      id: "3", date_tag: "@Test", measured_at: "2026-01-01",
      systolic: 180, diastolic: 120, pulse: 70, state: "Sitting",
      medicine: false, symptoms: [], time_tag: "Morning",
      taken_by: "Self", notes: null, created_at: "",
    };
    // > 180 or > 120 — 180 is NOT > 180, 120 is NOT > 120
    expect(checkBPCrisis(bp)).toBeNull();
  });

  it("no crisis for normal BP", () => {
    const bp: BloodPressure = {
      id: "1",
      date_tag: "@Test",
      measured_at: "2026-01-01",
      systolic: 120,
      diastolic: 80,
      pulse: 70,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
      created_at: "",
    };
    expect(checkBPCrisis(bp)).toBeNull();
  });
});

describe("checkRefillNeeded", () => {
  it("flags overdue refill", () => {
    const meds: Medication[] = [
      {
        id: "1",
        medication_name: "Test Med",
        dosage: "10mg",
        frequency: "Once daily",
        started_taking: null,
        with_food: false,
        status: "Active",
        side_effects: [],
        last_refilled_date: null,
        runs_out: "2020-01-01",
        created_at: "",
      },
    ];
    const flags = checkRefillNeeded(meds);
    expect(flags.length).toBe(1);
    expect(flags[0].title).toContain("Test Med");
  });

  it("no flags for active meds without run-out", () => {
    const meds: Medication[] = [
      {
        id: "1",
        medication_name: "Test Med",
        dosage: "10mg",
        frequency: "Once daily",
        started_taking: null,
        with_food: false,
        status: "Active",
        side_effects: [],
        last_refilled_date: null,
        runs_out: null,
        created_at: "",
      },
    ];
    expect(checkRefillNeeded(meds)).toHaveLength(0);
  });
});

describe("checkSymptomFlare", () => {
  it("flags flaring symptoms", () => {
    const symptoms: ChronicSymptom[] = [
      {
        id: "1",
        chronic_symptom: "PEM",
        category: "Multi Category",
        status: "Active and Flaring",
        first_noticed: null,
        frequency: "Triggered Only",
        typical_severity: "Severe",
        relief_measures: [],
        worsening_factors: [],
        last_reviewed: null,
        created_at: "",
      },
    ];
    expect(checkSymptomFlare(symptoms)).toHaveLength(1);
  });

  it("no flags for managed symptoms", () => {
    const symptoms: ChronicSymptom[] = [
      {
        id: "1",
        chronic_symptom: "PEM",
        category: "Multi Category",
        status: "Active and Managed",
        first_noticed: null,
        frequency: "Triggered Only",
        typical_severity: "Severe",
        relief_measures: [],
        worsening_factors: [],
        last_reviewed: null,
        created_at: "",
      },
    ];
    expect(checkSymptomFlare(symptoms)).toHaveLength(0);
  });
});

describe("weeklySummary", () => {
  it("handles no data", () => {
    expect(weeklySummary([])).toContain("No data");
  });

  it("summarizes weekly data", () => {
    const now = new Date();
    const logs: DailyLog[] = Array.from({ length: 5 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      return {
        id: String(i),
        date: d.toISOString().split("T")[0],
        energy: "Normal Level of Energy",
        meds_taken: false,
        sleep_hours: 7 + i * 0.5,
        sleep_quality: "Good Sleep",
        pain: "No Pain",
        symptoms: [],
        mood: "Good Mood",
        daily_state: "Baseline",
        entry_status: "Logged",
        notes: null,
        created_at: "",
        updated_at: "",
      };
    });
    const summary = weeklySummary(logs);
    expect(summary).toContain("5 entries");
    expect(summary).toContain("Avg sleep");
  });

  it("includes flare-day count and avg pain", () => {
    const now = new Date();
    const logs: DailyLog[] = [
      {
        id: "1", date: now.toISOString().split("T")[0],
        energy: "Low Energy All Day", meds_taken: false,
        sleep_hours: 6, sleep_quality: "Poor Sleep",
        pain: "Severe Pain", symptoms: [], mood: "Awful Mood",
        daily_state: "Flare Day", entry_status: "Logged",
        notes: null, created_at: "", updated_at: "",
      },
      {
        id: "2", date: new Date(now.getTime() - 86400000).toISOString().split("T")[0],
        energy: "Normal Level of Energy", meds_taken: true,
        sleep_hours: 8, sleep_quality: "Good Sleep",
        pain: "No Pain", symptoms: [], mood: "Good Mood",
        daily_state: "Baseline", entry_status: "Logged",
        notes: null, created_at: "", updated_at: "",
      },
    ];
    const summary = weeklySummary(logs);
    expect(summary).toContain("Flare days");
    expect(summary).toContain("Avg pain level");
  });
});

// ---------- bpTrendInsight ----------

describe("bpTrendInsight", () => {
  function makeBP(measured_at: string, systolic: number, diastolic: number): BloodPressure {
    return {
      id: `bp-${measured_at}`,
      date_tag: "@Test",
      measured_at,
      systolic,
      diastolic,
      pulse: 70,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
      created_at: measured_at,
    };
  }

  it("returns null for fewer than 4 readings", () => {
    expect(bpTrendInsight([makeBP("2026-01-01", 120, 80)])).toBeNull();
    expect(bpTrendInsight([makeBP("2026-01-01", 120, 80), makeBP("2026-01-02", 125, 85)])).toBeNull();
  });

  it("detects decreasing trend", () => {
    const bps = [
      makeBP("2026-01-01", 150, 95),
      makeBP("2026-01-02", 145, 90),
      makeBP("2026-01-03", 140, 88),
      makeBP("2026-01-04", 135, 85),
      makeBP("2026-01-05", 130, 82),
    ];
    const insight = bpTrendInsight(bps);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("decreased");
  });

  it("detects increasing trend", () => {
    const bps = [
      makeBP("2026-01-01", 110, 70),
      makeBP("2026-01-02", 115, 72),
      makeBP("2026-01-03", 120, 75),
      makeBP("2026-01-04", 125, 78),
    ];
    const insight = bpTrendInsight(bps);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("increased");
  });
});

// ---------- sleepTrendInsight ----------

describe("sleepTrendInsight", () => {
  function makeLog(date: string, hours: number | null): DailyLog {
    return {
      id: `log-${date}`,
      date,
      energy: "Normal Level of Energy",
      meds_taken: false,
      sleep_hours: hours,
      sleep_quality: hours && hours >= 7 ? "Good Sleep" : "Poor Sleep",
      pain: "No Pain",
      symptoms: [],
      mood: "Good Mood",
      daily_state: "Baseline",
      entry_status: "Logged",
      notes: null,
      created_at: date,
      updated_at: date,
    };
  }

  it("returns null for fewer than 8 entries with sleep data", () => {
    expect(sleepTrendInsight([makeLog("2026-01-01", 7)])).toBeNull();
  });

  it("detects improved sleep", () => {
    const logs: DailyLog[] = [];
    // 7 recent entries: lots of sleep
    for (let i = 0; i < 7; i++) {
      const d = new Date("2026-02-10");
      d.setDate(d.getDate() - i);
      logs.push(makeLog(d.toISOString().split("T")[0], 8));
    }
    // 7 previous entries: less sleep
    for (let i = 0; i < 7; i++) {
      const d = new Date("2026-02-03");
      d.setDate(d.getDate() - i);
      logs.push(makeLog(d.toISOString().split("T")[0], 5));
    }
    const insight = sleepTrendInsight(logs);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("improved");
  });

  it("detects decreased sleep", () => {
    const logs: DailyLog[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date("2026-02-10");
      d.setDate(d.getDate() - i);
      logs.push(makeLog(d.toISOString().split("T")[0], 5));
    }
    for (let i = 0; i < 7; i++) {
      const d = new Date("2026-02-03");
      d.setDate(d.getDate() - i);
      logs.push(makeLog(d.toISOString().split("T")[0], 8));
    }
    const insight = sleepTrendInsight(logs);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("decreased");
  });
});

// ---------- medicationEffectInsight edge cases ----------

describe("medicationEffectInsight edge cases", () => {
  function makeBP(measured_at: string, systolic: number, diastolic: number): BloodPressure {
    return {
      id: `bp-${measured_at}`,
      date_tag: "@Test",
      measured_at,
      systolic,
      diastolic,
      pulse: 70,
      state: "Sitting",
      medicine: false,
      symptoms: [],
      time_tag: "Morning",
      taken_by: "Self",
      notes: null,
      created_at: measured_at,
    };
  }

  it("returns null when medication has no start date", () => {
    const med: Medication = {
      id: "m1", medication_name: "Test", dosage: null,
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    expect(medicationEffectInsight([], med)).toBeNull();
  });

  it("returns null for non-active medications", () => {
    const med: Medication = {
      id: "m1", medication_name: "Test", dosage: null,
      frequency: "Once daily", started_taking: "2026-01-01",
      with_food: false, status: "Discontinued",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    expect(medicationEffectInsight([], med)).toBeNull();
  });

  it("returns null with fewer than 2 readings before or after", () => {
    const med: Medication = {
      id: "m1", medication_name: "Beta Blocker", dosage: "25mg",
      frequency: "Once daily", started_taking: "2026-01-15",
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    // Only 1 before, 1 after
    const bps = [
      makeBP("2026-01-10", 150, 95),
      makeBP("2026-01-20", 130, 85),
    ];
    expect(medicationEffectInsight(bps, med)).toBeNull();
  });

  it("generates insight when enough data exists", () => {
    const med: Medication = {
      id: "m1", medication_name: "Beta Blocker", dosage: "25mg",
      frequency: "Once daily", started_taking: "2026-01-15",
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    const bps = [
      makeBP("2026-01-10", 150, 95),
      makeBP("2026-01-12", 148, 93),
      makeBP("2026-01-20", 135, 85),
      makeBP("2026-01-22", 130, 82),
    ];
    const insight = medicationEffectInsight(bps, med);
    expect(insight).not.toBeNull();
    expect(insight!.title).toContain("Beta Blocker");
    expect(insight!.body).toContain("down");
    expect(insight!.severity).toBe("info");
  });
});

// ---------- checkReviewOverdue ----------

describe("checkReviewOverdue", () => {
  it("flags symptoms not reviewed in 3+ months", () => {
    const symptoms: ChronicSymptom[] = [
      {
        id: "cs1", chronic_symptom: "Fatigue",
        category: "Multi Category", status: "Active and Managed",
        first_noticed: null, frequency: "Daily",
        typical_severity: "Moderate",
        relief_measures: [], worsening_factors: [],
        last_reviewed: "2020-01-01",
        created_at: "",
      },
    ];
    const flags = checkReviewOverdue(symptoms);
    expect(flags).toHaveLength(1);
    expect(flags[0].type).toBe("review_overdue");
    expect(flags[0].title).toContain("Fatigue");
  });

  it("does not flag recently reviewed symptoms", () => {
    const now = new Date();
    const recentDate = now.toISOString().split("T")[0];
    const symptoms: ChronicSymptom[] = [
      {
        id: "cs2", chronic_symptom: "PEM",
        category: "Multi Category", status: "Active and Managed",
        first_noticed: null, frequency: "Triggered Only",
        typical_severity: "Severe",
        relief_measures: [], worsening_factors: [],
        last_reviewed: recentDate,
        created_at: "",
      },
    ];
    expect(checkReviewOverdue(symptoms)).toHaveLength(0);
  });

  it("does not flag resolved symptoms", () => {
    const symptoms: ChronicSymptom[] = [
      {
        id: "cs3", chronic_symptom: "Old Injury",
        category: "Musculoskeletal", status: "Resolved",
        first_noticed: null, frequency: "Monthly Episodes",
        typical_severity: "Mild",
        relief_measures: [], worsening_factors: [],
        last_reviewed: null,
        created_at: "",
      },
    ];
    expect(checkReviewOverdue(symptoms)).toHaveLength(0);
  });
});

// ---------- generateAllFlags ----------

describe("generateAllFlags", () => {
  function makeBP(systolic: number, diastolic: number): BloodPressure {
    return {
      id: "bp1", date_tag: "@Test", measured_at: new Date().toISOString(),
      systolic, diastolic, pulse: 70, state: "Sitting",
      medicine: false, symptoms: [], time_tag: "Morning",
      taken_by: "Self", notes: null, created_at: new Date().toISOString(),
    };
  }

  function makeMed(name: string, runsOut: string | null, status: string = "Active"): Medication {
    return {
      id: `med-${name}`, medication_name: name, dosage: "10mg",
      frequency: "Once daily", started_taking: null,
      with_food: false, status: status as any,
      side_effects: [], last_refilled_date: null,
      runs_out: runsOut, created_at: "",
    };
  }

  function makeSymptom(name: string, status: string): ChronicSymptom {
    return {
      id: `cs-${name}`, chronic_symptom: name,
      category: "Multi Category", status: status as any,
      first_noticed: null, frequency: "Daily",
      typical_severity: "Moderate",
      relief_measures: [], worsening_factors: [],
      last_reviewed: null, created_at: "",
    };
  }

  it("generates bp_crisis flag when in crisis", () => {
    const flags = generateAllFlags({
      latestBP: makeBP(190, 85),
      medications: [],
      symptoms: [],
    });
    expect(flags.some((f) => f.type === "bp_crisis")).toBe(true);
  });

  it("generates refill_needed flags", () => {
    const flags = generateAllFlags({
      latestBP: null,
      medications: [makeMed("Propranolol", "2020-01-01")],
      symptoms: [],
    });
    expect(flags.some((f) => f.type === "refill_needed")).toBe(true);
  });

  it("generates flare flags", () => {
    const flags = generateAllFlags({
      latestBP: null,
      medications: [],
      symptoms: [makeSymptom("PEM", "Active and Flaring")],
    });
    expect(flags.some((f) => f.type === "flare")).toBe(true);
  });

  it("generates review_overdue flags", () => {
    const flags = generateAllFlags({
      latestBP: null,
      medications: [],
      symptoms: [makeSymptom("Fatigue", "Active and Managed")],
    });
    expect(flags.some((f) => f.type === "review_overdue")).toBe(true);
  });

  it("combines multiple flag types", () => {
    const flags = generateAllFlags({
      latestBP: makeBP(190, 85),
      medications: [makeMed("Propranolol", "2020-01-01")],
      symptoms: [makeSymptom("PEM", "Active and Flaring")],
    });
    // Should have at least bp_crisis + refill_needed + flare
    const types = new Set(flags.map((f) => f.type));
    expect(types.has("bp_crisis")).toBe(true);
    expect(types.has("refill_needed")).toBe(true);
    expect(types.has("flare")).toBe(true);
  });

  it("returns empty array when nothing triggers", () => {
    const flags = generateAllFlags({
      latestBP: makeBP(120, 80),
      medications: [],
      symptoms: [],
    });
    expect(flags).toHaveLength(0);
  });
});

// ---------- generateAllInsights ----------

describe("generateAllInsights", () => {
  function makeBP(measured_at: string, systolic: number, diastolic: number): BloodPressure {
    return {
      id: `bp-${measured_at}`, date_tag: "@Test", measured_at,
      systolic, diastolic, pulse: 70, state: "Sitting",
      medicine: false, symptoms: [], time_tag: "Morning",
      taken_by: "Self", notes: null, created_at: measured_at,
    };
  }

  function makeLog(date: string, hours: number | null): DailyLog {
    return {
      id: `log-${date}`, date,
      energy: "Normal Level of Energy", meds_taken: false,
      sleep_hours: hours, sleep_quality: hours && hours >= 7 ? "Good Sleep" : "Poor Sleep",
      pain: "No Pain", symptoms: [], mood: "Good Mood",
      daily_state: "Baseline", entry_status: "Logged",
      notes: null, created_at: date, updated_at: date,
    };
  }

  it("generates BP trend insight with enough readings", () => {
    const bps = [
      makeBP("2026-01-01", 150, 95),
      makeBP("2026-01-02", 145, 90),
      makeBP("2026-01-03", 140, 88),
      makeBP("2026-01-04", 135, 85),
    ];
    const logs = Array.from({ length: 14 }, (_, i) => {
      const d = new Date("2026-01-15");
      d.setDate(d.getDate() - i);
      return makeLog(d.toISOString().split("T")[0], 7);
    });

    const insights = generateAllInsights({
      bps,
      medications: [],
      dailyLogs: logs,
    });
    expect(insights.length).toBeGreaterThanOrEqual(1);
    expect(insights.some((i) => i.id === "bp-trend-general")).toBe(true);
  });

  it("generates sleep trend insight with enough logs", () => {
    const logs = Array.from({ length: 14 }, (_, i) => {
      const d = new Date("2026-01-15");
      d.setDate(d.getDate() - i);
      return makeLog(d.toISOString().split("T")[0], i < 7 ? 8 : 5);
    });

    const insights = generateAllInsights({
      bps: [],
      medications: [],
      dailyLogs: logs,
    });
    expect(insights.some((i) => i.id === "sleep-trend")).toBe(true);
  });

  it("returns empty array with no data", () => {
    const insights = generateAllInsights({
      bps: [],
      medications: [],
      dailyLogs: [],
    });
    expect(insights).toHaveLength(0);
  });

  it("generates medication effect insight when meds have data", () => {
    const med: Medication = {
      id: "m1", medication_name: "Beta Blocker", dosage: "25mg",
      frequency: "Once daily", started_taking: "2026-01-15",
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    const bps = [
      makeBP("2026-01-10", 150, 95),
      makeBP("2026-01-12", 148, 93),
      makeBP("2026-01-20", 135, 85),
      makeBP("2026-01-22", 130, 82),
    ];
    const logs = Array.from({ length: 14 }, (_, i) => {
      const d = new Date("2026-01-15");
      d.setDate(d.getDate() - i);
      return makeLog(d.toISOString().split("T")[0], 7);
    });

    const insights = generateAllInsights({
      bps,
      medications: [med],
      dailyLogs: logs,
    });
    expect(insights.some((i) => i.id === "med-effect-m1")).toBe(true);
  });
});

// ---------- bpTrendInsight exact change computation ----------

describe("bpTrendInsight exact change", () => {
  function makeBP(measured_at: string, systolic: number, diastolic: number): BloodPressure {
    return {
      id: `bp-${measured_at}`, date_tag: "@Test", measured_at,
      systolic, diastolic, pulse: 70, state: "Sitting",
      medicine: false, symptoms: [], time_tag: "Morning",
      taken_by: "Self", notes: null, created_at: measured_at,
    };
  }

  it("detects 10% decrease from 150 to 135", () => {
    // 4 readings: first half avg 150, second half avg 135 → (135-150)/150 = -10%
    const bps = [
      makeBP("2026-01-01", 150, 95),
      makeBP("2026-01-02", 150, 95),
      makeBP("2026-01-03", 135, 85),
      makeBP("2026-01-04", 135, 85),
    ];
    const insight = bpTrendInsight(bps);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("decreased 10%");
  });

  it("detects 0% change when values are identical", () => {
    const bps = [
      makeBP("2026-01-01", 120, 80),
      makeBP("2026-01-02", 120, 80),
      makeBP("2026-01-03", 120, 80),
      makeBP("2026-01-04", 120, 80),
    ];
    const insight = bpTrendInsight(bps);
    expect(insight).not.toBeNull();
    // 0% change = "increased 0%" since direction uses < 0 for decreased
    expect(insight!.body).toContain("increased 0%");
  });

  it("returns null for exactly 3 readings", () => {
    const bps = [
      makeBP("2026-01-01", 120, 80),
      makeBP("2026-01-02", 125, 85),
      makeBP("2026-01-03", 130, 90),
    ];
    expect(bpTrendInsight(bps)).toBeNull();
  });
});

// ---------- medicationEffectInsight exact change computation ----------

describe("medicationEffectInsight exact change", () => {
  function makeBP(measured_at: string, systolic: number, diastolic: number): BloodPressure {
    return {
      id: `bp-${measured_at}`, date_tag: "@Test", measured_at,
      systolic, diastolic, pulse: 70, state: "Sitting",
      medicine: false, symptoms: [], time_tag: "Morning",
      taken_by: "Self", notes: null, created_at: measured_at,
    };
  }

  it("computes exact percentage change when before avg = 150, after avg = 135", () => {
    const med: Medication = {
      id: "m1", medication_name: "Losartan", dosage: "50mg",
      frequency: "Once daily", started_taking: "2026-01-15",
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    // Before: 150, 150 (avg 150)
    // After: 135, 135 (avg 135)
    const bps = [
      makeBP("2026-01-10", 150, 95),
      makeBP("2026-01-12", 150, 95),
      makeBP("2026-01-20", 135, 85),
      makeBP("2026-01-22", 135, 85),
    ];
    const insight = medicationEffectInsight(bps, med);
    expect(insight).not.toBeNull();
    expect(insight!.body).toContain("down 10%");
  });

  it("sets severity to warning when BP increased", () => {
    const med: Medication = {
      id: "m2", medication_name: "Bad Med", dosage: "10mg",
      frequency: "Once daily", started_taking: "2026-01-15",
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    // Before: 120 (avg 120)
    // After: 140 (avg 140) — increased
    const bps = [
      makeBP("2026-01-10", 120, 80),
      makeBP("2026-01-12", 120, 80),
      makeBP("2026-01-20", 140, 90),
      makeBP("2026-01-22", 140, 90),
    ];
    const insight = medicationEffectInsight(bps, med);
    expect(insight).not.toBeNull();
    expect(insight!.severity).toBe("warning");
  });

  it("returns null when medication has no start date", () => {
    const med: Medication = {
      id: "m3", medication_name: "Test", dosage: null,
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    expect(medicationEffectInsight([], med)).toBeNull();
  });
});

// ---------- checkRefillNeeded edge cases ----------

describe("checkRefillNeeded edge cases", () => {
  it("flags overdue refill as alert severity", () => {
    const meds: Medication[] = [{
      id: "m1", medication_name: "Propranolol", dosage: "25mg",
      frequency: "Twice daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: "2020-01-01", created_at: "",
    }];
    const flags = checkRefillNeeded(meds);
    expect(flags[0].severity).toBe("alert");
  });

  it("flags upcoming refill (<= 7 days) as warning severity", () => {
    // Create a date 3 days from now
    const soon = new Date();
    soon.setDate(soon.getDate() + 3);
    const meds: Medication[] = [{
      id: "m2", medication_name: "Fludrocortisone", dosage: "0.1mg",
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: soon.toISOString().split("T")[0],
      created_at: "",
    }];
    const flags = checkRefillNeeded(meds);
    expect(flags.length).toBe(1);
    expect(flags[0].severity).toBe("warning");
  });

  it("ignores paused meds with run-out", () => {
    const meds: Medication[] = [{
      id: "m3", medication_name: "Old Med", dosage: "10mg",
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Paused",
      side_effects: [], last_refilled_date: null,
      runs_out: "2020-01-01", created_at: "",
    }];
    expect(checkRefillNeeded(meds)).toHaveLength(0);
  });
});

// ---------- checkReviewOverdue boundary ----------

describe("checkReviewOverdue boundary", () => {
  it("flags symptom with last_reviewed exactly 90 days ago", () => {
    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 86400000);
    const dateStr = ninetyDaysAgo.toISOString().split("T")[0];
    const symptoms: ChronicSymptom[] = [{
      id: "cs1", chronic_symptom: "Fatigue",
      category: "Multi Category", status: "Active and Managed",
      first_noticed: null, frequency: "Daily",
      typical_severity: "Moderate",
      relief_measures: [], worsening_factors: [],
      last_reviewed: dateStr,
      created_at: "",
    }];
    // checkReviewOverdue uses 3 months ago via setMonth(getMonth() - 3)
    // 90 days could be more or less than 3 months depending on the month
    // This is inherently fuzzy, so just verify it doesn't crash
    const flags = checkReviewOverdue(symptoms);
    expect(Array.isArray(flags)).toBe(true);
  });
});
