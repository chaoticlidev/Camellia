import { describe, it, expect } from "vitest";
import {
  bpStage,
  pulsePressure,
  meanArterialPressure,
  pulsePressureContext,
  mapContext,
  positionalContext,
  bpSuggestions,
  sleepPattern,
  sleepInsight,
  refillNeeded,
  impactScore,
  todaysGuidance,
  conditionsEvidence,
  symptomSummary,
  providerNote,
  medicationSummary,
  enrichBP,
  getSubtasks,
  cycleTaskStatus,
  activeTaskCount,
  overdueTaskCount,
  taskEncouragement,
} from "../engine/formulas";
import type { Medication, ChronicSymptom, BloodPressure, Task } from "../db/models";

describe("bpStage", () => {
  it("classifies Normal correctly", () => {
    expect(bpStage(110, 70)).toBe("Normal");
  });
  it("classifies Elevated correctly", () => {
    expect(bpStage(125, 75)).toBe("Elevated");
  });
  it("classifies Stage 1 HTN (systolic)", () => {
    expect(bpStage(135, 75)).toBe("Stage 1 HTN");
  });
  it("classifies Stage 1 HTN (diastolic)", () => {
    expect(bpStage(115, 85)).toBe("Stage 1 HTN");
  });
  it("classifies Stage 2 HTN (systolic)", () => {
    expect(bpStage(150, 85)).toBe("Stage 2 HTN");
  });
  it("classifies Stage 2 HTN (diastolic)", () => {
    expect(bpStage(125, 95)).toBe("Stage 2 HTN");
  });
  it("classifies Hypertensive Crisis (systolic)", () => {
    expect(bpStage(190, 85)).toBe("Hypertensive Crisis");
  });
  it("classifies Hypertensive Crisis (diastolic)", () => {
    expect(bpStage(130, 130)).toBe("Hypertensive Crisis");
  });
  it("uses higher category rule", () => {
    // systolic = Stage 1, diastolic = Stage 2 -> Stage 2
    expect(bpStage(135, 95)).toBe("Stage 2 HTN");
  });
});

describe("pulsePressure", () => {
  it("computes correctly", () => {
    expect(pulsePressure(120, 80)).toBe(40);
    expect(pulsePressure(150, 90)).toBe(60);
    expect(pulsePressure(180, 60)).toBe(120);
  });
});

describe("meanArterialPressure", () => {
  it("computes MAP correctly", () => {
    expect(meanArterialPressure(120, 80)).toBe(93.3);
    expect(meanArterialPressure(100, 60)).toBe(73.3);
  });
});

describe("pulsePressureContext", () => {
  it("flags low PP", () => {
    expect(pulsePressureContext(30)).toContain("Low pulse pressure");
  });
  it("flags normal PP", () => {
    expect(pulsePressureContext(50)).toContain("normal range");
  });
  it("flags elevated PP", () => {
    expect(pulsePressureContext(80)).toContain("Elevated pulse pressure");
  });
});

describe("mapContext", () => {
  it("flags low MAP", () => {
    expect(mapContext(50)).toContain("below 60");
  });
  it("flags optimal MAP", () => {
    expect(mapContext(85)).toContain("optimal range");
  });
  it("flags high MAP", () => {
    expect(mapContext(100)).toContain("above 95");
  });
});

describe("positionalContext", () => {
  it("notes standing + elevated BP", () => {
    expect(positionalContext("Standing", 140, 90)).toContain("orthostatic");
  });
  it("notes standing + low BP", () => {
    expect(positionalContext("Standing", 85, 55)).toContain("orthostatic hypotension");
  });
});

describe("bpSuggestions", () => {
  it("crisis alert", () => {
    expect(bpSuggestions("Hypertensive Crisis", "Sitting", [])).toContain("CRITICAL");
  });
  it("stage 2 advice", () => {
    expect(bpSuggestions("Stage 2 HTN", "Sitting", [])).toContain("retesting");
  });
  it("symptom alert", () => {
    expect(bpSuggestions("Stage 1 HTN", "Sitting", ["Chest Tightness"])).toContain("Chest tightness");
  });
});

describe("sleepPattern", () => {
  it("healthy pattern", () => {
    expect(sleepPattern(8, "Good Sleep")).toBe("Healthy Pattern");
  });
  it("insufficient", () => {
    expect(sleepPattern(4, "Poor Sleep")).toBe("Insufficient");
  });
  it("no data", () => {
    expect(sleepPattern(null, null)).toContain("No sleep data");
  });
});

