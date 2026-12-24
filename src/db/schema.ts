/**
 * Camellia SQLite schema.
 *
 * Tables are derived from the plan's data models (Section 3).
 * - All category fields use comprehensive body-system categories (no "Other").
 * - All data models support user-defined / custom entries.
 * - Period Tracker and Disability Hub are excluded per plan.
 */

export const SCHEMA_SQL = `
-- UUID generation is handled in application code (crypto.randomUUID).
-- Timestamps use ISO-8601 text stored as DATETIME.

-- -----------------------------------------------------------------
-- 3.1 Daily Log
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_log (
  id               TEXT PRIMARY KEY,
  date             TEXT NOT NULL UNIQUE,           -- YYYY-MM-DD
  energy           TEXT NOT NULL DEFAULT 'Normal Level of Energy',
  meds_taken       INTEGER NOT NULL DEFAULT 0,     -- boolean
  sleep_hours      REAL,
  sleep_quality    TEXT,
  pain             TEXT NOT NULL DEFAULT 'No Pain',
  symptoms         TEXT NOT NULL DEFAULT '[]',     -- JSON array
  mood             TEXT NOT NULL DEFAULT 'I am Okay',
  daily_state      TEXT NOT NULL DEFAULT 'Baseline',
  entry_status     TEXT NOT NULL DEFAULT 'Logged',
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.2 Blood Pressure Tracker
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_pressure (
  id               TEXT PRIMARY KEY,
  date_tag         TEXT NOT NULL,                  -- e.g. "@July 12, 2026"
  measured_at      TEXT NOT NULL,                  -- ISO-8601 datetime
  systolic         INTEGER NOT NULL,
  diastolic        INTEGER NOT NULL,
  pulse            INTEGER,
  state            TEXT NOT NULL DEFAULT 'Sitting',
  medicine         INTEGER NOT NULL DEFAULT 0,     -- boolean
  symptoms         TEXT NOT NULL DEFAULT '[]',     -- JSON array
  time_tag         TEXT NOT NULL DEFAULT 'Morning',
  taken_by         TEXT NOT NULL DEFAULT 'Self',
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.3 Chronic Symptoms
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chronic_symptoms (
  id               TEXT PRIMARY KEY,
  chronic_symptom  TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Multi Category',
  status           TEXT NOT NULL DEFAULT 'Active and Managed',
  first_noticed    TEXT,
  frequency        TEXT NOT NULL DEFAULT 'Unpredictable',
  typical_severity TEXT NOT NULL DEFAULT 'Variable',
  relief_measures  TEXT NOT NULL DEFAULT '[]',     -- JSON array
  worsening_factors TEXT NOT NULL DEFAULT '[]',    -- JSON array
  last_reviewed    TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.4 Triggers and Correlations
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS triggers (
  id               TEXT PRIMARY KEY,
  trigger_event    TEXT NOT NULL,
  date             TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Physical',
  intensity        TEXT NOT NULL DEFAULT 'Medium',
  frequency        TEXT NOT NULL DEFAULT 'Occasionally',
  associated_factors TEXT NOT NULL DEFAULT '[]',   -- JSON array
  location         TEXT,
  pattern_notes    TEXT,
  response_reaction TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.5 Medications
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medications (
  id               TEXT PRIMARY KEY,
  medication_name  TEXT NOT NULL,
  dosage           TEXT,
  frequency        TEXT NOT NULL DEFAULT 'Once daily',
  started_taking   TEXT,
  with_food        INTEGER NOT NULL DEFAULT 0,     -- boolean
  status           TEXT NOT NULL DEFAULT 'Active',
  side_effects     TEXT NOT NULL DEFAULT '[]',     -- JSON array
  last_refilled_date TEXT,
  runs_out         TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.6 Conditions
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conditions (
  id               TEXT PRIMARY KEY,
  condition_name   TEXT NOT NULL,
  diagnostic_code  TEXT,
  date_diagnosed   TEXT,
  health_status    TEXT NOT NULL DEFAULT 'Active',
  category         TEXT NOT NULL DEFAULT 'Multi Category',
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.8 Health Providers
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS health_providers (
  id               TEXT PRIMARY KEY,
  provider_name    TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'Primary Care',
  specialties      TEXT NOT NULL DEFAULT '[]',     -- JSON array
  status           TEXT NOT NULL DEFAULT 'Currently Seeing',
  address          TEXT,
  phone            TEXT,
  rating_score     INTEGER,
  last_visit_date  TEXT,
  next_appt        TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 3.9 Appointments and Events
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id               TEXT PRIMARY KEY,
  event_name       TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'Appointment',
  date             TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'Medical Appt',
  status           TEXT NOT NULL DEFAULT 'Not scheduled',
  provider_id      TEXT,
  content          TEXT,
  notes            TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (provider_id) REFERENCES health_providers(id)
);

-- -----------------------------------------------------------------
-- 3.10 Tasks (What to Do)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id               TEXT PRIMARY KEY,
  task_name        TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'Not Started',
  archive          INTEGER NOT NULL DEFAULT 0,
  category         TEXT NOT NULL DEFAULT 'For Current Me',
  energy_cost      TEXT NOT NULL DEFAULT 'Little Energy Needed',
  parent_item      TEXT,
  due_date         TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (parent_item) REFERENCES tasks(id)
);

-- -----------------------------------------------------------------
-- 3.11 Reminders
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reminders (
  id               TEXT PRIMARY KEY,
  reminder_type    TEXT NOT NULL DEFAULT 'Custom',
  title            TEXT NOT NULL,
  message          TEXT,
  reminder_at      TEXT NOT NULL,
  repeat           TEXT NOT NULL DEFAULT 'None',
  enabled          INTEGER NOT NULL DEFAULT 1,
  medication_id    TEXT,
  appointment_id   TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE SET NULL,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
);

-- -----------------------------------------------------------------
-- Medication-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medication_symptoms (
  medication_id    TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (medication_id, symptom_id),
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Trigger-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trigger_symptoms (
  trigger_id       TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (trigger_id, symptom_id),
  FOREIGN KEY (trigger_id) REFERENCES triggers(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Daily Log-Symptom link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_log_symptoms (
  daily_log_id     TEXT NOT NULL,
  symptom_id       TEXT NOT NULL,
  PRIMARY KEY (daily_log_id, symptom_id),
  FOREIGN KEY (daily_log_id) REFERENCES daily_log(id) ON DELETE CASCADE,
  FOREIGN KEY (symptom_id) REFERENCES chronic_symptoms(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Condition-Medication link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS condition_medications (
  condition_id     TEXT NOT NULL,
  medication_id    TEXT NOT NULL,
  PRIMARY KEY (condition_id, medication_id),
  FOREIGN KEY (condition_id) REFERENCES conditions(id) ON DELETE CASCADE,
  FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- Condition-Provider link (many-to-many)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS condition_providers (
  condition_id     TEXT NOT NULL,
  provider_id      TEXT NOT NULL,
  PRIMARY KEY (condition_id, provider_id),
  FOREIGN KEY (condition_id) REFERENCES conditions(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_id) REFERENCES health_providers(id) ON DELETE CASCADE
);

-- -----------------------------------------------------------------
-- 7.3 Journal
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS journals (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  content          TEXT NOT NULL DEFAULT '',
  source           TEXT NOT NULL DEFAULT 'Typed',
  audio_file_name  TEXT,
  tags             TEXT NOT NULL DEFAULT '[]',
  date             TEXT NOT NULL,
  mood             TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- -----------------------------------------------------------------
-- 7.4 Resources, RSS cache, and app settings (Phase 10)
-- -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS resources (
  id               TEXT PRIMARY KEY,
  title            TEXT NOT NULL DEFAULT '',
  url              TEXT NOT NULL DEFAULT '',
  description      TEXT NOT NULL DEFAULT '',
  category         TEXT NOT NULL DEFAULT 'Article',
  tags             TEXT NOT NULL DEFAULT '[]',
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rss_articles (
  id               TEXT PRIMARY KEY,
  feed_url         TEXT NOT NULL DEFAULT '',
  title            TEXT NOT NULL DEFAULT '',
  link             TEXT NOT NULL DEFAULT '',
  summary          TEXT NOT NULL DEFAULT '',
  published_at     TEXT,
  fetched_at       TEXT NOT NULL DEFAULT (datetime('now')),
  is_read          INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_settings (
  key              TEXT PRIMARY KEY,
  value            TEXT NOT NULL DEFAULT ''
);

-- -----------------------------------------------------------------
-- Indexes
-- -----------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_daily_log_date ON daily_log(date);
CREATE INDEX IF NOT EXISTS idx_bp_measured_at ON blood_pressure(measured_at);
CREATE INDEX IF NOT EXISTS idx_bp_date_tag ON blood_pressure(date_tag);
CREATE INDEX IF NOT EXISTS idx_medications_status ON medications(status);
CREATE INDEX IF NOT EXISTS idx_conditions_status ON conditions(health_status);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_reminders_at ON reminders(reminder_at);
CREATE INDEX IF NOT EXISTS idx_reminders_enabled ON reminders(enabled);
CREATE INDEX IF NOT EXISTS idx_journals_date ON journals(date);
CREATE INDEX IF NOT EXISTS idx_resources_category ON resources(category);
CREATE INDEX IF NOT EXISTS idx_rss_articles_feed ON rss_articles(feed_url);
CREATE INDEX IF NOT EXISTS idx_rss_articles_fetched ON rss_articles(fetched_at);
`;
