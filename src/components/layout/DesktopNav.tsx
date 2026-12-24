/**
 * Desktop sidebar navigation (design system spec 8.3).
 *
 * Shown at >=1024px alongside the wider content area. The active item uses
 * a 4px left border in the brand pink; this is the single documented
 * exception to the "no half-borders" rule, and items reserve that 4px in
 * their padding so labels do not shift when the active state changes.
 * Below 1024px this sidebar is hidden and MobileNav is shown instead.
 */
import type { Page } from "../../App";
import { Icon } from "../common/Icon";
import { ALL_NAV_ITEMS, SIDEBAR_SECTIONS } from "./navItems";

interface DesktopNavProps {
  current: Page;
  onNavigate: (page: Page) => void;
}

export function DesktopNav({ current, onNavigate }: DesktopNavProps) {
  return (
    <nav className="app-sidebar" aria-label="Primary">
      <div className="app-sidebar-title">Camellia</div>
      {SIDEBAR_SECTIONS.map((section) => (
        <div key={section}>
          <div className="app-sidebar-section">{section}</div>
          {ALL_NAV_ITEMS.filter((item) => item.section === section).map(
            (item) => (
              <button
                key={item.id}
                type="button"
                className={
                  current === item.id
                    ? "app-sidebar-item active"
                    : "app-sidebar-item"
                }
                aria-current={current === item.id ? "page" : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <Icon name={item.icon} size={22} />
                <span>{item.label}</span>
              </button>
            ),
          )}
        </div>
      ))}
    </nav>
  );
}
