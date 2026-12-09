import { AccessibleModeToggle } from "./AccessibleModeToggle";
import { EngineBadge } from "./EngineBadge";
import { Logo } from "./Logo";

export function TopBar() {
  return (
    <header className="topbar">
      <a href="#/" className="topbar-brand" aria-label="DotScan">
        <Logo />
      </a>
      <div className="topbar-actions">
        <EngineBadge />
        <AccessibleModeToggle />
      </div>
    </header>
  );
}
