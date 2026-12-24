/**
 * Camellia export engine.
 *
 * Pure functions that generate Markdown reports from stored data.
 * All reports include a medical disclaimer footer.
 * Users can print reports to PDF via the browser's print dialog.
 */

import type {
  DailyLog,
  BloodPressure,
  Medication,
  ChronicSymptom,
  Trigger,
  Condition,
  HealthProvider,
  Appointment,
} from "../db/models";
import { bpStage, refillNeeded, symptomSummary, providerNote, impactScore } from "../engine/formulas";

export const DISCLAIMER = `
---

**Disclaimer:** Camellia is a personal tracking tool. This report does not
constitute medical advice, diagnosis, or treatment. Always consult your
healthcare provider for medical decisions.
`.trim();

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---------- Provider Report ----------

export function generateProviderReport(data: {
  dailyLogs: DailyLog[];
  bloodPressures: BloodPressure[];
  medications: Medication[];
  symptoms: ChronicSymptom[];
  conditions: Condition[];
  providers: HealthProvider[];
  startDate?: string;
  endDate?: string;
}): string {
  const lines: string[] = [];

  lines.push("# Camellia Health Report");
  lines.push("");
  lines.push(`**Generated:** ${formatDate(new Date().toISOString())}`);
  if (data.startDate && data.endDate) {
    lines.push(`**Period:** ${formatDate(data.startDate)} to ${formatDate(data.endDate)}`);
  }
  lines.push("");

  // Daily Logs summary
  lines.push("## Daily Logs");
  lines.push("");
  if (data.dailyLogs.length === 0) {
    lines.push("No daily logs recorded for this period.");
  } else {
    lines.push(`Total entries: ${data.dailyLogs.length}`);
    lines.push("");
    const energyCounts: Record<string, number> = {};
    const moodCounts: Record<string, number> = {};
    data.dailyLogs.forEach((log) => {
      energyCounts[log.energy] = (energyCounts[log.energy] || 0) + 1;
      moodCounts[log.mood] = (moodCounts[log.mood] || 0) + 1;
    });
    lines.push("**Energy Distribution:**");
    Object.entries(energyCounts).forEach(([k, v]) => {
      lines.push(`- ${k}: ${v} days`);
    });
    lines.push("");
    lines.push("**Mood Distribution:**");
    Object.entries(moodCounts).forEach(([k, v]) => {
      lines.push(`- ${k}: ${v} days`);
    });
  }
  lines.push("");

  // Blood Pressure
  lines.push("## Blood Pressure");
  lines.push("");
  if (data.bloodPressures.length === 0) {
    lines.push("No BP readings recorded for this period.");
  } else {
    const sysArr = data.bloodPressures.map((bp) => bp.systolic);
    const diaArr = data.bloodPressures.map((bp) => bp.diastolic);
    const avgSys = Math.round(sysArr.reduce((a, b) => a + b, 0) / sysArr.length);
    const avgDia = Math.round(diaArr.reduce((a, b) => a + b, 0) / diaArr.length);
    const minSys = Math.min(...sysArr);
    const maxSys = Math.max(...sysArr);
    const minDia = Math.min(...diaArr);
    const maxDia = Math.max(...diaArr);

    lines.push(`Readings: ${data.bloodPressures.length}`);
    lines.push(`Average: ${avgSys}/${avgDia} mmHg`);
    lines.push(`Range: ${minSys}-${maxSys}/${minDia}-${maxDia} mmHg`);
    lines.push(`Average stage: ${bpStage(avgSys, avgDia)}`);
    lines.push("");
    lines.push("| Date | BP | Stage | State | Symptoms |");
    lines.push("|------|-----|-------|-------|----------|");
    data.bloodPressures.slice(0, 30).forEach((bp) => {
      lines.push(
        `| ${formatDateTime(bp.measured_at)} | ${bp.systolic}/${bp.diastolic} | ${bpStage(bp.systolic, bp.diastolic)} | ${bp.state} | ${(bp.symptoms || []).join(", ") || "None"} |`,
      );
    });
  }
  lines.push("");

  // Medications
  lines.push("## Current Medications");
  lines.push("");
  if (data.medications.length === 0) {
    lines.push("No medications recorded.");
  } else {
    data.medications.forEach((m) => {
      const refill = refillNeeded(m.runs_out);
      lines.push(`- **${m.medication_name}** ${m.dosage ?? ""} -- ${m.frequency} (${m.status})`);
      if (refill !== "No run-out date set." && refill !== "OK") {
        lines.push(`  - Refill: ${refill}`);
      }
    });
  }
  lines.push("");

  // Chronic Symptoms
  lines.push("## Chronic Symptoms");
  lines.push("");
  if (data.symptoms.length === 0) {
    lines.push("No chronic symptoms recorded.");
  } else {
    data.symptoms.forEach((s) => {
      lines.push(`- ${providerNote(s)}`);
    });
  }
  lines.push("");

  // Conditions
  lines.push("## Conditions");
  lines.push("");
  if (data.conditions.length === 0) {
    lines.push("No conditions recorded.");
  } else {
    data.conditions.forEach((c) => {
      lines.push(`- **${c.condition_name}** (${c.diagnostic_code ?? "no code"}) -- ${c.health_status}`);
    });
  }
  lines.push("");

  // Providers
  lines.push("## Healthcare Providers");
  lines.push("");
  if (data.providers.length === 0) {
    lines.push("No providers recorded.");
  } else {
    data.providers.forEach((p) => {
      lines.push(`- **${p.provider_name}** -- ${p.specialties.join(", ")} (${p.status})`);
    });
  }
  lines.push("");

  lines.push(DISCLAIMER);
  return lines.join("\n");
}

