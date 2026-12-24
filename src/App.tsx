import { useState, useEffect, useCallback, Suspense, lazy } from "react";
import { ThemeProvider } from "./theme/ThemeProvider";
import { MobileNav } from "./components/layout/MobileNav";
import { DesktopNav } from "./components/layout/DesktopNav";
import { Dashboard } from "./components/layout/Dashboard";
import { ToastContainer } from "./components/notifications/ToastContainer";
import { AccessibilityProvider } from "./components/accessibility/AccessibilityProvider";
import { MedicalDisclaimer } from "./components/disclaimers/MedicalDisclaimer";
import { getDatabase } from "./db/storage";
import { useMIACheck } from "./hooks/useMIACheck";

// Lazy page chunks (Phase 12 performance): only Dashboard and the shell
// load eagerly; every other page splits into its own bundle so startup
// and per-page loads stay fast as the app grows.
const DailyLogForm = lazy(() =>
  import("./components/daily-log/DailyLogForm").then((m) => ({
    default: m.DailyLogForm,
  })),
);
const BPTracker = lazy(() =>
  import("./components/bp-tracker/BPTracker").then((m) => ({
    default: m.BPTracker,
  })),
);
const ChronicSymptomList = lazy(() =>
  import("./components/chronic-symptoms/ChronicSymptomList").then((m) => ({
    default: m.ChronicSymptomList,
  })),
);
const MedicationList = lazy(() =>
  import("./components/medications/MedicationList").then((m) => ({
    default: m.MedicationList,
  })),
);
const TriggerList = lazy(() =>
  import("./components/triggers/TriggerList").then((m) => ({
    default: m.TriggerList,
  })),
);
const ConditionList = lazy(() =>
  import("./components/conditions/ConditionList").then((m) => ({
    default: m.ConditionList,
  })),
);
const ProviderList = lazy(() =>
  import("./components/providers/ProviderList").then((m) => ({
    default: m.ProviderList,
  })),
);
const InsightsDashboard = lazy(() =>
  import("./components/insights/InsightsDashboard").then((m) => ({
    default: m.InsightsDashboard,
  })),
);
const Settings = lazy(() =>
  import("./components/settings/Settings").then((m) => ({
    default: m.Settings,
  })),
);
const TaskList = lazy(() =>
  import("./components/tasks/TaskList").then((m) => ({ default: m.TaskList })),
);
const TaskBoard = lazy(() =>
  import("./components/tasks/TaskBoard").then((m) => ({
    default: m.TaskBoard,
  })),
);
const ExportPanel = lazy(() =>
  import("./components/export/ExportPanel").then((m) => ({
    default: m.ExportPanel,
  })),
);
const ReminderList = lazy(() =>
  import("./components/reminders/ReminderList").then((m) => ({
    default: m.ReminderList,
  })),
);
const JournalPage = lazy(() =>
  import("./components/journal/JournalPage").then((m) => ({
    default: m.JournalPage,
  })),
);
const ResourceList = lazy(() =>
  import("./components/resources/ResourceList").then((m) => ({
    default: m.ResourceList,
  })),
);
const BoredomChecker = lazy(() =>
  import("./components/boredom/BoredomChecker").then((m) => ({
    default: m.BoredomChecker,
  })),
);

export type Page =
  | "dashboard"
  | "daily-log"
  | "bp-tracker"
  | "symptoms"
  | "medications"
  | "triggers"
  | "conditions"
  | "providers"
  | "insights"
  | "tasks"
  | "task-board"
  | "export"
  | "reminders"
  | "journal"
  | "resources"
  | "boredom"
  | "settings";