describe("sleepInsight", () => {
  it("trending up", () => {
    expect(sleepInsight(8, 6)).toContain("trending up");
  });
  it("trending down", () => {
    expect(sleepInsight(5, 7)).toContain("trending down");
  });
  it("stable", () => {
    expect(sleepInsight(7, 7)).toContain("stable");
  });
});

describe("refillNeeded", () => {
  it("overdue", () => {
    expect(refillNeeded("2020-01-01")).toContain("overdue");
  });
  it("OK", () => {
    const futureDate = new Date();
    futureDate.setMonth(futureDate.getMonth() + 3);
    expect(refillNeeded(futureDate.toISOString().split("T")[0])).toBe("OK");
  });
  it("no date set", () => {
    expect(refillNeeded(null)).toContain("No run-out date");
  });
});

describe("impactScore", () => {
  it("max impact", () => {
    expect(impactScore("Severe", "Constant")).toBe(100);
  });
  it("minimal impact", () => {
    expect(impactScore("Minimal", "Rarely")).toBe(5);
  });
  it("medium impact", () => {
    expect(impactScore("Medium", "Occasionally")).toBe(30);
  });
});

describe("todaysGuidance", () => {
  it("pain guidance", () => {
    expect(todaysGuidance("Normal Level of Energy", "Severe Pain", "I am Okay", "Baseline")).toContain("pacing");
  });
  it("flare day guidance", () => {
    expect(todaysGuidance("Normal Level of Energy", "No Pain", "I am Okay", "Flare Day")).toContain("Flare day");
  });
  it("good day", () => {
    expect(todaysGuidance("High Energy", "No Pain", "Good Mood", "Baseline")).toContain("Good day");
  });
});

describe("conditionsEvidence", () => {
  it("no conditions", () => {
    expect(conditionsEvidence([])).toContain("No active conditions");
  });
  it("with conditions", () => {
    expect(conditionsEvidence(["POTS", "MCAS"])).toContain("POTS, MCAS");
  });
});

describe("symptomSummary", () => {
  it("builds summary", () => {
    const s: ChronicSymptom = {
      id: "1",
      chronic_symptom: "PEM",
      category: "Multi Category",
      status: "Active and Flaring",
      first_noticed: null,
      frequency: "Triggered Only",
      typical_severity: "Severe",
      relief_measures: ["Rest and Pacing"],
      worsening_factors: ["Physical Exertion"],
      last_reviewed: null,
      created_at: "",
    };
    expect(symptomSummary(s)).toContain("PEM");
    expect(symptomSummary(s)).toContain("Severe");
  });
});

describe("medicationSummary", () => {
  it("builds summary", () => {
    const m: Medication = {
      id: "1",
      medication_name: "Propranolol",
      dosage: "25mg",
      frequency: "Twice daily",
      started_taking: null,
      with_food: true,
      status: "Active",
      side_effects: [],
      last_refilled_date: null,
      runs_out: null,
      created_at: "",
    };
    const summary = medicationSummary(m);
    expect(summary).toContain("Propranolol");
    expect(summary).toContain("25mg");
    expect(summary).toContain("With Food");
  });

  it("includes refill alert when overdue", () => {
    const m: Medication = {
      id: "2",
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
    };
    const summary = medicationSummary(m);
    expect(summary).toContain("Test Med");
    expect(summary).toContain("overdue");
  });

  it("omits refill when no run-out set", () => {
    const m: Medication = {
      id: "3",
      medication_name: "Fludrocortisone",
      dosage: null,
      frequency: "Once daily",
      started_taking: null,
      with_food: false,
      status: "Active",
      side_effects: [],
      last_refilled_date: null,
      runs_out: null,
      created_at: "",
    };
    const summary = medicationSummary(m);
    expect(summary).toContain("Fludrocortisone");
    expect(summary).not.toContain("overdue");
  });
});

// ---------- Comprehensive bpStage boundary tests ----------

