/**
 * Camellia formula engine.
 *
 * Implements all computed fields from the plan (Section 3).
 * Pure functions — no side effects, no DB access.
 */

import type {
  BloodPressure,
  ChronicSymptom,
  Medication,
  DailySymptom,
  Task,
  TaskStatus,
} from "../db/models";
import { TASK_STATUS } from "../db/models";

// ---------- BP Stage (ACC/AHA 2026 guidelines) ----------

export function bpStage(systolic: number, diastolic: number): string {
  if (systolic > 180 || diastolic > 120) return "Hypertensive Crisis";
  if (systolic >= 140 || diastolic >= 90) return "Stage 2 HTN";
  if (systolic >= 130 || diastolic >= 89) return "Stage 1 HTN";
  if (systolic >= 120 && diastolic < 80) return "Elevated";
  if (systolic < 120 && diastolic < 80) return "Normal";
  // Fallback: e.g. systolic < 120 but diastolic 80-89 -> Stage 1 HTN
  if (diastolic >= 80) return "Stage 1 HTN";
  return "Elevated";
}

/** Pulse Pressure = systolic - diastolic */
export function pulsePressure(systolic: number, diastolic: number): number {
  return systolic - diastolic;
}

/** Mean Arterial Pressure = (2 * diastolic + systolic) / 3 */
export function meanArterialPressure(systolic: number, diastolic: number): number {
  return Math.round(((2 * diastolic + systolic) / 3) * 10) / 10;
}

/** Pulse pressure clinical interpretation. */
export function pulsePressureContext(pp: number): string {
  if (pp < 40)
    return "Low pulse pressure — may indicate low stroke volume (POTS, hypovolemia).";
  if (pp <= 60) return "Pulse pressure is within normal range.";
  return "Elevated pulse pressure — may indicate increased vascular stiffness.";
}

/** MAP clinical interpretation. */
export function mapContext(map: number): string {
  if (map < 60) return "MAP below 60 — risk of hypoperfusion.";
  if (map <= 95) return "MAP is within optimal range.";
  return "MAP above 95 — elevated vascular stress.";
}

/** Positional context based on state + values. */
export function positionalContext(
  state: string,
  systolic: number,
  diastolic: number,
): string {
  const stage = bpStage(systolic, diastolic);
  if (state === "Standing" && (systolic >= 130 || diastolic >= 80)) {
    return `BP elevated while standing — possible orthostatic component. Stage: ${stage}.`;
  }
  if (state === "Standing" && systolic < 90) {
    return "Low BP while standing — possible orthostatic hypotension.";
  }
  return `Reading taken while ${state.toLowerCase()}. Stage: ${stage}.`;
}

/** Actionable suggestions based on stage + state + symptoms. */
export function bpSuggestions(
  stage: string,
  state: string,
  symptoms: string[],
): string {
  if (stage === "Hypertensive Crisis") {
    return "CRITICAL: SBP > 180 or DBP > 120. Seek emergency care immediately if symptoms are present.";
  }
  if (stage === "Stage 2 HTN") {
    return "Blood pressure is in Stage 2 HTN range. Consider retesting in 5 minutes. Contact your provider if this persists.";
  }
  if (symptoms.includes("Chest Tightness") || symptoms.includes("Palpitations")) {
    return "Chest tightness or palpitations noted — consider retesting and contacting your provider.";
  }
  if (state === "Standing" && stage !== "Normal") {
    return "Consider retesting while seated. Orthostatic readings may differ.";
  }
  return "Reading recorded. Continue monitoring per your care plan.";
}

/** Enrich a BP record with computed fields. */
export function enrichBP(bp: BloodPressure): BloodPressure {
  const stage = bpStage(bp.systolic, bp.diastolic);
  const pp = pulsePressure(bp.systolic, bp.diastolic);
  const map = meanArterialPressure(bp.systolic, bp.diastolic);
  return {
    ...bp,
    stage,
    pulse_pressure: pp,
    map,
    positional_context: positionalContext(bp.state, bp.systolic, bp.diastolic),
    suggestions: bpSuggestions(stage, bp.state, bp.symptoms),
  };
}

// ---------- Sleep ----------

export function sleepPattern(
  hours: number | null,
  quality: string | null,
): string {
  if (hours === null) return "No sleep data recorded.";
  if (quality === "Good Sleep" && hours >= 7) return "Healthy Pattern";
  if (hours < 5) return "Insufficient";
  if (hours < 6) return "Below Optimal";
  if (quality === "Poor Sleep") return "Poor Quality";
  return "Fair";
}

export function sleepInsight(
  recentAvg: number,
  previousAvg: number,
): string {
  if (recentAvg === 0 && previousAvg === 0) return "No sleep data for comparison.";
  const pct =
    previousAvg === 0
      ? recentAvg > 0
        ? 100
        : 0
      : Math.round(((recentAvg - previousAvg) / previousAvg) * 100);
  if (pct > 5) return `Sleep quality trending up (+${pct}%) over last 2 weeks.`;
  if (pct < -5) return `Sleep quality trending down (${pct}%) over last 2 weeks.`;
  return "Sleep quality stable over last 2 weeks.";
}

// ---------- Medication ----------

