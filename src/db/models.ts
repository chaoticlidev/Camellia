/**
 * Camellia data models.
 *
 * Every model mirrors a SQLite table. Fields marked with "computed" are
 * derived at the application layer (formula engine) and never stored.
 */

// ---------- Enums / option lists (no "Other" anywhere) ----------

export const ENERGY_LEVELS = [
  "High Energy",
  "Normal Level of Energy",
  "Normal to Low Energy",
  "Low Energy All Day",
] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];

export const SLEEP_QUALITY = ["Poor Sleep", "Slept Ok", "Good Sleep"] as const;
export type SleepQuality = (typeof SLEEP_QUALITY)[number];

export const PAIN_LEVELS = [
  "No Pain",
  "Barely Any Pain",
  "Noticeable Pain",
  "Limiting Pain",
  "Severe Pain",
] as const;
export type PainLevel = (typeof PAIN_LEVELS)[number];

export const DAILY_SYMPTOMS = [
  "Fatigue",
  "Brain Fog",
  "Dizziness",
  "Headache",
  "Nausea",
  "Body Pain",
  "Muscle Weakness",
  "Fast Heart Rate",
  "High Blood Pressure",
  "Toilet Troubles",
  "Nightmare",
] as const;
export type DailySymptom = (typeof DAILY_SYMPTOMS)[number];

export const MOODS = [
  "Good Mood",
  "I am Okay",
  "Meh Mood",
  "Not That Well",
  "Awful Mood",
] as const;
export type Mood = (typeof MOODS)[number];

export const DAILY_STATES = [
  "Baseline",
  "Flare Day",
  "Recovery",
  "Appointment Day",
  "Migraine",
  "Menstrual",
  "High Symptom Burden",
] as const;
export type DailyState = (typeof DAILY_STATES)[number];

export const BP_STATES = ["Sitting", "Standing", "Lying Down"] as const;
export type BPState = (typeof BP_STATES)[number];

export const BP_TIME_TAGS = [
  "Waking",
  "Morning",
  "Afternoon",
  "Evening",
  "Post-Workout",
  "Post-Medication",
  "Middle of Night",
] as const;
export type BPTimeTag = (typeof BP_TIME_TAGS)[number];

export const BODY_SYSTEM_CATEGORIES = [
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
] as const;
export type BodySystemCategory = (typeof BODY_SYSTEM_CATEGORIES)[number];

export const SYMPTOM_STATUS = [
  "Active and Flaring",
  "Active and Managed",
  "Dormant",
  "Resolved",
] as const;
export type SymptomStatus = (typeof SYMPTOM_STATUS)[number];

export const SYMPTOM_FREQUENCY = [
  "Constant",
  "Daily",
  "Weekly Episodes",
  "Monthly Episodes",
  "Unpredictable",
  "Triggered Only",
] as const;
export type SymptomFrequency = (typeof SYMPTOM_FREQUENCY)[number];

export const TYPICAL_SEVERITY = [
  "Severe",
  "Moderate",
  "Mild",
  "Variable",
] as const;
export type TypicalSeverity = (typeof TYPICAL_SEVERITY)[number];

export const RELIEF_MEASURES = [
  "Rest and Pacing",
  "Medication",
  "Hydration/Electrolytes",
  "Heat",
  "Cold",
  "Darkness/Quiet",
  "Position Change",
  "Compression",
  "Nothing Helps Yet",
] as const;
export type ReliefMeasure = (typeof RELIEF_MEASURES)[number];

export const WORSENING_FACTORS = [
  "Physical Exertion",
  "Cognitive Exertion",
  "Standing",
  "Temperature",
  "Stress",
  "Lack of Sleep",
  "Hormonal Shifts",
  "High Blood Sugar",
  "Hunger",
  "Sensory Overload",
] as const;
export type WorseningFactor = (typeof WORSENING_FACTORS)[number];

export const TRIGGER_CATEGORIES = [
  "Environmental",
  "Social",
  "Physical",
  "Emotional",
  "Dietary",
  "Sleep",
  "Stress",
  "Weather",
] as const;
export type TriggerCategory = (typeof TRIGGER_CATEGORIES)[number];

export const INTENSITY_LEVELS = [
  "Minimal",
  "Low",
  "Medium",
  "High",
  "Severe",
] as const;
export type IntensityLevel = (typeof INTENSITY_LEVELS)[number];