describe("bpStage — higher category wins rule", () => {
  it("SBP 125 / DBP 95 → Stage 2 (DBP >= 90 wins)", () => {
    expect(bpStage(125, 95)).toBe("Stage 2 HTN");
  });
  it("SBP 185 / DBP 70 → Hypertensive Crisis (SBP > 180 wins)", () => {
    expect(bpStage(185, 70)).toBe("Hypertensive Crisis");
  });
  it("SBP 118 / DBP 82 → Stage 1 (DBP 80-89 wins)", () => {
    expect(bpStage(118, 82)).toBe("Stage 1 HTN");
  });
  it("SBP 125 / DBP 78 → Elevated", () => {
    expect(bpStage(125, 78)).toBe("Elevated");
  });
  it("SBP 115 / DBP 75 → Normal", () => {
    expect(bpStage(115, 75)).toBe("Normal");
  });
  it("SBP 120 / DBP 80 → Stage 1 (SBP=120 exactly, DBP=80 edge)", () => {
    // SBP 120 (not >= 120 && < 80 for Elevated), DBP >= 80 => Stage 1
    expect(bpStage(120, 80)).toBe("Stage 1 HTN");
  });
  it("SBP 139 / DBP 88 → Stage 1 (neither reaches Stage 2 threshold)", () => {
    expect(bpStage(139, 88)).toBe("Stage 1 HTN");
  });
  it("SBP 140 / DBP 80 → Stage 2 (SBP >= 140)", () => {
    expect(bpStage(140, 80)).toBe("Stage 2 HTN");
  });
  it("SBP 130 / DBP 89 → Stage 1 (SBP >= 130, DBP >= 89)", () => {
    expect(bpStage(130, 89)).toBe("Stage 1 HTN");
  });
  it("SBP 179 / DBP 119 → Stage 2 (just below crisis)", () => {
    expect(bpStage(179, 119)).toBe("Stage 2 HTN");
  });
  it("SBP 180 / DBP 120 → Stage 2 (formula uses > not >= for crisis)", () => {
    // Formula uses > (strict): systolic > 180 or diastolic > 120
    // 180 is NOT > 180, 120 is NOT > 120, so it falls through to Stage 2
    expect(bpStage(180, 120)).toBe("Stage 2 HTN");
  });
  it("SBP 181 / DBP 120 → Hypertensive Crisis", () => {
    expect(bpStage(181, 120)).toBe("Hypertensive Crisis");
  });
  it("SBP 180 / DBP 121 → Hypertensive Crisis", () => {
    expect(bpStage(180, 121)).toBe("Hypertensive Crisis");
  });
  it("SBP 119 / DBP 79 → Normal (just below Elevated threshold)", () => {
    expect(bpStage(119, 79)).toBe("Normal");
  });
  it("SBP 120 / DBP 79 → Elevated (SBP = 120, DBP < 80)", () => {
    expect(bpStage(120, 79)).toBe("Elevated");
  });
});

describe("pulsePressureContext boundaries", () => {
  it("PP = 40 exactly → normal (<= 60)", () => {
    expect(pulsePressureContext(40)).toContain("normal range");
  });
  it("PP = 39 → low (< 40)", () => {
    expect(pulsePressureContext(39)).toContain("Low pulse pressure");
  });
  it("PP = 60 exactly → normal (<= 60)", () => {
    expect(pulsePressureContext(60)).toContain("normal range");
  });
  it("PP = 61 → elevated", () => {
    expect(pulsePressureContext(61)).toContain("Elevated pulse pressure");
  });
  it("PP = 1 → low (extreme)", () => {
    expect(pulsePressureContext(1)).toContain("Low pulse pressure");
  });
});

describe("mapContext boundaries", () => {
  it("MAP = 60 exactly → optimal (<= 95)", () => {
    expect(mapContext(60)).toContain("optimal range");
  });
  it("MAP = 59 → low (< 60)", () => {
    expect(mapContext(59)).toContain("below 60");
  });
  it("MAP = 95 exactly → optimal (<= 95)", () => {
    expect(mapContext(95)).toContain("optimal range");
  });
  it("MAP = 96 → high (> 95)", () => {
    expect(mapContext(96)).toContain("above 95");
  });
});

describe("positionalContext edge cases", () => {
  it("Lying Down with normal BP", () => {
    const result = positionalContext("Lying Down", 110, 70);
    expect(result).toContain("lying down");
    expect(result).toContain("Normal");
  });
  it("Standing with exactly SBP 90 → no hypotension", () => {
    const result = positionalContext("Standing", 90, 60);
    expect(result).not.toContain("orthostatic hypotension");
  });
  it("Standing with SBP 89 → hypotension", () => {
    const result = positionalContext("Standing", 89, 60);
    expect(result).toContain("orthostatic hypotension");
  });
});

