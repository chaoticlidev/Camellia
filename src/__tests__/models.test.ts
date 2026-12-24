/**
 * Model / enum verification tests.
 *
 * Verifies that enum arrays are complete, contain no "Other",
 * and match the plan's specified categories.
 */

import { describe, it, expect } from "vitest";
import {
  BODY_SYSTEM_CATEGORIES,
  ENERGY_LEVELS,
  SLEEP_QUALITY,
  PAIN_LEVELS,
  DAILY_SYMPTOMS,
  MOODS,
  DAILY_STATES,
  BP_STATES,
  BP_TIME_TAGS,
  SYMPTOM_STATUS,
  SYMPTOM_FREQUENCY,
  TYPICAL_SEVERITY,
  RELIEF_MEASURES,
  WORSENING_FACTORS,
  TRIGGER_CATEGORIES,
  INTENSITY_LEVELS,
  TRIGGER_FREQUENCY,
  MEDICATION_FREQUENCIES,
  MEDICATION_STATUS,
  CONDITION_STATUS,
  PROVIDER_TYPES,
  PROVIDER_SPECIALTIES,
  PROVIDER_STATUS,
  APPOINTMENT_TYPES,
  APPOINTMENT_CATEGORIES,
  APPOINTMENT_STATUS,
  TASK_STATUS,
  TASK_CATEGORIES,
  ENERGY_COSTS,
  BP_SYMPTOMS,
} from "../db/models";

// ---------- Hard-rule: No "Other" in any enum ----------

describe("Hard-rule: No 'Other' in any enum array", () => {
  const enumArrays: { name: string; values: readonly string[] }[] = [
    ["ENERGY_LEVELS", ENERGY_LEVELS],
    ["SLEEP_QUALITY", SLEEP_QUALITY],
    ["PAIN_LEVELS", PAIN_LEVELS],
    ["DAILY_SYMPTOMS", DAILY_SYMPTOMS],
    ["MOODS", MOODS],
    ["DAILY_STATES", DAILY_STATES],
    ["BP_STATES", BP_STATES],
    ["BP_TIME_TAGS", BP_TIME_TAGS],
    ["BODY_SYSTEM_CATEGORIES", BODY_SYSTEM_CATEGORIES],
    ["SYMPTOM_STATUS", SYMPTOM_STATUS],
    ["SYMPTOM_FREQUENCY", SYMPTOM_FREQUENCY],
    ["TYPICAL_SEVERITY", TYPICAL_SEVERITY],
    ["RELIEF_MEASURES", RELIEF_MEASURES],
    ["WORSENING_FACTORS", WORSENING_FACTORS],
    ["TRIGGER_CATEGORIES", TRIGGER_CATEGORIES],
    ["INTENSITY_LEVELS", INTENSITY_LEVELS],
    ["TRIGGER_FREQUENCY", TRIGGER_FREQUENCY],
    ["MEDICATION_FREQUENCIES", MEDICATION_FREQUENCIES],
    ["MEDICATION_STATUS", MEDICATION_STATUS],
    ["CONDITION_STATUS", CONDITION_STATUS],
    ["PROVIDER_TYPES", PROVIDER_TYPES],
    ["PROVIDER_SPECIALTIES", PROVIDER_SPECIALTIES],
    ["PROVIDER_STATUS", PROVIDER_STATUS],
    ["APPOINTMENT_TYPES", APPOINTMENT_TYPES],
    ["APPOINTMENT_CATEGORIES", APPOINTMENT_CATEGORIES],
    ["APPOINTMENT_STATUS", APPOINTMENT_STATUS],
    ["TASK_STATUS", TASK_STATUS],
    ["TASK_CATEGORIES", TASK_CATEGORIES],
    ["ENERGY_COSTS", ENERGY_COSTS],
    ["BP_SYMPTOMS", BP_SYMPTOMS],
  ].map(([name, values]) => ({ name: name as string, values: values as readonly string[] }));

  it.each(enumArrays)("$name contains no 'Other' variant", ({ name, values }) => {
    for (const v of values) {
      expect(v.toLowerCase()).not.toBe("other");
      expect(v).not.toMatch(/^Other/);
    }
  });

  it("BODY_SYSTEM_CATEGORIES contains exactly 13 categories (no more, no less)", () => {
    expect(BODY_SYSTEM_CATEGORIES.length).toBe(13);
  });

  it("BODY_SYSTEM_CATEGORIES includes all required body systems", () => {
    const required = [
      "Cardiovascular",
      "Respiratory",
      "Neurological",
      "Musculoskeletal",
      "Gastrointestinal",
      "Genitourinary",
      "Dermatological",
      "Endocrine/Metabolic",
      "Immune/Allergic",
      "Psychiatric",
      "Sensory",
      "Hematological",
      "Multi Category",
    ];
    expect([...BODY_SYSTEM_CATEGORIES].sort()).toEqual([...required].sort());
  });
});