// ---------- BP Summary ----------

export function generateBPSummary(bps: BloodPressure[]): string {
  const lines: string[] = [];
  lines.push("# Blood Pressure Summary");
  lines.push("");
  lines.push(`**Generated:** ${formatDate(new Date().toISOString())}`);
  lines.push("");

  if (bps.length === 0) {
    lines.push("No BP readings recorded.");
  } else {
    const sysArr = bps.map((bp) => bp.systolic);
    const diaArr = bps.map((bp) => bp.diastolic);
    const avgSys = Math.round(sysArr.reduce((a, b) => a + b, 0) / sysArr.length);
    const avgDia = Math.round(diaArr.reduce((a, b) => a + b, 0) / diaArr.length);

    lines.push(`**Total Readings:** ${bps.length}`);
    lines.push(`**Average:** ${avgSys}/${avgDia} mmHg`);
    lines.push(`**Stage:** ${bpStage(avgSys, avgDia)}`);
    lines.push("");
    lines.push("| Date | Time | Systolic | Diastolic | Pulse | State | Stage |");
    lines.push("|------|------|----------|-----------|-------|-------|-------|");
    bps.forEach((bp) => {
      lines.push(
        `| ${formatDate(bp.measured_at)} | ${bp.time_tag} | ${bp.systolic} | ${bp.diastolic} | ${bp.pulse ?? "n/a"} | ${bp.state} | ${bpStage(bp.systolic, bp.diastolic)} |`,
      );
    });
  }

  lines.push("");
  lines.push(DISCLAIMER);
  return lines.join("\n");
}

// ---------- Medication List ----------

export function generateMedicationList(meds: Medication[]): string {
  const lines: string[] = [];
  lines.push("# Medication List");
  lines.push("");
  lines.push(`**Generated:** ${formatDate(new Date().toISOString())}`);
  lines.push("");

  if (meds.length === 0) {
    lines.push("No medications recorded.");
  } else {
    meds.forEach((m) => {
      const refill = refillNeeded(m.runs_out);
      lines.push(`## ${m.medication_name}`);
      lines.push(`- **Dosage:** ${m.dosage ?? "Not specified"}`);
      lines.push(`- **Frequency:** ${m.frequency}`);
      lines.push(`- **Status:** ${m.status}`);
      lines.push(`- **With food:** ${m.with_food ? "Yes" : "No"}`);
      if (m.started_taking) lines.push(`- **Started:** ${formatDate(m.started_taking)}`);
      if (m.side_effects.length > 0) lines.push(`- **Side effects:** ${m.side_effects.join(", ")}`);
      if (refill !== "No run-out date set.") lines.push(`- **Refill:** ${refill}`);
      lines.push("");
    });
  }

  lines.push(DISCLAIMER);
  return lines.join("\n");
}

// ---------- Symptom Summary ----------

export function generateSymptomSummary(symptoms: ChronicSymptom[]): string {
  const lines: string[] = [];
  lines.push("# Symptom Summary");
  lines.push("");
  lines.push(`**Generated:** ${formatDate(new Date().toISOString())}`);
  lines.push("");

  if (symptoms.length === 0) {
    lines.push("No chronic symptoms recorded.");
  } else {
    lines.push(`**Total symptoms:** ${symptoms.length}`);
    lines.push("");
    symptoms.forEach((s) => {
      lines.push(`## ${s.chronic_symptom}`);
      lines.push(`- **Category:** ${s.category}`);
      lines.push(`- **Status:** ${s.status}`);
      lines.push(`- **Frequency:** ${s.frequency}`);
      lines.push(`- **Typical severity:** ${s.typical_severity}`);
      if (s.relief_measures.length > 0) lines.push(`- **Relief measures:** ${s.relief_measures.join(", ")}`);
      if (s.worsening_factors.length > 0) lines.push(`- **Worsening factors:** ${s.worsening_factors.join(", ")}`);
      if (s.first_noticed) lines.push(`- **First noticed:** ${formatDate(s.first_noticed)}`);
      lines.push("");
    });
  }

  lines.push(DISCLAIMER);
  return lines.join("\n");
}