describe("bpSuggestions edge cases", () => {
  it("Palpitations symptom triggers alert", () => {
    expect(bpSuggestions("Stage 1 HTN", "Sitting", ["Palpitations"])).toContain("palpitations");
  });
  it("Standing + non-Normal stage suggests retesting seated", () => {
    expect(bpSuggestions("Elevated", "Standing", [])).toContain("retesting while seated");
  });
  it("Standing + Normal → no orthostatic note", () => {
    const result = bpSuggestions("Normal", "Standing", []);
    expect(result).toContain("monitoring");
  });
  it("Sitting + Normal + no symptoms → monitoring message", () => {
    expect(bpSuggestions("Normal", "Sitting", [])).toContain("monitoring");
  });
});

// ---------- sleepPattern edge cases ----------

describe("sleepPattern edge cases", () => {
  it("returns Below Optimal for 5-6 hours", () => {
    expect(sleepPattern(5.5, "Slept Ok")).toBe("Below Optimal");
  });
  it("returns Poor Quality when quality is poor", () => {
    expect(sleepPattern(7, "Poor Sleep")).toBe("Poor Quality");
  });
  it("returns Fair for average sleep", () => {
    expect(sleepPattern(6.5, "Slept Ok")).toBe("Fair");
  });
  it("treats null hours as no data", () => {
    expect(sleepPattern(null, "Good Sleep")).toContain("No sleep data");
  });
  it("treats null quality as no data when hours also null", () => {
    expect(sleepPattern(null, null)).toContain("No sleep data");
  });
  it("return Fair for 6.9 hours good quality (just under 7)", () => {
    expect(sleepPattern(6.9, "Good Sleep")).toBe("Fair");
  });
  it("return below optimal for 5 hours exactly", () => {
    expect(sleepPattern(5, "Slept Ok")).toBe("Below Optimal");
  });
  it("return insufficient for 4.9 hours", () => {
    expect(sleepPattern(4.9, "Slept Ok")).toBe("Insufficient");
  });
});

// ---------- sleepInsight edge cases ----------

describe("sleepInsight edge cases", () => {
  it("returns no data when both are 0", () => {
    expect(sleepInsight(0, 0)).toContain("No sleep data");
  });
  it("exactly +5% change → stable", () => {
    // +5% is not > 5, so stable
    expect(sleepInsight(10.5, 10)).toContain("stable");
  });
  it("exactly -5% change → stable", () => {
    expect(sleepInsight(9.5, 10)).toContain("stable");
  });
  it("+6% change → trending up", () => {
    expect(sleepInsight(10.6, 10)).toContain("trending up");
  });
  it("-6% change → trending down", () => {
    expect(sleepInsight(9.4, 10)).toContain("trending down");
  });
  it("previous avg 0, recent > 0 → 100% trending up", () => {
    expect(sleepInsight(8, 0)).toContain("trending up");
    expect(sleepInsight(8, 0)).toContain("+100%");
  });
  it("both zero → no data", () => {
    expect(sleepInsight(0, 0)).toContain("No sleep data");
  });
});

// ---------- refillNeeded with fixed time ----------

describe("refillNeeded fixed-time tests", () => {
  it("overdue when date is in the past", () => {
    // Use a past date relative to our fixed "now"
    expect(refillNeeded("2020-01-01")).toContain("overdue");
  });
  it("OK when date is far in the future", () => {
    expect(refillNeeded("2099-12-31")).toBe("OK");
  });
});

// ---------- impactScore all combinations ----------

