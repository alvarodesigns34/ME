import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  Award,
  Calendar,
  Check,
  Edit3,
  FolderKanban,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { computeGoalProgress } from "../../lib/progress";
import { formatHumanDate } from "../../lib/format";
import { GOAL_STATUS_LABELS } from "../../lib/labels";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import type { Goal, GoalStatus } from "../../types/domain";

interface GoalsSectionProps {
  onOpenProject: (projectId: string) => void;
}

export function GoalsSection({ onOpenProject }: GoalsSectionProps) {
  const {
    goals,
    milestones,
    tasks,
    projects,
    goalProjects,
    createGoal,
    updateGoal,
    deleteGoal,
    createMilestone,
    toggleMilestone,
    deleteMilestone,
    toggleGoalProjectLink,
  } = useMeData();

  const [viewMode, setViewMode] = useState<"activos" | "historico">("activos");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  // Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Personal");
  const [targetDate, setTargetDate] = useState("");
  const [status, setStatus] = useState<GoalStatus>("activo");

  const filteredGoals = useMemo(() => {
    if (viewMode === "activos") {
      return goals.filter((g) => g.status === "activo" || g.status === "pausado");
    }
    return goals.filter((g) => g.status === "completado" || g.status === "archivado");
  }, [goals, viewMode]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setCategory("Personal");
    setTargetDate("");
    setStatus("activo");
    setModalOpen(true);
  }

  function openEdit(goal: Goal) {
    setEditing(goal);
    setTitle(goal.title);
    setDescription(goal.description);
    setCategory(goal.category);
    setTargetDate(goal.target_date ?? "");
    setStatus(goal.status);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      category: category.trim() || "Personal",
      target_date: targetDate || null,
      status,
    };
    const ok = editing
      ? await updateGoal(editing.id, payload)
      : Boolean(await createGoal(payload));
    if (ok) setModalOpen(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <div>
          <p className="me-eyebrow">Horizonte a medio y largo plazo</p>
          <h1 className="me-title">Objetivos</h1>
        </div>
        <button type="button" className="me-btn me-btn-primary me-btn-sm" onClick={openCreate}>
          <Plus size={15} /> Nuevo objetivo
        </button>
      </header>

      <div className="me-chips">
        <button
          type="button"
          className="me-chip"
          data-active={viewMode === "activos"}
          onClick={() => setViewMode("activos")}
        >
          En curso ({goals.filter((g) => g.status === "activo" || g.status === "pausado").length})
        </button>
        <button
          type="button"
          className="me-chip"
          data-active={viewMode === "historico"}
          onClick={() => setViewMode("historico")}
        >
          Histórico y completados (
          {goals.filter((g) => g.status === "completado" || g.status === "archivado").length})
        </button>
      </div>

      {filteredGoals.length === 0 ? (
        <EmptyState
          icon={<Target size={22} />}
          title={
            viewMode === "activos"
              ? "Sin objetivos activos"
              : "Aún no hay objetivos históricos"
          }
          description="Los objetivos representan metas estratégicas a medio y largo plazo conectadas a hitos, proyectos y tareas."
          action={
            viewMode === "activos" && (
              <button type="button" className="me-btn me-btn-primary" onClick={openCreate}>
                <Plus size={15} /> Definir objetivo
              </button>
            )
          }
        />
      ) : (
        <div className="me-grid-2">
          {filteredGoals.map((goal) => {
            const progress = computeGoalProgress(
              goal,
              milestones,
              tasks,
              projects,
              goalProjects,
            );
            const goalMilestones = milestones.filter((m) => m.goal_id === goal.id);
            const linkedProjectIds = new Set(
              goalProjects.filter((gp) => gp.goal_id === goal.id).map((gp) => gp.project_id),
            );
            const inputVal = milestoneInputs[goal.id] ?? "";

            return (
              <article
                key={goal.id}
                className="glass-surface me-card"
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span
                      className={`me-badge ${
                        goal.status === "completado"
                          ? "me-badge-positive"
                          : goal.status === "pausado"
                            ? "me-badge-warning"
                            : "me-badge-accent"
                      }`}
                    >
                      {GOAL_STATUS_LABELS[goal.status]}
                    </span>
                    <span className="me-badge">{goal.category}</span>
                  </div>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() =>
                        updateGoal(goal.id, {
                          status: goal.status === "completado" ? "activo" : "completado",
                        })
                      }
                      aria-label={
                        goal.status === "completado"
                          ? "Reabrir objetivo"
                          : "Marcar objetivo como completado"
                      }
                    >
                      <Award
                        size={14}
                        style={{
                          color: goal.status === "completado" ? "var(--positive)" : "var(--ink-secondary)",
                        }}
                      />
                    </button>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => openEdit(goal)}
                      aria-label="Editar objetivo"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => setDeleteTarget(goal)}
                      aria-label="Eliminar objetivo"
                    >
                      <Trash2 size={14} style={{ color: "var(--danger)" }} />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: "0 0 6px", fontSize: "var(--text-lg)", letterSpacing: "-0.02em" }}>
                    {goal.title}
                  </h3>
                  {goal.description && (
                    <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                      {goal.description}
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-xs)" }}>
                    <span style={{ color: "var(--ink-secondary)" }}>
                      {progress.milestonesDone}/{progress.milestonesTotal} hitos · {progress.linkedProjectsDone}/{progress.linkedProjectsTotal} proyectos · {progress.tasksDone}/{progress.tasksTotal} tareas
                    </span>
                    <strong className="tabular">{progress.percent}%</strong>
                  </div>
                  <div className="me-progress-track">
                    <div
                      className="me-progress-fill"
                      data-tone="positive"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  {goal.target_date && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: "var(--text-xs)",
                        color: "var(--ink-tertiary)",
                      }}
                    >
                      <Calendar size={12} /> Fecha objetivo: {formatHumanDate(goal.target_date)}
                    </div>
                  )}
                </div>

                {/* Milestones */}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span className="me-label">Hitos del objetivo</span>
                  {goalMilestones.map((m) => (
                    <div key={m.id} className="me-row" style={{ padding: "8px 10px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <button
                          type="button"
                          className="me-check"
                          data-checked={m.is_completed}
                          onClick={() => toggleMilestone(m)}
                          aria-label={`Alternar hito ${m.title}`}
                        >
                          {m.is_completed && <Check size={12} />}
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
                        style={{ width: 28, height: 28 }}
                        onClick={() => deleteMilestone(m.id)}
                        aria-label="Eliminar hito"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!inputVal.trim()) return;
                      await createMilestone({ title: inputVal.trim(), goal_id: goal.id });
                      setMilestoneInputs((prev) => ({ ...prev, [goal.id]: "" }));
                    }}
                    style={{ display: "flex", gap: 8 }}
                  >
                    <input
                      className="me-input"
                      style={{ minHeight: 40, padding: "6px 12px" }}
                      value={inputVal}
                      onChange={(e) =>
                        setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      placeholder="Añadir hito…"
                    />
                    <button type="submit" className="me-btn me-btn-glass me-btn-sm" aria-label="Añadir hito">
                      <Plus size={14} />
                    </button>
                  </form>
                </div>

                {/* Linked Projects */}
                {projects.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span className="me-label">Proyectos asociados</span>
                    <div className="me-chips">
                      {projects.map((p) => {
                        const linked = linkedProjectIds.has(p.id);
                        return (
                          <div
                            key={p.id}
                            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                          >
                            <button
                              type="button"
                              className="me-chip"
                              data-active={linked}
                              onClick={() => toggleGoalProjectLink(goal.id, p.id)}
                              title="Pulsa para vincular o desvincular"
                            >
                              <FolderKanban size={11} style={{ marginRight: 4, verticalAlign: "-1px" }} />
                              {p.name}
                            </button>
                            {linked && (
                              <button
                                type="button"
                                className="me-icon-btn"
                                style={{ width: 28, height: 28 }}
                                onClick={() => onOpenProject(p.id)}
                                aria-label={`Abrir proyecto ${p.name}`}
                                title="Abrir proyecto"
                              >
                                <ArrowUpRight size={13} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editing ? "Editar objetivo" : "Nuevo objetivo"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="goal-form" className="me-btn me-btn-primary">
              Guardar
            </button>
          </>
        }
      >
        <form id="goal-form" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="me-field">
            <span className="me-label">Objetivo</span>
            <input
              className="me-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Alcanzar un fondo de reserva de 6 meses"
            />
          </label>
          <label className="me-field">
            <span className="me-label">Descripción y por qué importa</span>
            <textarea
              className="me-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe cómo sabrás que este objetivo se ha cumplido…"
            />
          </label>
          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Área / Categoría</span>
              <input
                className="me-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>
            <label className="me-field">
              <span className="me-label">Fecha objetivo</span>
              <input
                type="date"
                className="me-input"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </label>
          </div>
          {editing && (
            <label className="me-field">
              <span className="me-label">Estado</span>
              <select
                className="me-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as GoalStatus)}
              >
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
                <option value="completado">Completado</option>
                <option value="archivado">Archivado</option>
              </select>
            </label>
          )}
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar objetivo"
        description={`¿Eliminar el objetivo "${deleteTarget?.title ?? ""}"?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteTarget) await deleteGoal(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
