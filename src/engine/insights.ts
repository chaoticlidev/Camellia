/**
 * Camellia insights / flags engine.
 *
 * Pure functions that analyse data and produce insights and flags.
 * These are called from the UI and run entirely client-side.
 */

import type {
  BloodPressure,
  Medication,
  DailyLog,
  ChronicSymptom,
  Insight,
  Flag,
} from "../db/models";
import {
  bpStage,
  meanArterialPressure,
  pulsePressure,
  enrichBP,
  refillNeeded,
} from "./formulas";

// ---------- Trend Analysis ----------

/**
 * Compare average BP before and after a medication start date.
 * Returns an Insight with the percentage change.
 */
export function medicationEffectInsight(
  bps: BloodPressure[],
  medication: Medication,
): Insight | null {
  if (!medication.started_taking) return null;
  if (medication.status !== "Active") return null;

  const startDate = medication.started_taking;

  const before = bps.filter((bp) => bp.measured_at < startDate);
  const after = bps.filter((bp) => bp.measured_at >= startDate);

  if (before.length < 2 || after.length < 2) return null;

  const avgBeforeSystolic =
    before.reduce((sum, bp) => sum + bp.systolic, 0) / before.length;
  const avgAfterSystolic =
    after.reduce((sum, bp) => sum + bp.systolic, 0) / after.length;
  const avgBeforeDiastolic =
    before.reduce((sum, bp) => sum + bp.diastolic, 0) / before.length;
  const avgAfterDiastolic =
    after.reduce((sum, bp) => sum + bp.diastolic, 0) / after.length;

  const systolicChange =
    avgBeforeSystolic === 0
      ? 0
      : Math.round(
          ((avgAfterSystolic - avgBeforeSystolic) / avgBeforeSystolic) * 100,
        );
  const diastolicChange =
    avgBeforeDiastolic === 0
      ? 0
      : Math.round(
          ((avgAfterDiastolic - avgBeforeDiastolic) / avgBeforeDiastolic) *
            100,
        );

  const direction = systolicChange < 0 ? "down" : "up";
  const absChange = Math.abs(systolicChange);

  return {
    id: `med-effect-${medication.id}`,
    type: "trend",
    title: `BP since starting ${medication.medication_name}`,
    body: `Since starting ${medication.medication_name} on ${startDate}, your average systolic BP is ${direction} ${absChange}% (from ${Math.round(avgBeforeSystolic)} to ${Math.round(avgAfterSystolic)}). Diastolic ${diastolicChange < 0 ? "down" : "up"} ${Math.abs(diastolicChange)}% (from ${Math.round(avgBeforeDiastolic)} to ${Math.round(avgAfterDiastolic)}).`,
    severity: systolicChange < 0 ? "info" : "warning",
    created_at: new Date().toISOString(),
  };
}

/**
 * General BP trend over a date range.
 * Compares the first half of readings to the second half.
 */