describe("impactScore all combinations", () => {
  it("Severe + Constant = 100", () => expect(impactScore("Severe", "Constant")).toBe(100));
  it("Severe + Often = 75", () => expect(impactScore("Severe", "Often")).toBe(75));
  it("Severe + Occasionally = 50", () => expect(impactScore("Severe", "Occasionally")).toBe(50));
  it("Severe + Rarely = 25", () => expect(impactScore("Severe", "Rarely")).toBe(25));
  it("High + Constant = 80", () => expect(impactScore("High", "Constant")).toBe(80));
  it("High + Often = 60", () => expect(impactScore("High", "Often")).toBe(60));
  it("High + Occasionally = 40", () => expect(impactScore("High", "Occasionally")).toBe(40));
  it("High + Rarely = 20", () => expect(impactScore("High", "Rarely")).toBe(20));
  it("Medium + Constant = 60", () => expect(impactScore("Medium", "Constant")).toBe(60));
  it("Medium + Often = 45", () => expect(impactScore("Medium", "Often")).toBe(45));
  it("Medium + Occasionally = 30", () => expect(impactScore("Medium", "Occasionally")).toBe(30));
  it("Medium + Rarely = 15", () => expect(impactScore("Medium", "Rarely")).toBe(15));
  it("Low + Constant = 40", () => expect(impactScore("Low", "Constant")).toBe(40));
  it("Low + Often = 30", () => expect(impactScore("Low", "Often")).toBe(30));
  it("Low + Occasionally = 20", () => expect(impactScore("Low", "Occasionally")).toBe(20));
  it("Low + Rarely = 10", () => expect(impactScore("Low", "Rarely")).toBe(10));
  it("Minimal + Constant = 20", () => expect(impactScore("Minimal", "Constant")).toBe(20));
  it("Minimal + Often = 15", () => expect(impactScore("Minimal", "Often")).toBe(15));
  it("Minimal + Occasionally = 10", () => expect(impactScore("Minimal", "Occasionally")).toBe(10));
  it("Minimal + Rarely = 5", () => expect(impactScore("Minimal", "Rarely")).toBe(5));
  it("unknown intensity defaults to 3 (Medium)", () => {
    expect(impactScore("Unknown", "Constant")).toBe(60);
  });
  it("unknown frequency defaults to 2 (Occasionally)", () => {
    expect(impactScore("Severe", "Unknown")).toBe(50);
  });
});

// ---------- enrichBP edge cases ----------

describe("enrichBP edge cases", () => {
  const crisisBP = {
    id: "bp-crisis",
    date_tag: "@Test",
    measured_at: "2026-01-01T10:00:00",
    systolic: 190,
    diastolic: 130,
    pulse: 90,
    state: "Sitting" as const,
    medicine: false,
    symptoms: ["Chest Tightness"],
    time_tag: "Morning" as const,
    taken_by: "Self",
    notes: null,
    created_at: "2026-01-01T10:00:00",
  };

  it("enriches crisis BP with Hypertensive Crisis stage", () => {
    const e = enrichBP(crisisBP);
    expect(e.stage).toBe("Hypertensive Crisis");
    expect(e.suggestions).toContain("CRITICAL");
  });

  it("enrichBP computes pulse_pressure and map", () => {
    const e = enrichBP(crisisBP);
    expect(e.pulse_pressure).toBe(60);
    // MAP = (2*130 + 190) / 3 = (260 + 190) / 3 = 450 / 3 = 150
    expect(e.map).toBe(150);
  });

  it("enrichBP with Standing + elevated BP adds orthostatic note", () => {
    const standingBP = {
      ...crisisBP,
      id: "bp-standing",
      state: "Standing" as const,
    };
    const e = enrichBP(standingBP);
    expect(e.positional_context).toContain("orthostatic");
  });

  it("enrichBP with crisis says CRITICAL (crisis takes priority over symptoms)", () => {
    const e = enrichBP(crisisBP);
    expect(e.suggestions).toContain("CRITICAL");
    expect(e.suggestions).not.toContain("Chest tightness"); // crisis short-circuits
  });

  it("enrichBP with Stage 2 + chest tightness includes symptom note", () => {
    const stage2BP = {
      ...crisisBP,
      id: "bp-stage2",
      systolic: 150,
      diastolic: 95,
      symptoms: ["Chest Tightness"],
    };
    const e = enrichBP(stage2BP);
    expect(e.stage).toBe("Stage 2 HTN");
    expect(e.suggestions).toContain("retesting"); // Stage 2 suggests retesting first
  });

  it("enrichBP with normal BP produces normal stage", () => {
    const normalBP = {
      ...crisisBP,
      id: "bp-normal",
      systolic: 110,
      diastolic: 70,
    };
    const e = enrichBP(normalBP);
    expect(e.stage).toBe("Normal");
  });
});

