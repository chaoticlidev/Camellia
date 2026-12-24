/**
 * Mobile bottom navigation (design system spec 6.6).
 *
 * Shown below 1024px. At desktop widths the sidebar (DesktopNav) replaces
 * it; both views render the same destinations from navItems.ts. Icons are
 * Lucide SVG line icons only -- no unicode circles, no emojis.
 */
import type { Page } from "../../App";
import { Icon } from "../common/Icon";
import { PRIMARY_NAV_ITEMS } from "./navItems";

interface MobileNavProps {
  current: Page;
  onNavigate: (page: Page) => void;
}

export function MobileNav({ current, onNavigate }: MobileNavProps) {
  return (
    <nav className="app-nav-bottom" aria-label="Primary">
      {PRIMARY_NAV_ITEMS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={
            current === tab.id ? "app-nav-item active" : "app-nav-item"
          }
          aria-current={current === tab.id ? "page" : undefined}
          onClick={() => onNavigate(tab.id)}
        >
          <Icon name={tab.icon} size={22} />
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
