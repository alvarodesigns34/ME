import type { ReactNode } from "react";
import {
  Activity,
  FolderKanban,
  Home,
  Lightbulb,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Wallet,
  WifiOff,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useMeData } from "../../context/MeDataContext";
import { triggerHaptic } from "../../lib/haptics";
import type { NavSection } from "../../types/domain";

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenAssistant: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  updateAvailable: boolean;
  onApplyUpdate: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: "inicio", label: "Inicio", icon: Home },
  { id: "ideas", label: "Ideas", icon: Lightbulb },
  { id: "proyectos", label: "Proyectos", icon: FolderKanban },
  { id: "finanzas", label: "Finanzas", icon: Wallet },
  { id: "actividad", label: "Actividad", icon: Activity },
];

export function AppShell({
  activeSection,
  onSelectSection,
  onOpenAssistant,
  onOpenSettings,
  onOpenSearch,
  updateAvailable,
  onApplyUpdate,
  children,
}: AppShellProps) {
  const { resolvedTheme, setPreference } = useTheme();
  const { isOnline, isLocalPreview, updateProfile } = useMeData();

  const toggleQuickTheme = () => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setPreference(next);
    void updateProfile({ theme_preference: next }, { silent: true });
    triggerHaptic("light");
  };

  return (
    <div className="me-shell">
      {/* iPad Rail & Desktop Floating Liquid Glass Sidebar */}
      <aside className="me-sidebar glass-surface" aria-label="Navegación principal">
        <div className="me-sidebar-brand">
          <div className="me-brand-mark">ME</div>
          <div className="me-sidebar-brand-text">
            <strong style={{ fontSize: "var(--text-base)", letterSpacing: "-0.02em" }}>ME</strong>
            <span style={{ fontSize: 11, color: "var(--ink-tertiary)" }}>Sistema Personal</span>
          </div>
        </div>

        <nav className="me-sidebar-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className="me-sidebar-item"
              data-active={activeSection === id}
              aria-current={activeSection === id ? "page" : undefined}
              onClick={() => {
                triggerHaptic("light");
                onSelectSection(id);
              }}
            >
              <Icon size={20} strokeWidth={activeSection === id ? 2.1 : 1.65} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="me-sidebar-footer">
          <button
            type="button"
            className="me-sidebar-item"
            onClick={onOpenSearch}
          >
            <Search size={18} />
            <span>Buscar</span>
          </button>
          <button
            type="button"
            className="me-sidebar-item"
            onClick={onOpenAssistant}
          >
            <Sparkles size={19} style={{ color: "var(--accent)" }} />
            <span>Asistente</span>
          </button>
          <button
            type="button"
            className="me-sidebar-item"
            onClick={onOpenSettings}
          >
            <Settings size={19} />
            <span>Ajustes</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="me-content-col" style={{ flex: 1, minWidth: 0 }}>
        {/* Sticky Adaptive Top Bar */}
        <header className="me-topbar">
          <div className="me-topbar-brand">
            <div className="me-brand-mark">ME</div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
            {isLocalPreview && (
              <span className="me-badge me-badge-warning">Local</span>
            )}
            {!isOnline && (
              <span className="me-badge me-badge-danger">
                <WifiOff size={12} /> Offline
              </span>
            )}
            {updateAvailable && (
              <button
                type="button"
                className="me-btn me-btn-primary me-btn-sm"
                onClick={onApplyUpdate}
              >
                <RefreshCw size={13} /> Actualizar
              </button>
            )}
          </div>

          <div className="me-topbar-actions">
            <button
              type="button"
              className="me-icon-btn me-mobile-only-ctrl"
              onClick={onOpenSearch}
              aria-label="Buscar en ME"
              title="Buscar (⌘K)"
            >
              <Search size={16} />
            </button>
            <button
              type="button"
              className="me-ai-pill me-mobile-only-ctrl"
              onClick={() => {
                triggerHaptic("medium");
                onOpenAssistant();
              }}
              aria-label="Abrir Asistente ME con Mistral"
            >
              <Sparkles size={14} style={{ color: "var(--accent)" }} />
              <span>ME AI</span>
            </button>
            <button
              type="button"
              className="me-icon-btn"
              onClick={toggleQuickTheme}
              aria-label={
                resolvedTheme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
              }
            >
              {resolvedTheme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              className="me-icon-btn me-mobile-only-ctrl"
              onClick={onOpenSettings}
              aria-label="Abrir preferencias"
            >
              <Settings size={16} />
            </button>
          </div>
        </header>

        <main className="me-main">{children}</main>
      </div>

      {/* Floating iOS 26 Liquid Glass Bottom Dock (Mobile) */}
      <nav className="me-dock-wrap" aria-label="Navegación inferior">
        <div className="me-dock glass-dock">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                className="me-dock-item"
                data-active={active}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  triggerHaptic("light");
                  onSelectSection(id);
                }}
              >
                <Icon size={20} strokeWidth={active ? 2.15 : 1.65} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
