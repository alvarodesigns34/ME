import { ProjectsSection } from "./ProjectsSection";
import { TasksSection } from "./TasksSection";
import { GoalsSection } from "./GoalsSection";

export type ProjectsSubTab = "proyectos" | "tareas" | "objetivos";

interface ProjectsHubViewProps {
  activeSubTab: ProjectsSubTab;
  onChangeSubTab: (tab: ProjectsSubTab) => void;
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
}

export function ProjectsHubView({
  activeSubTab,
  onChangeSubTab,
  selectedProjectId,
  onSelectProject,
}: ProjectsHubViewProps) {
  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div className="glass-segmented" role="tablist" aria-label="Secciones de ejecución">
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "proyectos"}
            className="glass-segmented-btn"
            data-active={activeSubTab === "proyectos"}
            onClick={() => onChangeSubTab("proyectos")}
          >
            Proyectos
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "tareas"}
            className="glass-segmented-btn"
            data-active={activeSubTab === "tareas"}
            onClick={() => {
              onSelectProject(null);
              onChangeSubTab("tareas");
            }}
          >
            Tareas · Hoy
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "objetivos"}
            className="glass-segmented-btn"
            data-active={activeSubTab === "objetivos"}
            onClick={() => {
              onSelectProject(null);
              onChangeSubTab("objetivos");
            }}
          >
            Objetivos
          </button>
        </div>
      </div>

      {activeSubTab === "proyectos" && (
        <ProjectsSection
          selectedProjectId={selectedProjectId}
          onSelectProject={onSelectProject}
        />
      )}
      {activeSubTab === "tareas" && <TasksSection />}
      {activeSubTab === "objetivos" && (
        <GoalsSection
          onOpenProject={(pid) => {
            onChangeSubTab("proyectos");
            onSelectProject(pid);
          }}
        />
      )}
    </div>
  );
}
