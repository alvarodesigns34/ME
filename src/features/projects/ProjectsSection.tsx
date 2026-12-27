import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Check,
  Edit3,
  Flag,
  FolderKanban,
  Lightbulb,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { useToast } from "../../context/ToastContext";
import { computeProjectProgress } from "../../lib/progress";
import { formatHumanDate, getTodayIso, isSafeHttpsUrl } from "../../lib/format";
import {
  ACTIVITY_TYPE_LABELS,
  COVER_STYLES,
  PROJECT_STATUS_LABELS,
} from "../../lib/labels";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import { ProgressRing } from "../../components/ui/Charts";
import type { CoverStyle, Project, ProjectStatus } from "../../types/domain";

interface ProjectsSectionProps {
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
}

const STATUSES: ProjectStatus[] = ["activo", "pausado", "completado", "archivado"];

export function ProjectsSection({
  selectedProjectId,
  onSelectProject,
}: ProjectsSectionProps) {
  const {
    projects,
    tasks,
    milestones,
    ideas,
    goals,
    goalProjects,
    activities,
    createProject,
    updateProject,
    deleteProject,
    createMilestone,
    toggleMilestone,
    deleteMilestone,
    createTask,
    toggleTaskComplete,
    deleteTask,
  } = useMeData();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "todos">("todos");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  // Project form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [coverStyle, setCoverStyle] = useState<CoverStyle>("ocean");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("activo");
  const [startDate, setStartDate] = useState(getTodayIso());
  const [targetDate, setTargetDate] = useState("");

  // Detail inline inputs
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [notesDraft, setNotesDraft] = useState("");

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  useEffect(() => {
    setNotesDraft(selectedProject?.notes ?? "");
  }, [selectedProject?.id, selectedProject?.notes]);

  const filteredProjects = useMemo(() => {
    if (statusFilter === "todos") return projects;
    return projects.filter((p) => p.status === statusFilter);
  }, [projects, statusFilter]);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setCoverStyle("ocean");
    setCoverImageUrl("");
    setStatus("activo");
    setStartDate(getTodayIso());
    setTargetDate("");
    setModalOpen(true);
  }

  function openEdit(project: Project) {
    setEditing(project);
    setName(project.name);
    setDescription(project.description);
    setCoverStyle(project.cover_style);
    setCoverImageUrl(project.cover_image_url ?? "");
    setStatus(project.status);
    setStartDate(project.start_date ?? "");
    setTargetDate(project.target_date ?? "");
    setModalOpen(true);
  }

  async function handleSaveProject(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;

    if (startDate && targetDate && targetDate < startDate) {
      showToast("La fecha objetivo no puede ser anterior a la fecha de inicio.", "error");
      return;
    }

    const trimmedUrl = coverImageUrl.trim();
    if (trimmedUrl && !isSafeHttpsUrl(trimmedUrl)) {
      showToast("La imagen de portada debe ser una URL HTTPS válida.", "error");
      return;
    }

    const payload = {
      name: name.trim(),
      description: description.trim(),
      cover_style: coverStyle,
      cover_image_url: trimmedUrl || null,
      status,
      start_date: startDate || null,
      target_date: targetDate || null,
    };

    if (editing) {
      const ok = await updateProject(editing.id, payload);
      if (ok) setModalOpen(false);
    } else {
      const created = await createProject(payload);
      if (created) {
        onSelectProject(created.id);
        setModalOpen(false);
      }
    }
  }

  // ---------------- PROJECT DETAIL VIEW ----------------
  if (selectedProject) {
    const progress = computeProjectProgress(selectedProject, tasks, milestones);
    const projectMilestones = milestones.filter((m) => m.project_id === selectedProject.id);
    const projectTasks = tasks.filter((t) => t.project_id === selectedProject.id);
    const relatedIdeas = ideas.filter(
      (i) => i.id === selectedProject.source_idea_id || i.converted_project_id === selectedProject.id,
    );
    const linkedGoalIds = new Set(
      goalProjects
        .filter((gp) => gp.project_id === selectedProject.id)
        .map((gp) => gp.goal_id),
    );
    const linkedGoals = goals.filter((g) => linkedGoalIds.has(g.id));
    const projectActivity = activities
      .filter((a) => a.project_id === selectedProject.id)
      .slice(0, 10);
    const notesDirty = notesDraft !== (selectedProject.notes ?? "");
    const safeCoverUrl =
      selectedProject.cover_image_url && isSafeHttpsUrl(selectedProject.cover_image_url)
        ? selectedProject.cover_image_url
        : null;

    return (
      <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="me-btn me-btn-glass me-btn-sm"
            onClick={() => onSelectProject(null)}
          >
            <ArrowLeft size={15} /> Volver a proyectos
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="me-btn me-btn-glass me-btn-sm"
              onClick={() => openEdit(selectedProject)}
            >
              <Edit3 size={14} /> Editar
            </button>
            <button
              type="button"
              className="me-btn me-btn-danger me-btn-sm"
              onClick={() => setDeleteTarget(selectedProject)}
              aria-label="Eliminar proyecto"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        {/* Visual Cover Hero */}
        <section
          className={`glass-surface me-cover-${selectedProject.cover_style}`}
          style={{
            position: "relative",
            overflow: "hidden",
            padding: 22,
            color: "#F8FAFC",
          }}
        >
          {safeCoverUrl && (
            <>
              <img
                src={safeCoverUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  pointerEvents: "none",
                }}
              />
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "linear-gradient(180deg, rgba(8,10,15,0.38), rgba(8,10,15,0.82))",
                  pointerEvents: "none",
                }}
              />
            </>
          )}
          <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => updateProject(selectedProject.id, { status: st })}
                  className="me-badge"
                  style={{
                    background:
                      selectedProject.status === st
                        ? "rgba(255,255,255,0.28)"
                        : "rgba(255,255,255,0.1)",
                    color: "#FFFFFF",
                    border:
                      selectedProject.status === st
                        ? "1px solid rgba(255,255,255,0.55)"
                        : "1px solid transparent",
                    backdropFilter: "blur(12px)",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {PROJECT_STATUS_LABELS[st]}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h1 style={{ margin: "0 0 6px", fontSize: "clamp(1.35rem, 3.5vw, 1.75rem)", letterSpacing: "-0.03em" }}>
                  {selectedProject.name}
                </h1>
                {selectedProject.description && (
                  <p style={{ margin: "0 0 10px", opacity: 0.88, maxWidth: 640, lineHeight: 1.5, fontSize: "var(--text-sm)" }}>
                    {selectedProject.description}
                  </p>
                )}
                <div style={{ fontSize: "var(--text-xs)", opacity: 0.84 }} className="tabular">
                  Inicio: {formatHumanDate(selectedProject.start_date)}
                  {selectedProject.target_date ? ` · Objetivo: ${formatHumanDate(selectedProject.target_date)}` : ""}
                  {" · "}
                  {progress.completedUnits}/{progress.totalUnits} completados
                </div>
              </div>
              <div style={{ flexShrink: 0 }}>
                <ProgressRing
                  percent={progress.percent}
                  size={64}
                  strokeWidth={5.5}
                  tone="light"
                  label={`Progreso del proyecto: ${progress.percent}%`}
                />
              </div>
            </div>
          </div>
        </section>

        <div className="me-grid-2">
          {/* Milestones */}
          <section className="glass-surface me-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="me-card-header" style={{ marginBottom: 0 }}>
              <h2 className="me-card-title">
                <Flag size={17} style={{ color: "var(--accent)" }} />
                Hitos ({progress.milestonesDone}/{progress.milestonesTotal})
              </h2>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newMilestoneTitle.trim()) return;
                await createMilestone({
                  title: newMilestoneTitle.trim(),
                  project_id: selectedProject.id,
                });
                setNewMilestoneTitle("");
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input
                className="me-input"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                placeholder="Añadir hito clave…"
              />
              <button type="submit" className="me-btn me-btn-primary" aria-label="Añadir hito">
                <Plus size={15} />
              </button>
            </form>

            {projectMilestones.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-tertiary)" }}>
                Define hitos para medir el avance real de este proyecto.
              </p>
            ) : (
              <div className="me-list">
                {projectMilestones.map((m) => (
                  <div key={m.id} className="me-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <button
                        type="button"
                        className="me-check"
                        data-checked={m.is_completed}
                        onClick={() => toggleMilestone(m)}
                        aria-label={`Alternar hito ${m.title}`}
                      >
                        {m.is_completed && <Check size={13} />}
                      </button>
                      <span
                        style={{
                          fontSize: "var(--text-sm)",
                          textDecoration: m.is_completed ? "line-through" : "none",
                          opacity: m.is_completed ? 0.55 : 1,
                        }}
                      >
                        {m.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => deleteMilestone(m.id)}
                      aria-label="Eliminar hito"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Linked Tasks */}
          <section className="glass-surface me-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="me-card-header" style={{ marginBottom: 0 }}>
              <h2 className="me-card-title">
                <Check size={17} style={{ color: "var(--positive)" }} />
                Tareas ({progress.tasksDone}/{progress.tasksTotal})
              </h2>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTaskTitle.trim()) return;
                await createTask({
                  title: newTaskTitle.trim(),
                  project_id: selectedProject.id,
                  category: "Proyecto",
                });
                setNewTaskTitle("");
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input
                className="me-input"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Añadir tarea al proyecto…"
              />
              <button type="submit" className="me-btn me-btn-primary" aria-label="Añadir tarea">
                <Plus size={15} />
              </button>
            </form>

            {projectTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-tertiary)" }}>
                Las tareas asociadas aquí actualizan automáticamente el progreso del proyecto.
              </p>
            ) : (
              <div className="me-list">
                {projectTasks.map((t) => (
                  <div key={t.id} className="me-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <button
                        type="button"
                        className="me-check"
                        data-checked={t.is_completed}
                        onClick={() => toggleTaskComplete(t)}
                        aria-label={`Alternar tarea ${t.title}`}
                      >
                        {t.is_completed && <Check size={13} />}
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "var(--text-sm)",
                            textDecoration: t.is_completed ? "line-through" : "none",
                            opacity: t.is_completed ? 0.55 : 1,
                          }}
                        >
                          {t.title}
                        </div>
                        {t.due_date && (
                          <div style={{ fontSize: 11, color: "var(--ink-tertiary)" }}>
                            {formatHumanDate(t.due_date)}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => deleteTask(t.id)}
                      aria-label="Eliminar tarea"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Project Notes */}
          <section className="glass-surface me-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="me-card-header" style={{ marginBottom: 0 }}>
              <h2 className="me-card-title">Notas del proyecto</h2>
              <button
                type="button"
                className={`me-btn me-btn-sm ${notesDirty ? "me-btn-primary" : "me-btn-glass"}`}
                disabled={!notesDirty}
                onClick={() => updateProject(selectedProject.id, { notes: notesDraft })}
              >
                <Check size={13} /> {notesDirty ? "Guardar notas" : "Guardado"}
              </button>
            </div>
            <textarea
              className="me-textarea"
              style={{ minHeight: 160, flex: 1 }}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Decisiones, arquitectura, referencias, próximos pasos…"
            />
          </section>

          {/* Linked Ideas, Goals & Activity */}
          <section className="glass-surface me-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <h2 className="me-card-title" style={{ marginBottom: 8 }}>
                <Lightbulb size={16} style={{ color: "var(--warning)" }} />
                Ideas y objetivos vinculados
              </h2>
              {relatedIdeas.length === 0 && linkedGoals.length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-tertiary)" }}>
                  Sin ideas ni objetivos vinculados todavía.
                </p>
              ) : (
                <div className="me-list">
                  {relatedIdeas.map((idea) => (
                    <div key={idea.id} className="me-row">
                      <span style={{ fontSize: "var(--text-sm)" }}>Idea: {idea.title}</span>
                      <span className="me-badge">{idea.category}</span>
                    </div>
                  ))}
                  {linkedGoals.map((goal) => (
                    <div key={goal.id} className="me-row">
                      <span style={{ fontSize: "var(--text-sm)", display: "flex", alignItems: "center", gap: 6 }}>
                        <Target size={14} style={{ color: "var(--positive)" }} />
                        {goal.title}
                      </span>
                      <span className="me-badge me-badge-positive">{goal.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="me-card-title" style={{ marginBottom: 8 }}>
                <Activity size={16} style={{ color: "var(--accent)" }} />
                Historial de actividad
              </h2>
              {projectActivity.length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-tertiary)" }}>
                  Completar tareas o hitos registrará aquí la evolución del proyecto.
                </p>
              ) : (
                <div className="me-list">
                  {projectActivity.map((act) => (
                    <div key={act.id} className="me-row">
                      <div>
                        <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>{act.title}</div>
                        <div style={{ fontSize: 11, color: "var(--ink-tertiary)" }}>
                          {ACTIVITY_TYPE_LABELS[act.entry_type]} · {formatHumanDate(act.entry_date)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Modals reused below */}
        <GlassModal
          open={modalOpen}
          title={editing ? "Editar proyecto" : "Nuevo proyecto"}
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button type="button" className="me-btn me-btn-glass" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button type="submit" form="project-form" className="me-btn me-btn-primary">
                Guardar
              </button>
            </>
          }
        >
          <ProjectFormFields
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            coverStyle={coverStyle}
            setCoverStyle={setCoverStyle}
            coverImageUrl={coverImageUrl}
            setCoverImageUrl={setCoverImageUrl}
            status={status}
            setStatus={setStatus}
            startDate={startDate}
            setStartDate={setStartDate}
            targetDate={targetDate}
            setTargetDate={setTargetDate}
            onSubmit={handleSaveProject}
          />
        </GlassModal>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Eliminar proyecto"
          description={`¿Eliminar "${deleteTarget?.name ?? ""}" y sus hitos asociados?`}
          confirmLabel="Eliminar"
          danger
          onConfirm={async () => {
            if (deleteTarget) {
              await deleteProject(deleteTarget.id);
              onSelectProject(null);
            }
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    );
  }

  // ---------------- PROJECTS OVERVIEW GRID ----------------
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <div>
          <p className="me-eyebrow">Construcción personal</p>
          <h1 className="me-title">Proyectos</h1>
        </div>
        <button type="button" className="me-btn me-btn-primary me-btn-sm" onClick={openCreate}>
          <Plus size={15} /> Nuevo proyecto
        </button>
      </header>

      <div className="me-chips">
        <button
          type="button"
          className="me-chip"
          data-active={statusFilter === "todos"}
          onClick={() => setStatusFilter("todos")}
        >
          Todos ({projects.length})
        </button>
        {STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            className="me-chip"
            data-active={statusFilter === st}
            onClick={() => setStatusFilter(st)}
          >
            {PROJECT_STATUS_LABELS[st]} ({projects.filter((p) => p.status === st).length})
          </button>
        ))}
      </div>

      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban size={22} />}
          title="Sin proyectos en esta vista"
          description="Crea un proyecto personal o convierte cualquiera de tus ideas en un proyecto con hitos y tareas."
          action={
            <button type="button" className="me-btn me-btn-primary" onClick={openCreate}>
              <Plus size={15} /> Crear proyecto
            </button>
          }
        />
      ) : (
        <div className="me-grid-3">
          {filteredProjects.map((project) => {
            const progress = computeProjectProgress(project, tasks, milestones);
            const cardCoverUrl =
              project.cover_image_url && isSafeHttpsUrl(project.cover_image_url)
                ? project.cover_image_url
                : null;
            return (
              <article
                key={project.id}
                className="glass-surface glass-surface-interactive"
                style={{ overflow: "hidden", display: "flex", flexDirection: "column", cursor: "pointer" }}
                onClick={() => onSelectProject(project.id)}
              >
                <div
                  className={`me-cover-${project.cover_style}`}
                  style={{
                    position: "relative",
                    height: 96,
                    padding: 16,
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    color: "#F8FAFC",
                    overflow: "hidden",
                  }}
                >
                  {cardCoverUrl && (
                    <>
                      <img
                        src={cardCoverUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        style={{
                          position: "absolute",
                          inset: 0,
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          pointerEvents: "none",
                        }}
                      />
                      <div
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "linear-gradient(180deg, rgba(8,10,15,0.22), rgba(8,10,15,0.68))",
                          pointerEvents: "none",
                        }}
                      />
                    </>
                  )}
                  <span
                    className="me-badge"
                    style={{ position: "relative", zIndex: 1, background: "rgba(255,255,255,0.18)", color: "#FFF" }}
                  >
                    {PROJECT_STATUS_LABELS[project.status]}
                  </span>
                  <span
                    className="me-badge tabular"
                    style={{ position: "relative", zIndex: 1, background: "rgba(0,0,0,0.3)", color: "#FFF" }}
                  >
                    {progress.hasTrackedWork ? `${progress.percent}%` : "Nuevo"}
                  </span>
                </div>

                <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
                  <div>
                    <h3 style={{ margin: "0 0 6px", fontSize: "var(--text-md)", letterSpacing: "-0.015em" }}>
                      {project.name}
                    </h3>
                    {project.description && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: "var(--text-sm)",
                          color: "var(--ink-secondary)",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {project.description}
                      </p>
                    )}
                  </div>

                  <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                    <div className="me-progress-track">
                      <div
                        className="me-progress-fill"
                        data-tone={progress.percent === 100 ? "positive" : undefined}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "var(--text-xs)",
                        color: "var(--ink-tertiary)",
                      }}
                    >
                      <span className="tabular">
                        {progress.tasksDone}/{progress.tasksTotal} tareas · {progress.milestonesDone}/{progress.milestonesTotal} hitos
                      </span>
                      {project.target_date && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <Calendar size={11} /> {formatHumanDate(project.target_date)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editing ? "Editar proyecto" : "Nuevo proyecto"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="project-form" className="me-btn me-btn-primary">
              {editing ? "Guardar cambios" : "Crear proyecto"}
            </button>
          </>
        }
      >
        <ProjectFormFields
          name={name}
          setName={setName}
          description={description}
          setDescription={setDescription}
          coverStyle={coverStyle}
          setCoverStyle={setCoverStyle}
          coverImageUrl={coverImageUrl}
          setCoverImageUrl={setCoverImageUrl}
          status={status}
          setStatus={setStatus}
          startDate={startDate}
          setStartDate={setStartDate}
          targetDate={targetDate}
          setTargetDate={setTargetDate}
          onSubmit={handleSaveProject}
        />
      </GlassModal>
    </div>
  );
}

interface ProjectFormFieldsProps {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  coverStyle: CoverStyle;
  setCoverStyle: (v: CoverStyle) => void;
  coverImageUrl: string;
  setCoverImageUrl: (v: string) => void;
  status: ProjectStatus;
  setStatus: (v: ProjectStatus) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  targetDate: string;
  setTargetDate: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
}

function ProjectFormFields({
  name,
  setName,
  description,
  setDescription,
  coverStyle,
  setCoverStyle,
  coverImageUrl,
  setCoverImageUrl,
  status,
  setStatus,
  startDate,
  setStartDate,
  targetDate,
  setTargetDate,
  onSubmit,
}: ProjectFormFieldsProps) {
  return (
    <form id="project-form" onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <label className="me-field">
        <span className="me-label">Nombre del proyecto</span>
        <input
          className="me-input"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Rediseño del estudio personal"
        />
      </label>

      <label className="me-field">
        <span className="me-label">Descripción</span>
        <textarea
          className="me-textarea"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Objetivo, alcance y resultado esperado…"
        />
      </label>

      <div className="me-form-row me-form-row-2">
        <label className="me-field">
          <span className="me-label">Estado</span>
          <select
            className="me-select"
            value={status}
            onChange={(e) => setStatus(e.target.value as ProjectStatus)}
          >
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {PROJECT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </label>

        <label className="me-field">
          <span className="me-label">Identidad visual</span>
          <select
            className="me-select"
            value={coverStyle}
            onChange={(e) => setCoverStyle(e.target.value as CoverStyle)}
          >
            {COVER_STYLES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="me-form-row me-form-row-2">
        <label className="me-field">
          <span className="me-label">Fecha de inicio</span>
          <input
            type="date"
            className="me-input"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>

        <label className="me-field">
          <span className="me-label">Fecha objetivo</span>
          <input
            type="date"
            className="me-input"
            min={startDate || undefined}
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </label>
      </div>

      <label className="me-field">
        <span className="me-label">URL de imagen de portada HTTPS (opcional)</span>
        <input
          type="url"
          className="me-input"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          placeholder="https://…"
        />
      </label>
    </form>
  );
}
