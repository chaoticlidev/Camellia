/**
 * Camellia reminder engine.
 *
 * Pure, testable functions for reminder scheduling logic.
 * No DB access, no side effects — all inputs are passed in.
 */

import type {
  Reminder,
  Medication,
  Appointment,
  MedicationFrequency,
} from "../db/models";

// ---------- Fire-window check ----------

/**
 * Return enabled reminders that are due at `now`: `reminder_at` is at or
 * before now, within a one-sided grace window [now - windowMs, now].
 * A reminder NEVER fires early — the previous symmetric window
 * [now - windowMs, now + windowMs] fired up to windowMs before the set
 * time (owner-reported: 12:27 reminder firing at 12:26). Callers poll
 * aligned to minute boundaries so due reminders fire within ~1s.
 * A reminder that was already fired is *not* filtered here — callers
 * should maintain their own "already notified" set.
 */
export function getDueReminders(
  reminders: Reminder[],
  now: Date,
  windowMs: number = 120_000, // 2-minute grace after the set time
): Reminder[] {
  const nowMs = now.getTime();
  return reminders.filter((r) => {
    if (!r.enabled) return false;
    const reminderMs = new Date(r.reminder_at).getTime();
    if (Number.isNaN(reminderMs)) return false;
    const ageMs = nowMs - reminderMs;
    return ageMs >= 0 && ageMs <= windowMs;
  });
}

// ---------- Medication reminders ----------

/** Default lead time before a medication reminder fires (in minutes). */
const DEFAULT_MED_LEAD_MINUTES = 0;

/** Map medication frequency strings to hour intervals. */
const FREQUENCY_HOURS: Record<MedicationFrequency, number | null> = {
  "Once daily": 24,
  "Twice daily": 12,
  "Three times daily": 8,
  "Four times daily": 6,
  Weekly: 168,
  Monthly: null, // handled specially
  "As needed (PRN)": null,
  "Every other day": 48,
};

interface MedicationReminderDefaults {
  /** Minutes before the scheduled time to fire (default: 0). */
  leadMinutes?: number;
  /** Base date used to derive the first reminder (default: now). */
  baseDate?: Date;
}

/**
 * Derive one or more Reminder-shaped objects from an active medication's
 * frequency and a default lead time.
 *
 * Returns an empty array for "As needed (PRN)" and "Monthly" frequencies
 * (these require manual scheduling).  For all other frequencies it returns
 * a single Reminder whose `reminder_at` is computed from the next scheduled
 * slot relative to `baseDate`.
 */
export function createMedicationReminders(
  meds: Medication[],
  defaults: MedicationReminderDefaults = {},
): Omit<Reminder, "id" | "created_at">[] {
  const leadMinutes = defaults.leadMinutes ?? DEFAULT_MED_LEAD_MINUTES;
  const baseDate = defaults.baseDate ?? new Date();
  const results: Omit<Reminder, "id" | "created_at">[] = [];

  for (const med of meds) {
    // Only active medications get reminders
    if (med.status !== "Active") continue;

    const intervalHours = FREQUENCY_HOURS[med.frequency];
    if (intervalHours === null) continue; // PRN / Monthly — no auto-reminder

    // Compute the next slot: baseDate + interval
    const slotDate = new Date(baseDate.getTime() + intervalHours * 60 * 60 * 1000);
    // Subtract lead time
    slotDate.setMinutes(slotDate.getMinutes() - leadMinutes);

    results.push({
      reminder_type: "Medication",
      title: `Take ${med.medication_name}`,
      message: med.dosage
        ? `${med.dosage} — ${med.frequency}`
        : med.frequency,
      reminder_at: slotDate.toISOString(),
      repeat: med.frequency === "Once daily"
        ? "Daily"
        : med.frequency === "Weekly"
          ? "Weekly"
          : "None",
      enabled: true,
      medication_id: med.id,
      appointment_id: null,
    });
  }

  return results;
}

// ---------- Appointment reminders ----------

/** Default lead time before an appointment reminder fires (in minutes). */
const DEFAULT_APPT_LEAD_MINUTES = 60;

/**
 * Derive a Reminder-shaped object from each appointment's datetime minus
 * a configurable lead time.
 *
 * The appointment `date` field may be date-only (YYYY-MM-DD) or a full
 * ISO datetime.  Date-only strings are treated as 09:00:00 local time to
 * avoid timezone-dependent misfiring.
 */
export function createAppointmentReminders(
  appts: Appointment[],
  leadMinutes: number = DEFAULT_APPT_LEAD_MINUTES,
): Omit<Reminder, "id" | "created_at">[] {
  return appts
    .filter((a) => a.status === "Upcoming")
    .map((appt) => {
      const dt = parseToDateTime(appt.date);
      dt.setMinutes(dt.getMinutes() - leadMinutes);

      return {
        reminder_type: "Appointment" as const,
        title: appt.event_name,
        message: appt.notes || `${appt.category} appointment`,
        reminder_at: dt.toISOString(),
        repeat: "None" as const,
        enabled: true,
        medication_id: null,
        appointment_id: appt.id,
      };
    });
}

// ---------- Helpers ----------

/**
 * Parse a date string to a Date object.
 * - If the string contains a time component (T or space + time), parse normally.
 * - If it is date-only (YYYY-MM-DD), default to 09:00:00 local time.
 */
export function parseToDateTime(dateStr: string): Date {
  if (/[T ]\d{2}:\d{2}/.test(dateStr)) {
    return new Date(dateStr);
  }
  // Date-only: append local time default
  return new Date(`${dateStr}T09:00:00`);
}

/**
 * Convert any stored/instant value to a `datetime-local` input value
 * (YYYY-MM-DDTHH:mm) in LOCAL wall-clock time. Never derive this by
 * slicing an ISO UTC string: that shows UTC time inside a local input
 * and shifts the displayed time by the timezone offset on every render
 * (the "+7 hours" reminder entry bug). Pure; unit-tested.
 */
export function toLocalInputValue(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Convert a `datetime-local` input value (naive local wall time) to a
 * stored ISO instant. Naive datetime strings parse as local time in JS,
 * so `new Date(localValue).toISOString()` is the correct one-way
 * conversion at save time — and only at save time, never per keystroke.
 */
export function localInputToIso(value: string, fallback: Date = new Date()): string {
  if (!value) return fallback.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fallback.toISOString() : d.toISOString();
}