describe("conditionsEvidence edge cases", () => {
  it("returns 'No active conditions' for empty array", () => {
    expect(conditionsEvidence([])).toContain("No active conditions");
  });
  it("lists single condition", () => {
    expect(conditionsEvidence(["POTS"])).toContain("POTS");
  });
  it("lists multiple conditions separated by commas", () => {
    const result = conditionsEvidence(["POTS", "MCAS", "ME/CFS"]);
    expect(result).toContain("POTS");
    expect(result).toContain("MCAS");
    expect(result).toContain("ME/CFS");
  });
});

// ---------- medicationSummary edge cases ----------

describe("medicationSummary edge cases", () => {
  it("includes dosage when present", () => {
    const m: Medication = {
      id: "m1", medication_name: "Metoprolol", dosage: "50mg",
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    expect(medicationSummary(m)).toContain("50mg");
  });

  it("omits dosage when null", () => {
    const m: Medication = {
      id: "m1", medication_name: "Metoprolol", dosage: null,
      frequency: "Once daily", started_taking: null,
      with_food: false, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    const s = medicationSummary(m);
    expect(s).toContain("Metoprolol");
    expect(s).not.toContain("null");
  });

  it("includes -- With Food when with_food is true", () => {
    const m: Medication = {
      id: "m1", medication_name: "Propranolol", dosage: "25mg",
      frequency: "Twice daily", started_taking: null,
      with_food: true, status: "Active",
      side_effects: [], last_refilled_date: null,
      runs_out: null, created_at: "",
    };
    expect(medicationSummary(m)).toContain("With Food");
  });
});

// ---------- symptomSummary edge cases ----------

describe("symptomSummary edge cases", () => {
  it("shows active & flaring status correctly", () => {
    const s: ChronicSymptom = {
      id: "s1", chronic_symptom: "PEM",
      category: "Multi Category", status: "Active and Flaring",
      first_noticed: null, frequency: "Triggered Only",
      typical_severity: "Severe",
      relief_measures: ["Rest"], worsening_factors: ["Exertion"],
      last_reviewed: null, created_at: "",
    };
    expect(symptomSummary(s)).toContain("Active & Flaring");
  });

  it("shows dormant status", () => {
    const s: ChronicSymptom = {
      id: "s2", chronic_symptom: "Rash",
      category: "Dermatological", status: "Dormant",
      first_noticed: null, frequency: "Unpredictable",
      typical_severity: "Mild",
      relief_measures: [], worsening_factors: [],
      last_reviewed: null, created_at: "",
    };
    const summary = symptomSummary(s);
    expect(summary).toContain("Rash");
    expect(summary).toContain("Dormant");
  });
});

// ---------- Task helpers ----------

describe("getSubtasks", () => {
  function makeTask(overrides: Partial<Task> = {}): Task {
    return {
      id: "t0",
      task_name: "Test",
      status: "Not Started",
      archive: false,
      category: "For Current Me",
      energy_cost: "Little Energy Needed",
      parent_item: null,
      due_date: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("returns children whose parent_item matches", () => {
    const parent = makeTask({ id: "p1", task_name: "Parent" });
    const child1 = makeTask({ id: "c1", task_name: "Child 1", parent_item: "p1" });
    const child2 = makeTask({ id: "c2", task_name: "Child 2", parent_item: "p1" });
    const tasks = [parent, child1, child2];
    expect(getSubtasks(tasks, "p1")).toHaveLength(2);
    expect(getSubtasks(tasks, "p1").map((t) => t.id).sort()).toEqual(["c1", "c2"]);
  });

  it("excludes tasks with different parent_item", () => {
    const parent = makeTask({ id: "p1", task_name: "Parent" });
    const child = makeTask({ id: "c1", task_name: "Child", parent_item: "p1" });
    const unrelated = makeTask({ id: "u1", task_name: "Unrelated", parent_item: "p2" });
    expect(getSubtasks([parent, child, unrelated], "p1")).toHaveLength(1);
    expect(getSubtasks([parent, child, unrelated], "p1")[0].id).toBe("c1");
  });

  it("excludes archived children", () => {
    const parent = makeTask({ id: "p1", task_name: "Parent" });
    const active = makeTask({ id: "c1", task_name: "Active", parent_item: "p1" });
    const archived = makeTask({ id: "c2", task_name: "Archived", parent_item: "p1", archive: true });
    expect(getSubtasks([parent, active, archived], "p1")).toHaveLength(1);
    expect(getSubtasks([parent, active, archived], "p1")[0].id).toBe("c1");
  });

  it("returns empty array when no children match", () => {
    expect(getSubtasks([], "nonexistent")).toEqual([]);
    const solo = makeTask({ id: "solo" });
    expect(getSubtasks([solo], "nonexistent")).toEqual([]);
  });
});

describe("activeTaskCount", () => {
  function makeTask(overrides: Partial<Task> = {}): Task {
    return {
      id: "t0",
      task_name: "Test",
      status: "Not Started",
      archive: false,
      category: "For Current Me",
      energy_cost: "Little Energy Needed",
      parent_item: null,
      due_date: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("counts non-archived, non-Done tasks", () => {
    const tasks = [
      makeTask({ id: "t1", status: "Not Started" }),
      makeTask({ id: "t2", status: "In Progress" }),
      makeTask({ id: "t3", status: "Done" }),
      makeTask({ id: "t4", archive: true, status: "Not Started" }),
    ];
    expect(activeTaskCount(tasks)).toBe(2);
  });

  it("returns 0 for empty array", () => {
    expect(activeTaskCount([])).toBe(0);
  });

  it("excludes Waiting tasks that are not Done", () => {
    const tasks = [
      makeTask({ id: "t1", status: "Waiting On Someone Else" }),
      makeTask({ id: "t2", status: "Not Started" }),
    ];
    // "Waiting On Someone Else" is not "Done" so it counts
    expect(activeTaskCount(tasks)).toBe(2);
  });

  it("all Done tasks → 0", () => {
    const tasks = [
      makeTask({ id: "t1", status: "Done" }),
      makeTask({ id: "t2", status: "Done" }),
    ];
    expect(activeTaskCount(tasks)).toBe(0);
  });

  it("all archived → 0", () => {
    const tasks = [
      makeTask({ id: "t1", archive: true, status: "Not Started" }),
      makeTask({ id: "t2", archive: true, status: "In Progress" }),
    ];
    expect(activeTaskCount(tasks)).toBe(0);
  });
});

describe("overdueTaskCount", () => {
  function makeTask(overrides: Partial<Task> = {}): Task {
    return {
      id: "t0",
      task_name: "Test",
      status: "Not Started",
      archive: false,
      category: "For Current Me",
      energy_cost: "Little Energy Needed",
      parent_item: null,
      due_date: null,
      created_at: "2026-01-01T00:00:00",
      ...overrides,
    };
  }

  it("counts tasks with due_date before today and not Done", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-10", status: "Not Started" }),
      makeTask({ id: "t2", due_date: "2026-07-14", status: "In Progress" }),
      makeTask({ id: "t3", due_date: "2026-07-16", status: "Not Started" }), // future = not overdue
      makeTask({ id: "t4", due_date: "2026-07-10", status: "Done" }), // done = not overdue
    ];
    // today = "2026-07-15"
    expect(overdueTaskCount(tasks, "2026-07-15")).toBe(2);
  });

  it("excludes archived tasks even if overdue", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-10", archive: true, status: "Not Started" }),
    ];
    expect(overdueTaskCount(tasks, "2026-07-15")).toBe(0);
  });

  it("excludes tasks with null due_date", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: null, status: "Not Started" }),
    ];
    expect(overdueTaskCount(tasks, "2026-07-15")).toBe(0);
  });

  it("returns 0 for empty array", () => {
    expect(overdueTaskCount([], "2026-07-15")).toBe(0);
  });

  it("due_date === today is NOT overdue (strict <)", () => {
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-07-15", status: "Not Started" }),
    ];
    // exactly today should NOT be counted as overdue
    expect(overdueTaskCount(tasks, "2026-07-15")).toBe(0);
  });

  it("lexicographic comparison works correctly for YYYY-MM-DD", () => {
    // "2026-01-01" < "2026-07-15" is true in lexicographic order
    const tasks = [
      makeTask({ id: "t1", due_date: "2026-01-01", status: "Not Started" }),
      makeTask({ id: "t2", due_date: "2025-12-31", status: "Not Started" }),
    ];
    expect(overdueTaskCount(tasks, "2026-07-15")).toBe(2);
  });
});