export const TRIGGER_FREQUENCY = [
  "Constant",
  "Often",
  "Occasionally",
  "Rarely",
] as const;
export type TriggerFrequency = (typeof TRIGGER_FREQUENCY)[number];

export const MEDICATION_FREQUENCIES = [
  "Once daily",
  "Twice daily",
  "Three times daily",
  "Four times daily",
  "Weekly",
  "Monthly",
  "As needed (PRN)",
  "Every other day",
] as const;
export type MedicationFrequency = (typeof MEDICATION_FREQUENCIES)[number];

export const MEDICATION_STATUS = [
  "Active",
  "Paused",
  "As needed",
  "Discontinued",
] as const;
export type MedicationStatus = (typeof MEDICATION_STATUS)[number];

export const CONDITION_STATUS = [
  "Active",
  "Managed",
  "History",
  "Resolved",
] as const;
export type ConditionStatus = (typeof CONDITION_STATUS)[number];

export const PROVIDER_TYPES = [
  "Primary Care",
  "Specialist",
  "Hospital",
  "Urgent Care",
  "Telemedicine",
  "Dental",
  "Mental Health",
  "Physical Therapy",
  "Internal Medicine",
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const PROVIDER_SPECIALTIES = [
  "Primary Care",
  "Cardiology",
  "Speech Therapy",
  "Obstetrics and Gynecology",
  "Sleep Medicine",
  "Neurology",
  "Dermatology",
  "Psychiatry",
  "Rheumatology",
  "Internal Medicine",
  "Orthopedics",
  "ENT",
] as const;
export type ProviderSpecialty = (typeof PROVIDER_SPECIALTIES)[number];

export const PROVIDER_STATUS = [
  "Currently Seeing",
  "Havent Seen Yet",
  "See As Needed",
  "Never Saw",
  "Stopped Seeing",
  "Plan to Drop",
] as const;
export type ProviderStatusChoice = (typeof PROVIDER_STATUS)[number];

export const APPOINTMENT_TYPES = ["Appointment", "Event"] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const APPOINTMENT_CATEGORIES = [
  "Medical Appt",
  "Lab/Test",
  "Procedure/Surgery",
  "Therapy",
  "Work/School",
  "Social Event",
  "Community Resource",
] as const;
export type AppointmentCategory = (typeof APPOINTMENT_CATEGORIES)[number];

export const APPOINTMENT_STATUS = [
  "Not scheduled",
  "Upcoming",
  "Done",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUS)[number];

export const TASK_STATUS = [
  "Not Started",
  "In Progress",
  "Waiting On Someone Else",
  "Done",
] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];

export const TASK_CATEGORIES = [
  "For Future Me",
  "For Current Me",
  "Ask for Help",
] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const ENERGY_COSTS = [
  "Lots of Energy Needed",
  "Decent Amount of Energy",
  "Little Energy Needed",
] as const;
export type EnergyCost = (typeof ENERGY_COSTS)[number];

export const BP_SYMPTOMS = [
  "Fatigue",
  "Dizziness",
  "Headache",
  "Palpitations",
  "Chest Tightness",
  "No Symptoms",
] as const;
export type BPSymptom = (typeof BP_SYMPTOMS)[number];

// ---------- Row interfaces ----------

export interface DailyLog {
  id: string;
  date: string;
  energy: EnergyLevel;
  meds_taken: boolean;
  sleep_hours: number | null;
  sleep_quality: SleepQuality | null;
  pain: PainLevel;
  symptoms: DailySymptom[];
  mood: Mood;
  daily_state: DailyState;
  entry_status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;

  // Computed (not stored)
  sleep_pattern?: string;
  todays_guidance?: string;
}

export interface BloodPressure {
  id: string;
  date_tag: string;
  measured_at: string;
  systolic: number;
  diastolic: number;
  pulse: number | null;
  state: BPState;
  medicine: boolean;
  symptoms: BPSymptom[];
  time_tag: BPTimeTag;
  taken_by: string;
  notes: string | null;
  created_at: string;

  // Computed (not stored)
  stage?: string;
  pulse_pressure?: number;
  map?: number;
  positional_context?: string;
  suggestions?: string;
}