export function bpTrendInsight(bps: BloodPressure[]): Insight | null {
  if (bps.length < 4) return null;

  const sorted = [...bps].sort(
    (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime(),
  );
  const mid = Math.floor(sorted.length / 2);
  const firstHalf = sorted.slice(0, mid);
  const secondHalf = sorted.slice(mid);

  const avgFirst =
    firstHalf.reduce((s, bp) => s + bp.systolic, 0) / firstHalf.length;
  const avgSecond =
    secondHalf.reduce((s, bp) => s + bp.systolic, 0) / secondHalf.length;

  const change =
    avgFirst === 0
      ? 0
      : Math.round(((avgSecond - avgFirst) / avgFirst) * 100);

  const dir = change < 0 ? "decreased" : "increased";
  const abs = Math.abs(change);

  return {
    id: "bp-trend-general",
    type: "trend",
    title: "BP Trend",
    body: `Your average systolic BP has ${dir} ${abs}% over the recorded period (from ${Math.round(avgFirst)} to ${Math.round(avgSecond)}).`,
    severity: change < -5 ? "info" : change > 5 ? "warning" : "info",
    created_at: new Date().toISOString(),
  };
}

/**
 * Sleep trend: compare last 7 entries to the 7 before that.
 */
export function sleepTrendInsight(logs: DailyLog[]): Insight | null {
  const withSleep = logs
    .filter((l) => l.sleep_hours !== null)
    .sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

  if (withSleep.length < 8) return null;

  const recent7 = withSleep.slice(0, 7);
  const prev7 = withSleep.slice(7, 14);

  const avgRecent =
    recent7.reduce((s, l) => s + (l.sleep_hours ?? 0), 0) / recent7.length;
  const avgPrev =
    prev7.length > 0
      ? prev7.reduce((s, l) => s + (l.sleep_hours ?? 0), 0) / prev7.length
      : 0;

  if (avgPrev === 0) return null;

  const change = Math.round(((avgRecent - avgPrev) / avgPrev) * 100);
  const dir = change > 0 ? "improved" : "decreased";

  return {
    id: "sleep-trend",
    type: "trend",
    title: "Sleep Trend",
    body: `Sleep has ${dir} ${Math.abs(change)}% over the last 2 weeks (avg ${avgRecent.toFixed(1)}h vs ${avgPrev.toFixed(1)}h).`,
    severity: change > 5 ? "info" : change < -5 ? "warning" : "info",
    created_at: new Date().toISOString(),
  };
}

// ---------- Flag / Alert System ----------

/**
 * Check for BP crisis: SBP > 180 or DBP > 120.
 */
export function checkBPCrisis(bp: BloodPressure): Flag | null {
  if (bp.systolic > 180 || bp.diastolic > 120) {
    return {
      id: `bp-crisis-${bp.id}`,
      type: "bp_crisis",
      title: "BP CRISIS",
      body: `Reading of ${bp.systolic}/${bp.diastolic} mmHg exceeds crisis threshold (SBP > 180 or DBP > 120). Seek emergency care if symptoms are present.`,
      severity: "alert",
      created_at: new Date().toISOString(),
      dismissed: false,
    };
  }
  return null;
}

/**
 * Check for medications needing refill.
 */
export function checkRefillNeeded(meds: Medication[]): Flag[] {
  return meds
    .filter((m) => m.status === "Active" && m.runs_out)
    .map((m) => {
      const msg = refillNeeded(m.runs_out);
      if (msg === "OK" || msg === "No run-out date set.") return null;
      return {
        id: `refill-${m.id}`,
        type: "refill_needed",
        title: `Refill: ${m.medication_name}`,
        body: `${m.medication_name} (${m.dosage ?? "no dosage set"}) -- ${msg}`,
        severity: msg.includes("overdue") ? "alert" : "warning",
        created_at: new Date().toISOString(),
        dismissed: false,
      };
    })
    .filter((f): f is Flag => f !== null);
}

/**
 * Check for flaring symptoms.
 */
export function checkSymptomFlare(symptoms: ChronicSymptom[]): Flag[] {
  return symptoms
    .filter((s) => s.status === "Active and Flaring")
    .map((s) => ({
      id: `flare-${s.id}`,
      type: "flare" as const,
      title: `Flaring: ${s.chronic_symptom}`,
      body: `${s.chronic_symptom} is currently flaring. Severity: ${s.typical_severity}. Frequency: ${s.frequency}.`,
      severity: "warning" as const,
      created_at: new Date().toISOString(),
      dismissed: false,
    }));
}

/**
 * Check for symptoms not reviewed in 3+ months.
 */
export function checkReviewOverdue(symptoms: ChronicSymptom[]): Flag[] {
  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  const cutoff = threeMonthsAgo.toISOString().split("T")[0];

  return symptoms
    .filter(
      (s) =>
        s.status !== "Resolved" &&
        (!s.last_reviewed || s.last_reviewed < cutoff),
    )
    .map((s) => ({
      id: `review-${s.id}`,
      type: "review_overdue" as const,
      title: `Review overdue: ${s.chronic_symptom}`,
      body: `${s.chronic_symptom} has not been reviewed since ${s.last_reviewed ?? "never"}. Consider reviewing with your provider.`,
      severity: "warning" as const,
      created_at: new Date().toISOString(),
      dismissed: false,
    }));
}

/**
 * Generate all active flags from current data.
 */
export function generateAllFlags(data: {
  latestBP: BloodPressure | null;
  medications: Medication[];
  symptoms: ChronicSymptom[];
}): Flag[] {
  const flags: Flag[] = [];

  if (data.latestBP) {
    const crisis = checkBPCrisis(data.latestBP);
    if (crisis) flags.push(crisis);
  }

  flags.push(...checkRefillNeeded(data.medications));
  flags.push(...checkSymptomFlare(data.symptoms));
  flags.push(...checkReviewOverdue(data.symptoms));

  return flags;
}

/**
 * Generate all insights from current data.
 */
export function generateAllInsights(data: {
  bps: BloodPressure[];
  medications: Medication[];
  dailyLogs: DailyLog[];
}): Insight[] {
  const insights: Insight[] = [];

  const bpTrend = bpTrendInsight(data.bps);
  if (bpTrend) insights.push(bpTrend);

  const sleepTrend = sleepTrendInsight(data.dailyLogs);
  if (sleepTrend) insights.push(sleepTrend);

  for (const med of data.medications) {
    const effect = medicationEffectInsight(data.bps, med);
    if (effect) insights.push(effect);
  }

  return insights;
}

/**
 * Weekly summary: aggregate stats for the past 7 days.
 */
export function weeklySummary(logs: DailyLog[]): string {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const weekStr = weekAgo.toISOString().split("T")[0];

  const recent = logs.filter((l) => l.date >= weekStr);
  if (recent.length === 0) return "No data logged in the past 7 days.";

  const avgSleep =
    recent
      .filter((l) => l.sleep_hours !== null)
      .reduce((s, l) => s + (l.sleep_hours ?? 0), 0) /
    (recent.filter((l) => l.sleep_hours !== null).length || 1);
  const flareDays = recent.filter((l) => l.daily_state === "Flare Day").length;
  const avgPainIndex =
    recent.reduce((s, l) => {
      const map: Record<string, number> = {
        "No Pain": 0,
        "Barely Any Pain": 1,
        "Noticeable Pain": 2,
        "Limiting Pain": 3,
        "Severe Pain": 4,
      };
      return s + (map[l.pain] ?? 0);
    }, 0) / recent.length;

  return `Last 7 days: ${recent.length} entries logged. Avg sleep: ${avgSleep.toFixed(1)}h. Flare days: ${flareDays}. Avg pain level: ${avgPainIndex.toFixed(1)}/4.`;
}