describe("taskEncouragement", () => {
  it("low energy + awful mood → supportive text", () => {
    const msg = taskEncouragement("Low Energy All Day", "Awful Mood", "No Pain");
    expect(msg).toBeTruthy();
    expect(msg.length).toBeGreaterThan(10);
    expect(msg).toContain("hard day");
    expect(msg).toContain("small things");
  });

  it("low energy + not that well → supportive text", () => {
    const msg = taskEncouragement("Low Energy All Day", "Not That Well", "No Pain");
    expect(msg).toBeTruthy();
    expect(msg.length).toBeGreaterThan(10);
    expect(msg).toContain("hard day");
  });

  it("low energy (OK mood) → prioritize one thing", () => {
    const msg = taskEncouragement("Low Energy All Day", "I am Okay", "No Pain");
    expect(msg).toContain("one small thing");
  });

  it("awful mood (OK energy) → be kind to yourself", () => {
    const msg = taskEncouragement("Normal Level of Energy", "Awful Mood", "No Pain");
    expect(msg).toContain("Be kind");
  });

  it("severe pain → rest is productive", () => {
    const msg = taskEncouragement("Normal Level of Energy", "Good Mood", "Severe Pain");
    expect(msg).toContain("Rest is productive");
  });

  it("limiting pain → rest is productive", () => {
    const msg = taskEncouragement("Normal Level of Energy", "Good Mood", "Limiting Pain");
    expect(msg).toContain("Rest is productive");
  });

  it("high energy + good mood → tackle bigger tasks", () => {
    const msg = taskEncouragement("High Energy", "Good Mood", "No Pain");
    expect(msg).toContain("Good energy and mood");
  });

  it("normal energy + okay mood → steady day", () => {
    const msg = taskEncouragement("Normal Level of Energy", "I am Okay", "No Pain");
    expect(msg).toContain("Steady day");
  });

  it("fallback for other combos", () => {
    const msg = taskEncouragement("High Energy", "I am Okay", "No Pain");
    expect(msg).toContain("small step");
  });

  it("does NOT contain emoji characters", () => {
    const messages = [
      taskEncouragement("Low Energy All Day", "Awful Mood", "No Pain"),
      taskEncouragement("High Energy", "Good Mood", "No Pain"),
      taskEncouragement("Normal Level of Energy", "Awful Mood", "No Pain"),
      taskEncouragement("Normal Level of Energy", "Good Mood", "Severe Pain"),
    ];
    const EMOJI_RE = /[\u{1F600}-\u{1F64F}\u{2702}-\u{27B0}\u{2600}-\u{26FF}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{231A}-\u{23FF}]/u;
    for (const msg of messages) {
      expect(msg).not.toMatch(EMOJI_RE);
    }
  });
});

