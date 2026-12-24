import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import type { AccessibilitySettings } from "../../db/models";
import {
  SETTING_KEYS,
  loadSettingFromDatabase,
  persistSetting,
} from "../../services/appSettings";

const STORAGE_KEY = "camellia-accessibility-settings";

const DEFAULTS: AccessibilitySettings = {
  fontSize: "medium",
  highContrast: false,
  reducedMotion: false,
};

interface AccessibilityContextValue {
  settings: AccessibilitySettings;
  updateSettings: (partial: Partial<AccessibilitySettings>) => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue>({
  settings: DEFAULTS,
  updateSettings: () => {},
});

export function useAccessibility(): AccessibilityContextValue {
  return useContext(AccessibilityContext);
}

function loadSettings(): AccessibilitySettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const loaded = { ...DEFAULTS, ...JSON.parse(stored) };
      // Only apply OS preference if user hasn't explicitly set reducedMotion
      if (loaded.reducedMotion === DEFAULTS.reducedMotion) {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        if (mq.matches) {
          loaded.reducedMotion = true;
        }
      }
      return loaded;
    }
  } catch {
    // Fall through
  }
  return { ...DEFAULTS };
}

function saveSettings(settings: AccessibilitySettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

const FONT_SIZE_MAP: Record<AccessibilitySettings["fontSize"], string> = {
  small: "14px",
  medium: "16px",
  large: "18px",
  "extra-large": "20px",
};

/**
 * Zoom factors paired with the root font-size map. Nearly all component
 * text is sized in px, so root font-size alone changed nothing visible;
 * `zoom` scales the whole UI (Chromium/WebView2 support it) so the
 * setting actually reaches 150% at extra-large.
 */
export const FONT_ZOOM_MAP: Record<AccessibilitySettings["fontSize"], number> = {
  small: 0.9,
  medium: 1,
  large: 1.25,
  "extra-large": 1.5,
};

function applySettings(settings: AccessibilitySettings): void {
  const root = document.documentElement;
  root.style.fontSize = FONT_SIZE_MAP[settings.fontSize];
  root.style.zoom = String(FONT_ZOOM_MAP[settings.fontSize]);

  if (settings.highContrast) {
    root.classList.add("high-contrast");
  } else {
    root.classList.remove("high-contrast");
  }

  if (settings.reducedMotion) {
    root.classList.add("reduced-motion");
  } else {
    root.classList.remove("reduced-motion");
  }
}

interface AccessibilityProviderProps {
  children: ReactNode;
}

export function AccessibilityProvider({ children }: AccessibilityProviderProps) {
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSettings);

  useEffect(() => {
    applySettings(settings);
    saveSettings(settings);
    persistSetting(SETTING_KEYS.accessibility, JSON.stringify(settings));
  }, [settings]);

  // Reconcile with the database value on mount (durable source of truth).
  useEffect(() => {
    let cancelled = false;
    void loadSettingFromDatabase(SETTING_KEYS.accessibility).then((dbValue) => {
      if (cancelled || !dbValue) return;
      try {
        const parsed = JSON.parse(dbValue) as Partial<AccessibilitySettings>;
        setSettings((prev) => ({ ...prev, ...parsed }));
      } catch {
        // Corrupt DB value: keep localStorage-derived settings.
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for OS-level prefers-reduced-motion changes, but only apply
  // if the user hasn't explicitly set reducedMotion (still at default).
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const handleChange = (e: MediaQueryListEvent) => {
      setSettings((prev) => {
        // Only override if user hasn't explicitly set this preference
        if (prev.reducedMotion === DEFAULTS.reducedMotion) {
          return { ...prev, reducedMotion: e.matches };
        }
        return prev;
      });
    };

    mq.addEventListener("change", handleChange);
    return () => {
      mq.removeEventListener("change", handleChange);
    };
  }, []);

  const updateSettings = useCallback((partial: Partial<AccessibilitySettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <AccessibilityContext.Provider value={{ settings, updateSettings }}>
      {children}
    </AccessibilityContext.Provider>
  );
}