// ---------- Enum value counts ----------

describe("Enum value completeness", () => {
  it("ENERGY_LEVELS has 4 levels", () => {
    expect(ENERGY_LEVELS).toHaveLength(4);
  });

  it("SLEEP_QUALITY has 3 options", () => {
    expect(SLEEP_QUALITY).toHaveLength(3);
  });

  it("PAIN_LEVELS has 5 levels", () => {
    expect(PAIN_LEVELS).toHaveLength(5);
  });

  it("DAILY_SYMPTOMS has 11 options", () => {
    expect(DAILY_SYMPTOMS).toHaveLength(11);
  });

  it("MOODS has 5 moods", () => {
    expect(MOODS).toHaveLength(5);
  });

  it("DAILY_STATES has 7 states", () => {
    expect(DAILY_STATES).toHaveLength(7);
  });

  it("BP_STATES has 3 states", () => {
    expect(BP_STATES).toHaveLength(3);
  });

  it("BP_TIME_TAGS has 7 tags", () => {
    expect(BP_TIME_TAGS).toHaveLength(7);
  });

  it("SYMPTOM_STATUS has 4 statuses", () => {
    expect(SYMPTOM_STATUS).toHaveLength(4);
  });

  it("SYMPTOM_FREQUENCY has 6 frequencies", () => {
    expect(SYMPTOM_FREQUENCY).toHaveLength(6);
  });

  it("TYPICAL_SEVERITY has 4 levels", () => {
    expect(TYPICAL_SEVERITY).toHaveLength(4);
  });

  it("RELIEF_MEASURES has 9 measures", () => {
    expect(RELIEF_MEASURES).toHaveLength(9);
  });

  it("WORSENING_FACTORS has 10 factors", () => {
    expect(WORSENING_FACTORS).toHaveLength(10);
  });

  it("TRIGGER_CATEGORIES has 8 categories", () => {
    expect(TRIGGER_CATEGORIES).toHaveLength(8);
  });

  it("INTENSITY_LEVELS has 5 levels", () => {
    expect(INTENSITY_LEVELS).toHaveLength(5);
  });

  it("TRIGGER_FREQUENCY has 4 levels", () => {
    expect(TRIGGER_FREQUENCY).toHaveLength(4);
  });

  it("MEDICATION_FREQUENCIES has 8 frequencies", () => {
    expect(MEDICATION_FREQUENCIES).toHaveLength(8);
  });

  it("MEDICATION_STATUS has 4 statuses", () => {
    expect(MEDICATION_STATUS).toHaveLength(4);
  });

  it("CONDITION_STATUS has 4 statuses", () => {
    expect(CONDITION_STATUS).toHaveLength(4);
  });

  it("PROVIDER_TYPES has 9 types", () => {
    expect(PROVIDER_TYPES).toHaveLength(9);
  });

  it("PROVIDER_SPECIALTIES has 12 specialties", () => {
    expect(PROVIDER_SPECIALTIES).toHaveLength(12);
  });

  it("PROVIDER_STATUS has 6 statuses", () => {
    expect(PROVIDER_STATUS).toHaveLength(6);
  });

  it("APPOINTMENT_TYPES has 2 types", () => {
    expect(APPOINTMENT_TYPES).toHaveLength(2);
  });

  it("APPOINTMENT_CATEGORIES has 7 categories", () => {
    expect(APPOINTMENT_CATEGORIES).toHaveLength(7);
  });

  it("APPOINTMENT_STATUS has 3 statuses", () => {
    expect(APPOINTMENT_STATUS).toHaveLength(3);
  });

  it("TASK_STATUS has 4 statuses", () => {
    expect(TASK_STATUS).toHaveLength(4);
  });

  it("TASK_CATEGORIES has 3 categories", () => {
    expect(TASK_CATEGORIES).toHaveLength(3);
  });

  it("ENERGY_COSTS has 3 levels", () => {
    expect(ENERGY_COSTS).toHaveLength(3);
  });

  it("BP_SYMPTOMS has 6 symptoms", () => {
    expect(BP_SYMPTOMS).toHaveLength(6);
  });
});
