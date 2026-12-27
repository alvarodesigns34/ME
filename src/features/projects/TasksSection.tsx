import { useMemo, useState, type FormEvent } from "react";
import {
  Calendar,
  Check,
  CheckSquare,
  Edit3,
  Plus,
  Repeat,
  Star,
  Trash2,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { formatHumanDate, getTodayIso } from "../../lib/format";
import { PRIORITY_LABELS, RECURRENCE_LABELS } from "../../lib/labels";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import type { Priority, Task, TaskRecurrence } from "../../types/domain";

type TaskFilter = "hoy" | "proximas" | "todas" | "completadas";

export function TasksSection() {
  const {
    tasks,
    projects,
    goals,
    createTask,
    updateTask,
    toggleTaskComplete,
    deleteTask,
  } = useMeData();

  const todayIso = getTodayIso();
  const [filter, setFilter] = useState<TaskFilter>("hoy");
  const [quickTitle, setQuickTitle] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(todayIso);
  const [priority, setPriority] = useState<Priority>("media");
  const [category, setCategory] = useState("Personal");
  const [projectId, setProjectId] = useState("");
  const [goalId, setGoalId] = useState("");
  const [recurrence, setRecurrence] = useState<TaskRecurrence>("ninguna");
  const [isTodayPriority, setIsTodayPriority] = useState(false);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects],
  );

  const filteredTasks = useMemo(() => {
    switch (filter) {
      case "hoy":
        return tasks.filter(
          (t) =>
            !t.is_completed &&
            (t.is_today_priority ||
              t.priority === "urgente" ||
              (t.due_date !== null && t.due_date <= todayIso)),
        );
      case "proximas":
        return tasks
          .filter((t) => !t.is_completed && t.due_date !== null && t.due_date > todayIso)
          .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
      case "todas":
        return tasks.filter((t) => !t.is_completed);
      case "completadas":
        return tasks
          .filter((t) => t.is_completed)
          .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
    }
  }, [filter, tasks, todayIso]);

  async function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await createTask({
      title: quickTitle.trim(),
      due_date: filter === "hoy" ? getTodayIso() : null,
      is_today_priority: filter === "hoy",
    });
    setQuickTitle("");
  }

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setDueDate(getTodayIso());
    setPriority("media");
    setCategory("Personal");
    setProjectId("");
    setGoalId("");
    setRecurrence("ninguna");
    setIsTodayPriority(filter === "hoy");
    setModalOpen(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setTitle(task.title);
    setDescription(task.description);
    setDueDate(task.due_date ?? "");
    setPriority(task.priority);
    setCategory(task.category);
    setProjectId(task.project_id ?? "");
    setGoalId(task.goal_id ?? "");
    setRecurrence(task.recurrence);
    setIsTodayPriority(task.is_today_priority);
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      due_date: dueDate || null,
      priority,
      category: category.trim() || "Personal",
      project_id: projectId || null,
      goal_id: goalId || null,
      recurrence,
      is_today_priority: isTodayPriority,
    };
    const ok = editing
      ? await updateTask(editing.id, payload)
      : Boolean(await createTask(payload));
    if (ok) setModalOpen(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <div>
          <p className="me-eyebrow">Organización diaria</p>
          <h1 className="me-title">{filter === "hoy" ? "Hoy" : "Tareas"}</h1>
        </div>
        <button type="button" className="me-btn me-btn-primary me-btn-sm" onClick={openCreate}>
          <Plus size={15} /> Nueva tarea
        </button>
      </header>

      {/* Quick Add */}
      <form
        onSubmit={handleQuickAdd}
        className="glass-surface"
        style={{
          padding: 10,
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderRadius: "var(--radius-pill)",
        }}
      >
        <CheckSquare size={18} style={{ color: "var(--accent)", marginLeft: 8, flexShrink: 0 }} />
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={
            filter === "hoy"
              ? "Añadir una prioridad para hoy…"
              : "Añadir nueva tarea y pulsar Intro…"
          }
          style={{
            flex: 1,
            minWidth: 0,
            border: "none",
            background: "transparent",
            outline: "none",
            fontSize: "1rem",
          }}
        />
        <button
          type="submit"
          className="me-btn me-btn-primary me-btn-sm"
          disabled={!quickTitle.trim()}
        >
          Añadir
        </button>
      </form>

      {/* Filter Chips */}
      <div className="me-chips">
        {(
          [
            ["hoy", "Hoy"],
            ["proximas", "Próximas"],
            ["todas", "Pendientes"],
            ["completadas", "Completadas"],
          ] as Array<[TaskFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="me-chip"
            data-active={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={22} />}
          title={
            filter === "hoy"
              ? "Tu día está despejado"
              : filter === "completadas"
                ? "Aún no hay tareas completadas"
                : "Sin tareas en esta vista"
          }
          description={
            filter === "hoy"
              ? "Las tareas con fecha de hoy o marcadas como prioridad diaria aparecerán aquí."
              : "Organiza tareas con fecha límite, recurrencia y vínculo directo a proyectos."
          }
        />
      ) : (
        <div className="glass-surface me-card">
          <div className="me-list">
            {filteredTasks.map((task) => {
              const isOverdue =
                !task.is_completed && task.due_date !== null && task.due_date < todayIso;
              return (
                <div key={task.id} className="me-row">
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0, flex: 1 }}>
                    <button
                      type="button"
                      className="me-check"
                      style={{ marginTop: 2 }}
                      data-checked={task.is_completed}
                      onClick={() => toggleTaskComplete(task)}
                      aria-label={`Alternar tarea ${task.title}`}
                    >
                      {task.is_completed && <Check size={13} />}
                    </button>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 500,
                          fontSize: "var(--text-base)",
                          textDecoration: task.is_completed ? "line-through" : "none",
                          opacity: task.is_completed ? 0.55 : 1,
                        }}
                      >
                        {task.title}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 5 }}>
                        <span className="me-badge">{task.category}</span>
                        <span
                          className={`me-badge ${
                            task.priority === "urgente"
                              ? "me-badge-danger"
                              : task.priority === "alta"
                                ? "me-badge-warning"
                                : ""
                          }`}
                        >
                          {PRIORITY_LABELS[task.priority]}
                        </span>
                        {task.due_date && (
                          <span className={`me-badge ${isOverdue ? "me-badge-danger" : ""}`}>
                            <Calendar size={10} /> {formatHumanDate(task.due_date)}
                          </span>
                        )}
                        {task.recurrence !== "ninguna" && (
                          <span className="me-badge me-badge-accent">
                            <Repeat size={10} /> {RECURRENCE_LABELS[task.recurrence]}
                          </span>
                        )}
                        {task.project_id && projectMap.has(task.project_id) && (
                          <span className="me-badge me-badge-accent">
                            {projectMap.get(task.project_id)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    {!task.is_completed && (
                      <button
                        type="button"
                        className="me-icon-btn"
                        onClick={() =>
                          updateTask(task.id, { is_today_priority: !task.is_today_priority })
                        }
                        aria-label="Destacar para hoy"
                      >
                        <Star
                          size={14}
                          style={{
                            color: task.is_today_priority ? "var(--warning)" : "var(--ink-tertiary)",
                            fill: task.is_today_priority ? "var(--warning)" : "none",
                          }}
                        />
                      </button>
                    )}
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => openEdit(task)}
                      aria-label="Editar tarea"
                    >
                      <Edit3 size={14} />
                    </button>
                    <button
                      type="button"
                      className="me-icon-btn"
                      onClick={() => setDeleteTarget(task)}
                      aria-label="Eliminar tarea"
                    >
                      <Trash2 size={14} style={{ color: "var(--danger)" }} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <GlassModal
        open={modalOpen}
        title={editing ? "Editar tarea" : "Nueva tarea"}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="task-form" className="me-btn me-btn-primary">
              {editing ? "Guardar cambios" : "Crear tarea"}
            </button>
          </>
        }
      >
        <form id="task-form" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="me-field">
            <span className="me-label">Título</span>
            <input
              className="me-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="¿Qué necesitas completar?"
            />
          </label>

          <label className="me-field">
            <span className="me-label">Notas</span>
            <textarea
              className="me-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalles adicionales opcionales…"
            />
          </label>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Fecha límite</span>
              <input
                type="date"
                className="me-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </label>

            <label className="me-field">
              <span className="me-label">Prioridad</span>
              <select
                className="me-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                <option value="baja">Baja</option>
                <option value="media">Media</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </label>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Categoría</span>
              <input
                className="me-input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </label>

            <label className="me-field">
              <span className="me-label">Recurrencia</span>
              <select
                className="me-select"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
              >
                <option value="ninguna">Sin repetición</option>
                <option value="diaria">Diaria</option>
                <option value="semanal">Semanal</option>
                <option value="mensual">Mensual</option>
                <option value="anual">Anual</option>
              </select>
            </label>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Proyecto asociado</span>
              <select
                className="me-select"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <option value="">Ninguno</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="me-field">
              <span className="me-label">Objetivo asociado</span>
              <select
                className="me-select"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
              >
                <option value="">Ninguno</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={isTodayPriority}
              onChange={(e) => setIsTodayPriority(e.target.checked)}
            />
            <span style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>
              Marcar como prioridad destacada del día (vista Hoy)
            </span>
          </label>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar tarea"
        description={`¿Eliminar la tarea "${deleteTarget?.title ?? ""}"?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteTarget) await deleteTask(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