function AppContent() {
  const [page, setPage] = useState<Page>("dashboard");
  const [dbReady, setDbReady] = useState(false);
  // null = not yet checked, false = must acknowledge, true = acknowledged
  const [disclaimerAck, setDisclaimerAck] = useState<boolean | null>(null);

  useEffect(() => {
    // Open the DB, reconcile DB-backed settings into localStorage mirrors
    // (theme/MIA/accessibility/feeds), check the disclaimer gate, render.
    getDatabase()
      .then(async () => {
        let acknowledged = false;
        try {
          const {
            syncSettingsFromDatabase,
            loadSettingFromDatabase,
            SETTING_KEYS,
          } = await import("./services/appSettings");
          await syncSettingsFromDatabase();
          const dbAck = await loadSettingFromDatabase(
            SETTING_KEYS.medicalDisclaimer,
          );
          let localAck: string | null = null;
          try {
            localAck = localStorage.getItem(SETTING_KEYS.medicalDisclaimer);
          } catch {
            localAck = null;
          }
          acknowledged = dbAck === "true" || localAck === "true";
        } catch {
          // Settings sync is best-effort; mirrors remain.
        }
        setDisclaimerAck(acknowledged);
        setDbReady(true);
      })
      .catch(() => {
        setDisclaimerAck(false);
        setDbReady(true);
      });
  }, []);

  // Activate MIA (inactivity auto-logging) protocol
  useMIACheck();

  const navigate = useCallback((p: Page) => setPage(p), []);

  const handleAcknowledgeDisclaimer = useCallback(async () => {
    try {
      const { persistSetting, SETTING_KEYS } = await import(
        "./services/appSettings"
      );
      persistSetting(SETTING_KEYS.medicalDisclaimer, "true");
    } catch {
      try {
        localStorage.setItem("camellia-medical-disclaimer-acknowledged", "true");
      } catch {
        // Best-effort; gate lifts for this session regardless.
      }
    }
    setDisclaimerAck(true);
  }, []);

  if (!dbReady) {
    return (
      <div
        role="status"
        aria-label="Loading Camellia"
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          color: "var(--text-tertiary)",
          backgroundColor: "var(--page-bg)",
          fontSize: "13px",
        }}
      >
        Loading Camellia...
      </div>
    );
  }

  const renderPage = () => {
    switch (page) {
      case "dashboard":
        return <Dashboard onNavigate={navigate} />;
      case "daily-log":
        return <DailyLogForm />;
      case "bp-tracker":
        return <BPTracker />;
      case "symptoms":
        return <ChronicSymptomList />;
      case "medications":
        return <MedicationList />;
      case "triggers":
        return <TriggerList />;
      case "conditions":
        return <ConditionList />;
      case "providers":
        return <ProviderList />;
      case "insights":
        return <InsightsDashboard />;
      case "tasks":
        return <TaskList />;
      case "task-board":
        return <TaskBoard />;
      case "export":
        return <ExportPanel onNavigate={navigate} />;
      case "reminders":
        return <ReminderList />;
      case "journal":
        return <JournalPage />;
      case "resources":
        return <ResourceList />;
      case "boredom":
        return <BoredomChecker />;
      case "settings":
        return <Settings />;
      default:
        return <Dashboard onNavigate={navigate} />;
    }
  };

  // Desktop-first shell: the sidebar is the primary navigation at
  // >=1024px and the bottom nav is the same destinations in the mobile
  // view below that width. Both are rendered; CSS shows exactly one.
  return (
    <div className="app-shell">
      <DesktopNav current={page} onNavigate={navigate} />
      <ToastContainer />
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {/* Dashboard renders its own visible h1; other pages get this one (inside the main landmark). */}
        {page !== "dashboard" && <h1 className="sr-only">Camellia</h1>}
        <div className="app-main-inner">
          <Suspense
            fallback={
              <div role="status" style={{ padding: "20px 16px", color: "var(--text-tertiary)", fontSize: "13px" }}>
                Loading page...
              </div>
            }
          >
            {renderPage()}
          </Suspense>
        </div>
      </main>
      <MobileNav current={page} onNavigate={navigate} />
      {disclaimerAck === false && (
        <MedicalDisclaimer onAcknowledge={handleAcknowledgeDisclaimer} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AccessibilityProvider>
        <AppContent />
      </AccessibilityProvider>
    </ThemeProvider>
  );
}
