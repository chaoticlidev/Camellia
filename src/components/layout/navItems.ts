/**
 * Shared navigation definitions for the mobile bottom nav and the desktop
 * sidebar. One list drives both views so the mobile view (<1024px) and the
 * desktop view (>=1024px) stay in sync without duplicating tab data.
 *
 * Camellia is desktop-first: the sidebar is the primary navigation on wide
 * windows, and the bottom nav is the same destinations in the mobile view.
 */
import type { Page } from "../../App";
import type { IconName } from "../common/Icon";

export interface NavItem {
  id: Page;
  label: string;
  icon: IconName;
  /** Sidebar section heading this item belongs under on desktop. */
  section: string;
}

/** Primary destinations shown in the mobile bottom nav. */
export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Home", icon: "dashboard", section: "Main" },
  { id: "daily-log", label: "Log", icon: "daily-log", section: "Main" },
  { id: "journal", label: "Journal", icon: "journal", section: "Main" },
  { id: "bp-tracker", label: "BP", icon: "bp-tracker", section: "Main" },
  { id: "tasks", label: "Tasks", icon: "tasks", section: "Main" },
  { id: "settings", label: "Settings", icon: "settings", section: "Main" },
];

/** Every destination, grouped for the desktop sidebar. */
export const ALL_NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Home", icon: "dashboard", section: "Main" },
  { id: "daily-log", label: "Daily Log", icon: "daily-log", section: "Main" },
  { id: "journal", label: "Journal", icon: "journal", section: "Main" },
  { id: "bp-tracker", label: "Blood Pressure", icon: "bp-tracker", section: "Health" },
  { id: "symptoms", label: "Symptoms", icon: "symptoms", section: "Health" },
  { id: "medications", label: "Medications", icon: "medications", section: "Health" },
  { id: "triggers", label: "Triggers", icon: "triggers", section: "Health" },
  { id: "conditions", label: "Conditions", icon: "conditions", section: "Health" },
  { id: "providers", label: "Providers", icon: "providers", section: "Health" },
  { id: "tasks", label: "Tasks", icon: "tasks", section: "Plan" },
  { id: "task-board", label: "Task Board", icon: "task-board", section: "Plan" },
  { id: "reminders", label: "Reminders", icon: "reminders", section: "Plan" },
  { id: "insights", label: "Insights", icon: "insights", section: "Plan" },
  { id: "export", label: "Export", icon: "export", section: "Plan" },
  { id: "resources", label: "Resources", icon: "resources", section: "Plan" },
  { id: "boredom", label: "Boredom Checker", icon: "boredom", section: "Plan" },
  { id: "settings", label: "Settings", icon: "settings", section: "Main" },
];

export const SIDEBAR_SECTIONS = ["Main", "Health", "Plan"] as const;
