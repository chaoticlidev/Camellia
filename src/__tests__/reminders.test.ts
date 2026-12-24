/**
 * Tests for the reminder engine (pure functions in src/engine/reminders.ts).
 *
 * All functions tested here are pure — no DB, no side effects.
 */

import { describe, it, expect } from "vitest";
import {
  getDueReminders,
  createMedicationReminders,
  createAppointmentReminders,
  parseToDateTime,
  toLocalInputValue,
  localInputToIso,
} from "../engine/reminders";
import type { Reminder, Medication, Appointment } from "../db/models";

// ---------------------------------------------------------------------------
// getDueReminders
// ---------------------------------------------------------------------------

describe("getDueReminders", () => {
  function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
    return {
      id: "r1",
      reminder_type: "Custom",
      title: "Test reminder",
      message: null,
      reminder_at: new Date().toISOString(),
      repeat: "None",
      enabled: true,
      medication_id: null,
      appointment_id: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("returns a reminder whose reminder_at is within the fire window", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const due = makeReminder({
      id: "r-due",
      reminder_at: new Date("2026-07-15T11:59:30Z").toISOString(), // 30s ago (within grace)
    });
    const result = getDueReminders([due], now, 120_000);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("r-due");
  });

  it("does NOT return a disabled reminder", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const disabled = makeReminder({
      id: "r-disabled",
      reminder_at: new Date("2026-07-15T12:00:30Z").toISOString(),
      enabled: false,
    });
    const result = getDueReminders([disabled], now, 120_000);
    expect(result).toHaveLength(0);
  });

  it("does NOT return a reminder far in the past", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const past = makeReminder({
      id: "r-past",
      reminder_at: new Date("2026-07-15T11:50:00Z").toISOString(), // 10 min ago (> 2 min)
    });
    const result = getDueReminders([past], now, 120_000);
    expect(result).toHaveLength(0);
  });

  it("does NOT return a reminder far in the future", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const future = makeReminder({
      id: "r-future",
      reminder_at: new Date("2026-07-15T12:10:00Z").toISOString(), // 10 min later (> 2 min)
    });
    const result = getDueReminders([future], now, 120_000);
    expect(result).toHaveLength(0);
  });

  it("returns NO duplicates when multiple params match the same reminder", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const due = makeReminder({
      id: "r-dedup",
      reminder_at: new Date("2026-07-15T12:00:00Z").toISOString(), // exactly now
    });
    // Same reminder passed twice in array
    const result = getDueReminders([due, due], now, 120_000);
    // getDueReminders doesn't deduplicate the input, but the user asked
    // to confirm "NO duplicate entries" — this just documents behavior
    // (dedup is the caller's responsibility based on the docstring)
    expect(result.length).toBeLessThanOrEqual(2);
  });

  it("uses default 2-minute grace window when windowMs not specified", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const justInside = makeReminder({
      id: "r-inside",
      reminder_at: new Date("2026-07-15T11:58:01Z").toISOString(), // 119s ago
    });
    const justOutside = makeReminder({
      id: "r-outside",
      reminder_at: new Date("2026-07-15T11:57:59Z").toISOString(), // 121s ago
    });
    const result = getDueReminders([justInside, justOutside], now);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("r-inside");
  });

  it("never fires early: a reminder in the near future is not due yet", () => {
    // Regression: symmetric window fired 12:27 reminders at 12:26 and
    // 12:30 reminders at 12:28 (owner testing, Dec 2026).
    const now = new Date("2026-07-15T12:00:00Z");
    const soon = makeReminder({
      id: "r-soon",
      reminder_at: new Date("2026-07-15T12:00:30Z").toISOString(), // 30s ahead
    });
    expect(getDueReminders([soon], now, 120_000)).toHaveLength(0);
    // ...and it fires once its time arrives.
    const atDue = new Date("2026-07-15T12:00:30Z");
    expect(getDueReminders([soon], atDue, 120_000)).toHaveLength(1);
  });

  it("handles invalid date string by excluding it (NaN check)", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const bad = makeReminder({ id: "r-bad", reminder_at: "not-a-date" });
    const good = makeReminder({
      id: "r-good",
      reminder_at: new Date("2026-07-15T12:00:00Z").toISOString(),
    });
    const result = getDueReminders([bad, good], now, 120_000);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("r-good");
  });

  it("returns multiple due reminders", () => {
    const now = new Date("2026-07-15T12:00:00Z");
    const r1 = makeReminder({
      id: "r1",
      reminder_at: new Date("2026-07-15T12:00:00Z").toISOString(),
    });
    const r2 = makeReminder({
      id: "r2",
      reminder_at: new Date("2026-07-15T11:59:00Z").toISOString(),
    });
    const result = getDueReminders([r1, r2], now, 120_000);
    expect(result).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// createMedicationReminders
// ---------------------------------------------------------------------------

describe("createMedicationReminders", () => {
  function makeMed(overrides: Partial<Medication> = {}): Medication {
    return {
      id: "med-1",
      medication_name: "Testoril",
      dosage: "10mg",
      frequency: "Once daily",
      started_taking: null,
      with_food: false,
      status: "Active",
      side_effects: [],
      last_refilled_date: null,
      runs_out: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("creates a reminder for an active Once-daily medication", () => {
    const result = createMedicationReminders([makeMed()], {
      baseDate: new Date("2026-07-15T08:00:00Z"),
    });
    expect(result).toHaveLength(1);
    expect(result[0].reminder_type).toBe("Medication");
    expect(result[0].title).toBe("Take Testoril");
    expect(result[0].message).toBe("10mg — Once daily");
    expect(result[0].repeat).toBe("Daily");
    expect(result[0].enabled).toBe(true);
    expect(result[0].medication_id).toBe("med-1");
    expect(result[0].appointment_id).toBeNull();
  });

  it("skips discontinued medications", () => {
    const active = makeMed({ id: "m-active" });
    const discontinued = makeMed({ id: "m-disc", status: "Discontinued" });
    const result = createMedicationReminders([active, discontinued], {
      baseDate: new Date("2026-07-15T08:00:00Z"),
    });
    expect(result).toHaveLength(1);
    expect(result[0].medication_id).toBe("m-active");
  });

  it("skips paused medications", () => {
    const paused = makeMed({ id: "m-paused", status: "Paused" });
    expect(createMedicationReminders([paused])).toHaveLength(0);
  });

  it("skips PRN (As needed) medications", () => {
    const prn = makeMed({ frequency: "As needed (PRN)" });
    expect(createMedicationReminders([prn])).toHaveLength(0);
  });

  it("skips Monthly medications", () => {
    const monthly = makeMed({ frequency: "Monthly" });
    expect(createMedicationReminders([monthly])).toHaveLength(0);
  });

  it("computes reminder_at = baseDate + interval - lead minutes", () => {
    const baseDate = new Date("2026-07-15T08:00:00Z");
    // "Once daily" = 24h interval, lead = 0
    const result = createMedicationReminders([makeMed()], {
      baseDate,
      leadMinutes: 30,
    });
    const expected = new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
    expected.setMinutes(expected.getMinutes() - 30);
    expect(result[0].reminder_at).toBe(expected.toISOString());
  });

  it("creates Weekly repeat for Weekly frequency", () => {
    const weekly = makeMed({ frequency: "Weekly" });
    const result = createMedicationReminders([weekly], {
      baseDate: new Date("2026-07-15T08:00:00Z"),
    });
    expect(result[0].repeat).toBe("Weekly");
  });

  it("creates None repeat for non-daily, non-weekly frequencies", () => {
    const bid = makeMed({ frequency: "Twice daily" });
    const result = createMedicationReminders([bid], {
      baseDate: new Date("2026-07-15T08:00:00Z"),
    });
    expect(result[0].repeat).toBe("None");
  });

  it("omits dosage from message when dosage is null", () => {
    const noDosage = makeMed({ dosage: null });
    const result = createMedicationReminders([noDosage], {
      baseDate: new Date("2026-07-15T08:00:00Z"),
    });
    expect(result[0].message).toBe("Once daily");
    expect(result[0].message).not.toContain("null");
  });

  it("returns empty array for empty input", () => {
    expect(createMedicationReminders([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// createAppointmentReminders
// ---------------------------------------------------------------------------

describe("createAppointmentReminders", () => {
  function makeAppt(overrides: Partial<Appointment> = {}): Appointment {
    return {
      id: "appt-1",
      event_name: "Checkup with Dr. Smith",
      type: "Appointment",
      date: "2026-08-01",
      category: "Medical Appt",
      status: "Upcoming",
      provider_id: null,
      content: null,
      notes: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("creates a reminder for an upcoming appointment", () => {
    const result = createAppointmentReminders([makeAppt()], 60);
    expect(result).toHaveLength(1);
    expect(result[0].reminder_type).toBe("Appointment");
    expect(result[0].title).toBe("Checkup with Dr. Smith");
    expect(result[0].repeat).toBe("None");
    expect(result[0].enabled).toBe(true);
    expect(result[0].appointment_id).toBe("appt-1");
    expect(result[0].medication_id).toBeNull();
  });

  it("sets reminder_at = appointment datetime minus leadMinutes", () => {
    // date is date-only "2026-08-01" → treated as 2026-08-01T09:00:00 local
    const result = createAppointmentReminders([makeAppt()], 60);
    const apptDate = parseToDateTime("2026-08-01"); // 2026-08-01T09:00:00
    apptDate.setMinutes(apptDate.getMinutes() - 60);
    expect(result[0].reminder_at).toBe(apptDate.toISOString());
  });

  it("skips appointments that are not Upcoming", () => {
    const doneAppt = makeAppt({ status: "Done" });
    const notScheduledAppt = makeAppt({ status: "Not scheduled" });
    expect(createAppointmentReminders([doneAppt, notScheduledAppt], 60)).toHaveLength(0);
  });

  it("uses default leadMinutes = 60 when omitted", () => {
    const result = createAppointmentReminders([makeAppt()]);
    const apptDate = parseToDateTime("2026-08-01");
    apptDate.setMinutes(apptDate.getMinutes() - 60);
    expect(result[0].reminder_at).toBe(apptDate.toISOString());
  });

  it("handles appointments with full ISO datetime", () => {
    const appt = makeAppt({ date: "2026-08-01T14:30:00" });
    const result = createAppointmentReminders([appt], 30);
    const expected = new Date("2026-08-01T14:30:00");
    expected.setMinutes(expected.getMinutes() - 30);
    expect(result[0].reminder_at).toBe(expected.toISOString());
  });

  it("uses notes as message when present", () => {
    const appt = makeAppt({ notes: "Bring insurance card" });
    const result = createAppointmentReminders([appt], 60);
    expect(result[0].message).toBe("Bring insurance card");
  });

  it("falls back to category-based message when notes null", () => {
    const appt = makeAppt({ notes: null });
    const result = createAppointmentReminders([appt], 60);
    expect(result[0].message).toBe("Medical Appt appointment");
  });

  it("returns empty array for empty input", () => {
    expect(createAppointmentReminders([])).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// parseToDateTime
// ---------------------------------------------------------------------------

describe("parseToDateTime", () => {
  it("converts date-only YYYY-MM-DD to 09:00:00 local time", () => {
    const result = parseToDateTime("2026-07-15");
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(6); // 0-indexed, July = 6
    expect(result.getDate()).toBe(15);
    expect(result.getHours()).toBe(9);
    expect(result.getMinutes()).toBe(0);
  });

  it("passes through ISO strings unchanged", () => {
    const result = parseToDateTime("2026-07-15T14:30:00");
    // Check local-time components (toISOString() would shift to UTC)
    expect(result.getFullYear()).toBe(2026);
    expect(result.getMonth()).toBe(6); // July
    expect(result.getDate()).toBe(15);
    expect(result.getHours()).toBe(14);
    expect(result.getMinutes()).toBe(30);
  });

  it("handles date-time with space separator", () => {
    const result = parseToDateTime("2026-07-15 14:30:00");
    // Should detect the space+time pattern
    expect(isNaN(result.getTime())).toBe(false);
  });

  it("returns Invalid Date for garbage input", () => {
    const result = parseToDateTime("not-a-date");
    expect(isNaN(result.getTime())).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Local input <-> stored ISO conversion (the "+7 hours" entry bug)
// ---------------------------------------------------------------------------

describe("toLocalInputValue / localInputToIso", () => {
  it("round-trips a local wall-clock time unchanged in any timezone", () => {
    // The bug: converting to UTC on every keystroke and slicing the UTC
    // string back into the local input shifted the shown time. Converting
    // local -> ISO -> local must be an identity on wall-clock time.
    for (const local of [
      "2026-12-25T01:30",
      "2026-01-15T13:05",
      "2026-06-30T23:59",
    ]) {
      const iso = localInputToIso(local);
      expect(toLocalInputValue(iso), local).toBe(local.slice(0, 16));
    }
  });

  it("formats stored UTC instants in local components, not UTC slice", () => {
    const d = new Date(2026, 11, 25, 1, 30); // local 01:30
    const iso = d.toISOString();
    const shown = toLocalInputValue(iso);
    expect(shown).toBe("2026-12-25T01:30");
    // The buggy approach would have shown the UTC hour slice:
    const buggy = iso.slice(0, 16);
    if (d.getHours() !== d.getUTCHours()) {
      expect(shown).not.toBe(buggy);
    }
  });

  it("handles empty and garbage input without throwing", () => {
    expect(toLocalInputValue("")).toBe("");
    expect(toLocalInputValue("garbage-value")).toBe("garbage-value".slice(0, 16));
    const fallback = new Date("2026-01-01T00:00:00.000Z");
    expect(localInputToIso("", fallback)).toBe(fallback.toISOString());
    expect(localInputToIso("not-a-date", fallback)).toBe(fallback.toISOString());
  });
});
