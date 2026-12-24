/**
 * Color-mode provider for the Camellia Y2K design system.
 *
 * Dark mode is the root/default theme. Light and Dark Pink are opt-in.
 * Switching modes only toggles the `data-theme` attribute on <html>;
 * every component palette is driven by CSS custom properties in
 * `tokens.css`, so no component re-renders with different hex values.
 * The choice persists in localStorage.
 */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import {
  SETTING_KEYS,
  loadSettingFromDatabase,
  persistSetting,
} from "../services/appSettings";

export type CamelliaThemeName = "dark" | "light" | "dark-pink";

export const THEME_STORAGE_KEY = "camellia-theme";
export const DEFAULT_THEME: CamelliaThemeName = "dark";

const VALID_THEMES: readonly CamelliaThemeName[] = [
  "dark",
  "light",
  "dark-pink",
];

export function isCamelliaThemeName(value: unknown): value is CamelliaThemeName {
  return (
    typeof value === "string" &&
    (VALID_THEMES as readonly string[]).includes(value)
  );
}

function loadTheme(): CamelliaThemeName {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (isCamelliaThemeName(stored)) {
      return stored;
    }
  } catch {
    // Storage unavailable (private mode, Tauri webview restrictions); use default.
  }
  return DEFAULT_THEME;
}

interface ThemeContextValue {
  theme: CamelliaThemeName;
  setTheme: (theme: CamelliaThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  setTheme: () => {},
});

export function useCamelliaTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function applyTheme(theme: CamelliaThemeName): void {
  document.documentElement.dataset.theme = theme;
}

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<CamelliaThemeName>(loadTheme);

  useEffect(() => {
    applyTheme(theme);
    // DB-backed persistence (survives webview storage quirks) + mirror.
    persistSetting(SETTING_KEYS.theme, theme);
  }, [theme]);

  // Reconcile with the database value on mount: the DB is the durable
  // source of truth and may differ from this origin's localStorage.
  useEffect(() => {
    let cancelled = false;
    void loadSettingFromDatabase(SETTING_KEYS.theme).then((dbValue) => {
      if (!cancelled && isCamelliaThemeName(dbValue)) {
        setThemeState(dbValue);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setTheme = useCallback((next: CamelliaThemeName) => {
    setThemeState(next);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