export interface ChronicSymptom {
  id: string;
  chronic_symptom: string;
  category: BodySystemCategory;
  status: SymptomStatus;
  first_noticed: string | null;
  frequency: SymptomFrequency;
  typical_severity: TypicalSeverity;
  relief_measures: ReliefMeasure[];
  worsening_factors: WorseningFactor[];
  last_reviewed: string | null;
  created_at: string;

  // Computed
  symptom_summary?: string;
}

export interface Trigger {
  id: string;
  trigger_event: string;
  date: string;
  category: TriggerCategory;
  intensity: IntensityLevel;
  frequency: TriggerFrequency;
  associated_factors: string[];
  location: string | null;
  pattern_notes: string | null;
  response_reaction: string | null;
  created_at: string;

  // Computed
  impact_score?: number;
}

export interface Medication {
  id: string;
  medication_name: string;
  dosage: string | null;
  frequency: MedicationFrequency;
  started_taking: string | null;
  with_food: boolean;
  status: MedicationStatus;
  side_effects: string[];
  last_refilled_date: string | null;
  runs_out: string | null;
  created_at: string;

  // Computed
  refill_needed?: string;
  medication_summary?: string;
}

export interface Condition {
  id: string;
  condition_name: string;
  diagnostic_code: string | null;
  date_diagnosed: string | null;
  health_status: ConditionStatus;
  category: BodySystemCategory;
  created_at: string;
}

export interface HealthProvider {
  id: string;
  provider_name: string;
  type: ProviderType;
  specialties: ProviderSpecialty[];
  status: ProviderStatusChoice;
  address: string | null;
  phone: string | null;
  rating_score: number | null;
  last_visit_date: string | null;
  next_appt: string | null;
  notes: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  event_name: string;
  type: AppointmentType;
  date: string;
  category: AppointmentCategory;
  status: AppointmentStatus;
  provider_id: string | null;
  content: string | null;
  notes: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  task_name: string;
  status: TaskStatus;
  archive: boolean;
  category: TaskCategory;
  energy_cost: EnergyCost;
  parent_item: string | null;
  due_date: string | null;
  created_at: string;
}

export const REMINDER_TYPES = ["Medication", "Appointment", "Custom"] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

export const REMINDER_REPEAT = ["None", "Daily", "Weekly"] as const;
export type ReminderRepeat = (typeof REMINDER_REPEAT)[number];

export interface Reminder {
  id: string;
  reminder_type: ReminderType;
  title: string;
  message: string | null;
  reminder_at: string; // ISO-8601 datetime
  repeat: ReminderRepeat;
  enabled: boolean;
  medication_id: string | null;
  appointment_id: string | null;
  created_at: string;
}

// ---------- Insight / flag types ----------

export interface Insight {
  id: string;
  type: "trend" | "flag" | "summary";
  title: string;
  body: string;
  severity: "info" | "warning" | "alert";
  created_at: string;
}

export interface Flag {
  id: string;
  type: "bp_crisis" | "refill_needed" | "flare" | "review_overdue";
  title: string;
  body: string;
  severity: "warning" | "alert";
  created_at: string;
  dismissed: boolean;
}

// ---------- Journal ----------

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  source: "Typed" | "Voice-to-Text";
  audioFileName: string | null;
  tags: string[];
  date: string;
  mood: string | null;
  created_at: string;
  updated_at: string;
}

// ---------- MIA / Inactivity Protocol ----------

export interface MIASettings {
  enabled: boolean;
  inactivityThresholdHours: number;
  autoLogState: string;
  autoLogEnergy: string;
  autoLogPain: string;
  notifyOnAutoLog: boolean;
  exemptHoursStart: number;
  exemptHoursEnd: number;
}

// ---------- Accessibility ----------

export interface AccessibilitySettings {
  fontSize: "small" | "medium" | "large" | "extra-large";
  highContrast: boolean;
  reducedMotion: boolean;
}

// ---------- Resource Library (Phase 10) ----------

export const RESOURCE_CATEGORIES = [
  "Article",
  "Video",
  "Book",
  "Podcast",
  "Website",
  "Course",
  "Community",
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export interface Resource {
  id: string;
  title: string;
  url: string;
  description: string;
  category: ResourceCategory;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface RssArticle {
  /** Stable id derived from the article link (see rssArticleId). */
  id: string;
  feed_url: string;
  title: string;
  link: string;
  summary: string;
  published_at: string | null;
  fetched_at: string;
  is_read: boolean;
}
