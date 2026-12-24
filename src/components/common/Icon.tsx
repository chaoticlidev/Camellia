/**
 * Camellia icon system (Y2K design system, spec 2).
 *
 * Every glyph is a Lucide React SVG line icon rendered at stroke-width 1.6.
 * No emojis and no unicode symbols anywhere in the UI. The Camellia section
 * names (`dashboard`, `bp-tracker`, ...) are kept as the public API so
 * existing call sites do not change; each name maps to the Lucide icon
 * assigned to that screen in the design system. Color inherits from
 * `currentColor` unless a caller passes an explicit `color`.
 */
import {
  Home,
  Pencil,
  HeartPulse,
  Wrench,
  CheckSquare,
  ClipboardList,
  Download,
  Settings,
  Bell,
  BarChart3,
  Zap,
  Shield,
  User,
  Pill,
  NotebookPen,
  Star,
  Moon,
  Sun,
  Sparkles,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Calendar,
  Clock,
  Check,
  Play,
  Pause,
  Bookmark,
  Dices,
  Rss,
  RefreshCw,
  Eye,
  EyeOff,
  type LucideIcon,
} from "lucide-react";

export type IconName =
  | "dashboard"
  | "daily-log"
  | "bp-tracker"
  | "symptoms"
  | "medications"
  | "tasks"
  | "task-board"
  | "export"
  | "settings"
  | "reminders"
  | "insights"
  | "triggers"
  | "conditions"
  | "providers"
  | "journal"
  | "star"
  | "moon"
  | "sun"
  | "sparkles"
  | "plus"
  | "trash"
  | "pencil"
  | "warning"
  | "success"
  | "chevron-right"
  | "calendar"
  | "clock"
  | "check"
  | "play"
  | "pause"
  | "resources"
  | "boredom"
  | "rss"
  | "refresh"
  | "eye"
  | "eye-off";

const ICONS: Record<IconName, LucideIcon> = {
  dashboard: Home,
  "daily-log": Pencil,
  "bp-tracker": HeartPulse,
  symptoms: Wrench,
  medications: Pill,
  tasks: CheckSquare,
  "task-board": ClipboardList,
  export: Download,
  settings: Settings,
  reminders: Bell,
  insights: BarChart3,
  triggers: Zap,
  conditions: Shield,
  providers: User,
  journal: NotebookPen,
  star: Star,
  moon: Moon,
  sun: Sun,
  sparkles: Sparkles,
  plus: Plus,
  trash: Trash2,
  pencil: Pencil,
  warning: AlertTriangle,
  success: CheckCircle2,
  "chevron-right": ChevronRight,
  calendar: Calendar,
  clock: Clock,
  check: Check,
  play: Play,
  pause: Pause,
  resources: Bookmark,
  boredom: Dices,
  rss: Rss,
  refresh: RefreshCw,
  eye: Eye,
  "eye-off": EyeOff,
};

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  /** Fill the glyph (used for filled ratings, e.g. provider stars). */
  filled?: boolean;
  strokeWidth?: number;
  className?: string;
  /** Accessible label. When omitted the icon is decorative (aria-hidden). */
  label?: string;
}

export function Icon({
  name,
  size = 20,
  color = "currentColor",
  filled = false,
  strokeWidth = 1.6,
  className,
  label,
}: IconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      size={size}
      color={color}
      fill={filled ? "currentColor" : "none"}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}