export function refillNeeded(
  runsOut: string | null,
): string {
  if (!runsOut) return "No run-out date set.";
  const now = new Date();
  const runOutDate = new Date(runsOut);
  const daysLeft = Math.ceil(
    (runOutDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (daysLeft <= 0) return "Refill overdue!";
  if (daysLeft <= 7) return `Refill needed in ${daysLeft} day(s).`;
  return "OK";
}

export function medicationSummary(med: Medication): string {
  const parts = [med.medication_name];
  if (med.dosage) parts.push(med.dosage);
  parts.push(`-- ${med.frequency}`);
  parts.push(`-- ${med.status}`);
  if (med.with_food) parts.push("-- With Food");
  const refill = refillNeeded(med.runs_out);
  if (refill !== "No run-out date set." && refill !== "OK") {
    parts.push(`-- ${refill}`);
  }
  return parts.join(" ");
}

// ---------- Chronic Symptom ----------

export function symptomSummary(s: ChronicSymptom): string {
  const parts = [s.chronic_symptom];
  parts.push(`-- Currently: ${s.status.replace(" and ", " & ").replace("and", "&")}`);
  parts.push(`-- Severity: ${s.typical_severity}`);
  return parts.join(" ");
}

export function providerNote(s: ChronicSymptom): string {
  const parts = [
    `${s.chronic_symptom} is currently ${s.status.toLowerCase().replace(" and ", " & ").replace("and", "&")}.`,
    `Frequency: ${s.frequency}.`,
    `Severity: ${s.typical_severity}.`,
  ];
  if (s.relief_measures.length > 0) {
    parts.push(`Relief: ${s.relief_measures.join(", ")}.`);
  }
  return parts.join(" ");
}

// ---------- Triggers ----------

const INTENSITY_SCORE: Record<string, number> = {
  Minimal: 1,
  Low: 2,
  Medium: 3,
  High: 4,
  Severe: 5,
};
const FREQUENCY_SCORE: Record<string, number> = {
  Rarely: 1,
  Occasionally: 2,
  Often: 3,
  Constant: 4,
};

export function impactScore(intensity: string, frequency: string): number {
  const i = INTENSITY_SCORE[intensity] ?? 3;
  const f = FREQUENCY_SCORE[frequency] ?? 2;
  // Max possible: 5 * 4 = 20. Normalise to 0-100.
  return Math.round(((i * f) / 20) * 100);
}

// ---------- Daily Guidance ----------

export function todaysGuidance(
  energy: string,
  pain: string,
  mood: string,
  dailyState: string,
): string {
  const parts: string[] = [];
  if (pain === "Limiting Pain" || pain === "Severe Pain") {
    parts.push("Consider pacing today — your pain is elevated.");
  }
  if (energy === "Low Energy All Day") {
    parts.push("Low energy detected. Prioritise rest and essential tasks only.");
  }
  if (dailyState === "Flare Day") {
    parts.push("Flare day — be gentle with yourself.");
  }
  if (mood === "Awful Mood") {
    parts.push("Tough mood today. It is okay to take it slow.");
  }
  if (parts.length === 0) {
    parts.push("Good day to tackle planned tasks.");
  }
  return parts.join(" ");
}

// ---------- Conditions Evidence ----------

export function conditionsEvidence(
  activeConditions: string[],
): string {
  if (activeConditions.length === 0) return "No active conditions linked.";
  return `Active conditions: ${activeConditions.join(", ")}.`;
}

// ---------- Tasks ----------

/** Get subtasks for a given parent task. */
export function getSubtasks(
  allTasks: Task[],
  parentId: string,
): Task[] {
  return allTasks.filter((t) => t.parent_item === parentId && !t.archive);
}

/**
 * Advance a task status one step in lifecycle order, wrapping from Done
 * back to Not Started so the status pill can cycle through all four
 * states from any starting point. Unknown statuses restart the cycle.
 */
export function cycleTaskStatus(status: string): TaskStatus {
  const idx = (TASK_STATUS as readonly string[]).indexOf(status);
  return TASK_STATUS[(idx + 1) % TASK_STATUS.length] as TaskStatus;
}

/** Count active (non-archived, non-Done) tasks. */
export function activeTaskCount(tasks: Task[]): number {
  return tasks.filter((t) => !t.archive && t.status !== "Done").length;
}

/** Count overdue tasks (due_date in the past and not Done). */
export function overdueTaskCount(tasks: Task[], today: string): number {
  return tasks.filter(
    (t) => !t.archive && t.status !== "Done" && t.due_date !== null && t.due_date < today,
  ).length;
}

/** Mood-aware encouragement based on today's daily log. */
export function taskEncouragement(
  energy: string,
  mood: string,
  pain: string,
): string {
  if (energy === "Low Energy All Day" && (mood === "Awful Mood" || mood === "Not That Well")) {
    return "You are having a hard day. Even small things count. Pick one tiny task if you can, or rest. Both are valid.";
  }
  if (energy === "Low Energy All Day") {
    return "Low energy today. Prioritise one small thing and let the rest wait.";
  }
  if (mood === "Awful Mood") {
    return "Tough mood. Be kind to yourself. One gentle step is enough.";
  }
  if (pain === "Severe Pain" || pain === "Limiting Pain") {
    return "Pain is high. Rest is productive too. Tackle something easy if you feel up to it.";
  }
  if (energy === "High Energy" && mood === "Good Mood") {
    return "Good energy and mood! Great time to tackle bigger tasks or get ahead.";
  }
  if (energy === "Normal Level of Energy" && mood === "I am Okay") {
    return "Steady day. A good pace is all you need.";
  }
  return "Do what you can. Every small step matters.";
}