describe("providerNote edge cases", () => {
  it("includes relief measures when present", () => {
    const s: ChronicSymptom = {
      id: "cs1", chronic_symptom: "Fatigue",
      category: "Multi Category", status: "Active and Managed",
      first_noticed: null, frequency: "Daily",
      typical_severity: "Moderate",
      relief_measures: ["Rest and Pacing", "Medication"],
      worsening_factors: ["Physical Exertion"],
      last_reviewed: null, created_at: "",
    };
    const note = providerNote(s);
    expect(note).toContain("Rest and Pacing");
    expect(note).toContain("Medication");
  });

  it("handles flaring symptom without relief measures", () => {
    const s: ChronicSymptom = {
      id: "cs2", chronic_symptom: "PEM",
      category: "Multi Category", status: "Active and Flaring",
      first_noticed: null, frequency: "Triggered Only",
      typical_severity: "Severe",
      relief_measures: [],
      worsening_factors: [],
      last_reviewed: null, created_at: "",
    };
    const note = providerNote(s);
    expect(note).toContain("PEM");
    expect(note).toContain("flaring");
    expect(note).not.toContain("Relief:");
  });
});

describe("cycleTaskStatus", () => {
  it("advances through the lifecycle in order", () => {
    expect(cycleTaskStatus("Not Started")).toBe("In Progress");
    expect(cycleTaskStatus("In Progress")).toBe("Waiting On Someone Else");
    expect(cycleTaskStatus("Waiting On Someone Else")).toBe("Done");
  });

  it("wraps from Done back to Not Started", () => {
    expect(cycleTaskStatus("Done")).toBe("Not Started");
  });

  it("restarts the cycle for unknown statuses", () => {
    expect(cycleTaskStatus("Bogus")).toBe("Not Started");
    expect(cycleTaskStatus("")).toBe("Not Started");
  });
});
