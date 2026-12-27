import { useCallback, useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { MeDataProvider, useMeData } from "./context/MeDataContext";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { SpotlightSearch } from "./components/ui/SpotlightSearch";
import { AuthScreen } from "./components/auth/AuthScreen";
import { AppShell } from "./components/layout/AppShell";
import { SettingsModal } from "./components/layout/SettingsModal";
import { HomeView } from "./features/home/HomeView";
import { IdeasView } from "./features/ideas/IdeasView";
import {
  ProjectsHubView,
  type ProjectsSubTab,
} from "./features/projects/ProjectsHubView";
import {
  FinanceView,
  type FinanceSubTab,
} from "./features/finance/FinanceView";
import { ActivityView } from "./features/activity/ActivityView";
import { AssistantSheet } from "./features/assistant/AssistantSheet";
import type { NavSection } from "./types/domain";

const VALID_SECTIONS: NavSection[] = [
  "inicio",
  "ideas",
  "proyectos",
  "finanzas",
  "actividad",
];

function parseHashRoute(): { section: NavSection; projectId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [seg1, seg2] = raw.split("/");
  if (VALID_SECTIONS.includes(seg1 as NavSection)) {
    return {
      section: seg1 as NavSection,
      projectId: seg1 === "proyectos" && seg2 ? seg2 : null,
    };
  }
  return { section: "inicio", projectId: null };
}

function MeAppInner() {
  const {
    authLoading,
    dataLoading,
    user,
    isAuthorized,
    authGateStatus,
    isLocalPreview,
    refreshAll,
    signOut,
  } = useMeData();

  const initialRoute = parseHashRoute();
  const [section, setSection] = useState<NavSection>(initialRoute.section);
  const [projectsSubTab, setProjectsSubTab] = useState<ProjectsSubTab>("proyectos");
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>("resumen");
  const [financeMonthOverride, setFinanceMonthOverride] = useState<string | undefined>(
    undefined,
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    initialRoute.projectId,
  );
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const canUseApp = Boolean((user && isAuthorized) || isLocalPreview);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // Global Cmd+K / Ctrl+K Spotlight Search shortcut (only when authenticated & authorized)
  useEffect(() => {
    if (!canUseApp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canUseApp]);

  const syncHash = useCallback((nextSection: NavSection, projectId: string | null = null) => {
    const nextHash =
      nextSection === "proyectos" && projectId
        ? `#/proyectos/${projectId}`
        : `#/${nextSection}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, "", nextHash);
    }
  }, []);

  useEffect(() => {
    const onRouteChange = () => {
      const parsed = parseHashRoute();
      setSection(parsed.section);
      setSelectedProjectId(parsed.projectId);
    };
    window.addEventListener("hashchange", onRouteChange);
    window.addEventListener("popstate", onRouteChange);
    return () => {
      window.removeEventListener("hashchange", onRouteChange);
      window.removeEventListener("popstate", onRouteChange);
    };
  }, []);

  const handleNavigate = useCallback(
    (
      nextSection: NavSection,
      subTab?: string,
      projectId?: string,
      monthKey?: string,
    ) => {
      setSection(nextSection);
      if (nextSection === "proyectos") {
        if (subTab === "tareas" || subTab === "objetivos" || subTab === "proyectos") {
          setProjectsSubTab(subTab);
        }
        setSelectedProjectId(projectId ?? null);
        syncHash(nextSection, projectId ?? null);
      } else if (nextSection === "finanzas") {
        if (
          subTab === "resumen" ||
          subTab === "movimientos" ||
          subTab === "suscripciones" ||
          subTab === "calendario"
        ) {
          setFinanceSubTab(subTab);
        }
        if (monthKey) {
          setFinanceMonthOverride(monthKey);
        }
        setSelectedProjectId(null);
        syncHash(nextSection, null);
      } else {
        setSelectedProjectId(null);
        syncHash(nextSection, null);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [syncHash],
  );

  if (
    authLoading ||
    (user && !isLocalPreview && authGateStatus === "checking")
  ) {
    return (
      <div
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 20,
        }}
      >
        <div
          className="glass-surface"
          style={{ padding: "24px 32px", display: "flex", alignItems: "center", gap: 14 }}
        >
          <div className="me-brand-mark">ME</div>
          <span style={{ color: "var(--ink-secondary)", fontSize: "var(--text-sm)" }}>
            Verificando tu espacio privado…
          </span>
        </div>
      </div>
    );
  }

  if (user && !isLocalPreview && authGateStatus === "error") {
    return (
      <div
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 20,
        }}
      >
        <div
          className="glass-elevated"
          style={{
            padding: 28,
            maxWidth: 380,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 14,
            textAlign: "center",
          }}
        >
          <div className="me-brand-mark" style={{ margin: "0 auto" }}>ME</div>
          <h2 className="me-title" style={{ fontSize: "1.2rem" }}>
            Sin conexión con Supabase
          </h2>
          <p className="me-subtitle" style={{ fontSize: "var(--text-sm)" }}>
            No se pudo verificar tu perfil en este momento. Comprueba tu conexión e inténtalo de nuevo.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 4 }}>
            <button
              type="button"
              className="me-btn me-btn-primary"
              onClick={() => refreshAll()}
            >
              Reintentar
            </button>
            <button
              type="button"
              className="me-btn me-btn-glass"
              onClick={() => signOut()}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user && !isLocalPreview) {
    return <AuthScreen />;
  }

  if (user && authGateStatus === "unauthorized" && !isLocalPreview) {
    return <AuthScreen requireAccountAuthorization />;
  }

  return (
    <>
      <AppShell
        activeSection={section}
        onSelectSection={(next) => handleNavigate(next)}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        updateAvailable={needRefresh}
        onApplyUpdate={() => updateServiceWorker(true)}
      >
        {dataLoading ? (
          <div className="me-grid-2" aria-label="Cargando datos">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="glass-surface me-card"
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                <div className="me-skeleton" style={{ height: 18, width: "45%" }} />
                <div className="me-skeleton" style={{ height: 48, width: "100%" }} />
                <div className="me-skeleton" style={{ height: 48, width: "100%" }} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {section === "inicio" && <HomeView onNavigate={handleNavigate} />}
            {section === "ideas" && (
              <IdeasView
                onOpenProject={(pid) => handleNavigate("proyectos", "proyectos", pid)}
              />
            )}
            {section === "proyectos" && (
              <ProjectsHubView
                activeSubTab={projectsSubTab}
                onChangeSubTab={setProjectsSubTab}
                selectedProjectId={selectedProjectId}
                onSelectProject={(pid) => {
                  setSelectedProjectId(pid);
                  syncHash("proyectos", pid);
                }}
              />
            )}
            {section === "finanzas" && (
              <FinanceView
                activeSubTab={financeSubTab}
                onChangeSubTab={setFinanceSubTab}
                externalMonthKey={financeMonthOverride}
              />
            )}
            {section === "actividad" && <ActivityView />}
          </>
        )}
      </AppShell>

      <SpotlightSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigate}
      />
      <AssistantSheet open={assistantOpen} onClose={() => setAssistantOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <MeDataProvider>
            <div className="me-ambient-bg" aria-hidden="true" />
            <MeAppInner />
          </MeDataProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
