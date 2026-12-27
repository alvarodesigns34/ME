import { useCallback, useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { MeDataProvider, useMeData } from "./context/MeDataContext";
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
  const { authLoading, dataLoading, user, isLocalPreview } = useMeData();

  const initialRoute = parseHashRoute();
  const [section, setSection] = useState<NavSection>(initialRoute.section);
  const [projectsSubTab, setProjectsSubTab] = useState<ProjectsSubTab>("proyectos");
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>("resumen");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    initialRoute.projectId,
  );
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  // Sync URL hash for seamless GitHub Pages & iOS PWA reloads
  const syncHash = useCallback((nextSection: NavSection, projectId: string | null = null) => {
    const nextHash =
      nextSection === "proyectos" && projectId
        ? `#/proyectos/${projectId}`
        : `#/${nextSection}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setSection(parsed.section);
      setSelectedProjectId(parsed.projectId);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const handleNavigate = useCallback(
    (nextSection: NavSection, subTab?: string, projectId?: string) => {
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

  if (authLoading) {
    return (
      <div
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
        }}
      >
        <div
          className="glass-surface"
          style={{ padding: "24px 32px", display: "flex", alignItems: "center", gap: 14 }}
        >
          <div className="me-brand-mark">ME</div>
          <span style={{ color: "var(--ink-secondary)", fontSize: "var(--text-sm)" }}>
            Preparando tu espacio…
          </span>
        </div>
      </div>
    );
  }

  if (!user && !isLocalPreview) {
    return <AuthScreen />;
  }

  return (
    <>
      <AppShell
        activeSection={section}
        onSelectSection={(next) => handleNavigate(next)}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        updateAvailable={needRefresh}
        onApplyUpdate={() => updateServiceWorker(true)}
      >
        {dataLoading ? (
          <div className="me-grid-2" aria-label="Cargando datos">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="glass-surface me-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
              />
            )}
            {section === "actividad" && <ActivityView />}
          </>
        )}
      </AppShell>

      <AssistantSheet open={assistantOpen} onClose={() => setAssistantOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <MeDataProvider>
          <div className="me-ambient-bg" aria-hidden="true" />
          <MeAppInner />
        </MeDataProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