// ---------- Visit Prep ----------

export function generateVisitPrep(data: {
  dailyLogs: DailyLog[];
  bloodPressures: BloodPressure[];
  triggers: Trigger[];
  medications: Medication[];
  conditions: Condition[];
  symptoms: ChronicSymptom[];
  providers: HealthProvider[];
  appointment?: Appointment;
}): string {
  const lines: string[] = [];
  lines.push("# Visit Prep Document");
  lines.push("");
  lines.push(`**Generated:** ${formatDate(new Date().toISOString())}`);
  if (data.appointment) {
    lines.push(`**For appointment:** ${data.appointment.event_name} on ${formatDate(data.appointment.date)}`);
  }
  lines.push("");

  // Two weeks of daily logs
  lines.push("## Last 2 Weeks of Daily Logs");
  lines.push("");
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  const recentLogs = data.dailyLogs.filter(
    (l) => new Date(l.date) >= twoWeeksAgo,
  );
  if (recentLogs.length === 0) {
    lines.push("No daily logs in the past 2 weeks.");
  } else {
    lines.push(`Entries: ${recentLogs.length}`);
    recentLogs.forEach((l) => {
      lines.push(
        `- **${l.date}**: Energy ${l.energy}, Pain ${l.pain}, Mood ${l.mood}, State ${l.daily_state}`,
      );
    });
  }
  lines.push("");

  // Three months BP
  lines.push("## Last 3 Months Blood Pressure");
  lines.push("");
  const threeMonthsAgo = new Date();
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  const recentBP = data.bloodPressures.filter(
    (bp) => new Date(bp.measured_at) >= threeMonthsAgo,
  );
  if (recentBP.length === 0) {
    lines.push("No BP readings in the past 3 months.");
  } else {
    const sysArr = recentBP.map((bp) => bp.systolic);
    const diaArr = recentBP.map((bp) => bp.diastolic);
    const avgSys = Math.round(sysArr.reduce((a, b) => a + b, 0) / sysArr.length);
    const avgDia = Math.round(diaArr.reduce((a, b) => a + b, 0) / diaArr.length);
    lines.push(`Readings: ${recentBP.length}`);
    lines.push(`Average: ${avgSys}/${avgDia} mmHg (${bpStage(avgSys, avgDia)})`);
  }
  lines.push("");

  // Month of triggers
  lines.push("## Last Month Triggers");
  lines.push("");
  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
  const recentTriggers = data.triggers.filter(
    (t) => new Date(t.date) >= oneMonthAgo,
  );
  if (recentTriggers.length === 0) {
    lines.push("No triggers in the past month.");
  } else {
    recentTriggers.forEach((t) => {
      lines.push(`- **${t.trigger_event}** (${t.category}) -- Intensity: ${t.intensity}, Score: ${impactScore(t.intensity, t.frequency)}/100`);
    });
  }
  lines.push("");

  // Active medications
  lines.push("## Active Medications");
  lines.push("");
  const activeMeds = data.medications.filter((m) => m.status === "Active");
  if (activeMeds.length === 0) {
    lines.push("No active medications.");
  } else {
    activeMeds.forEach((m) => {
      lines.push(`- **${m.medication_name}** ${m.dosage ?? ""} -- ${m.frequency}`);
    });
  }
  lines.push("");

  // Active conditions
  lines.push("## Active Conditions");
  lines.push("");
  const activeConditions = data.conditions.filter(
    (c) => c.health_status === "Active" || c.health_status === "Managed",
  );
  if (activeConditions.length === 0) {
    lines.push("No active conditions.");
  } else {
    activeConditions.forEach((c) => {
      lines.push(`- **${c.condition_name}** (${c.diagnostic_code ?? "no code"}) -- ${c.health_status}`);
    });
  }
  lines.push("");

  // Questions for provider
  lines.push("## Questions for Your Provider");
  lines.push("");
  lines.push("- (Add your questions here before your visit)");
  lines.push("");

  lines.push(DISCLAIMER);
  return lines.join("\n");
}

// ---------- Markdown Download ----------

export function downloadMarkdown(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
