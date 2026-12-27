import { useMemo, useState, type FormEvent } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { computeMonthlyEvolution } from "../../lib/finance";
import {
  formatHumanDate,
  formatMonthLabel,
  getMonthKey,
  getTodayIso,
  pluralize,
} from "../../lib/format";
import { ACTIVITY_TYPE_LABELS } from "../../lib/labels";
import { ActivityHeatmap, MonthlyEvolutionChart } from "../../components/ui/Charts";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import type { ActivityEntry, ActivityEntryType } from "../../types/domain";

type ActivitySubTab = "timeline" | "calendario" | "estadisticas";

const ALL_ENTRY_TYPES: ActivityEntryType[] = [
  "nota_diaria",
  "reflexion",
  "logro",
  "tarea_completada",
  "hito_proyecto",
  "decision",
  "aprendizaje",
  "experimento",
];

export function ActivityView() {
  const {
    profile,
    activities,
    projects,
    ideas,
    tasks,
    goals,
    transactions,
    isCloudConfigured,
    isLocalPreview,
    createActivity,
    updateActivity,
    deleteActivity,
    getAttachmentUrl,
  } = useMeData();

  const preferredCurrency = profile?.preferred_currency ?? "EUR";

  const [subTab, setSubTab] = useState<ActivitySubTab>("timeline");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ActivityEntryType | "todas">("todas");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Calendar state
  const [calMonth, setCalMonth] = useState<string>(() => getMonthKey());
  const [selectedDay, setSelectedDay] = useState<string>(() => getTodayIso());

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ActivityEntry | null>(null);
  const [entryType, setEntryType] = useState<ActivityEntryType>("nota_diaria");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [entryDate, setEntryDate] = useState(getTodayIso());
  const [projectId, setProjectId] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ActivityEntry | null>(null);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects],
  );

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      if (typeFilter !== "todas" && a.entry_type !== typeFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activities, search, typeFilter]);

  // Group timeline by date
  const groupedTimeline = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>();
    for (const item of filteredActivities) {
      const list = map.get(item.entry_date) ?? [];
      list.push(item);
      map.set(item.entry_date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredActivities]);

  // Calendar grid computation (Monday-first European calendar)
  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const startWeekday = (first.getDay() + 6) % 7; // Mon=0 .. Sun=6

    const cells: Array<{ iso: string | null; day: number | null; count: number }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ iso: null, day: null, count: 0 });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const count = activities.filter((a) => a.entry_date === iso).length;
      cells.push({ iso, day, count });
    }
    return cells;
  }, [activities, calMonth]);

  const selectedDayEntries = useMemo(
    () => activities.filter((a) => a.entry_date === selectedDay),
    [activities, selectedDay],
  );

  // Unified real personal statistics (no arbitrary scores)
  const stats = useMemo(() => {
    const completedProjects = projects.filter((p) => p.status === "completado").length;
    const activeProjects = projects.filter((p) => p.status === "activo").length;
    const totalIdeas = ideas.length;
    const convertedIdeas = ideas.filter(
      (i) => i.status === "convertida" || i.converted_project_id !== null,
    ).length;
    const conversionRate =
      totalIdeas > 0 ? Math.round((convertedIdeas / totalIdeas) * 100) : 0;
    const completedTasks = tasks.filter((t) => t.is_completed).length;
    const pendingTasks = tasks.filter((t) => !t.is_completed).length;
    const achievedGoals = goals.filter((g) => g.status === "completado").length;
    const activeGoals = goals.filter((g) => g.status === "activo").length;

    const activityByType = ALL_ENTRY_TYPES.map((t) => ({
      type: t,
      label: ACTIVITY_TYPE_LABELS[t],
      count: activities.filter((a) => a.entry_type === t).length,
    })).filter((x) => x.count > 0);

    return {
      completedProjects,
      activeProjects,
      totalIdeas,
      convertedIdeas,
      conversionRate,
      completedTasks,
      pendingTasks,
      achievedGoals,
      activeGoals,
      activityByType,
    };
  }, [activities, goals, ideas, projects, tasks]);

  const financeEvolution = useMemo(
    () => computeMonthlyEvolution(transactions, 6, getMonthKey(), preferredCurrency),
    [transactions, preferredCurrency],
  );

  function closeEntryModal() {
    setModalOpen(false);
    setEditingEntry(null);
    setFile(null);
  }

  function openCreateEntry(dateIso: string = getTodayIso()) {
    setEditingEntry(null);
    setEntryType("nota_diaria");
    setTitle("");
    setContent("");
    setEntryDate(dateIso);
    setProjectId("");
    setTagsInput("");
    setFile(null);
    setModalOpen(true);
  }

  function openEditEntry(entry: ActivityEntry) {
    setEditingEntry(entry);
    setEntryType(entry.entry_type);
    setTitle(entry.title);
    setContent(entry.content);
    setEntryDate(entry.entry_date);
    setProjectId(entry.project_id ?? "");
    setTagsInput(entry.tags.join(", "));
    setFile(null);
    setModalOpen(true);
  }

  async function handleSaveEntry(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const ok = editingEntry
        ? await updateActivity(editingEntry.id, {
            entry_type: entryType,
            title: title.trim(),
            content: content.trim(),
            entry_date: entryDate,
            project_id: projectId || null,
            tags,
          })
        : Boolean(
            await createActivity(
              {
                entry_type: entryType,
                title: title.trim(),
                content: content.trim(),
                entry_date: entryDate,
                project_id: projectId || null,
                tags,
              },
              file,
            ),
          );
      if (ok) {
        closeEntryModal();
        setTitle("");
        setContent("");
        setTagsInput("");
        setProjectId("");
      }
    } finally {
      setSaving(false);
    }
  }

  // Open blank tab synchronously inside user gesture so iOS Safari never blocks the popup
  async function handleOpenAttachment(path: string) {
    const popup = window.open("", "_blank", "noopener,noreferrer");
    const url = await getAttachmentUrl(path);
    if (!url) {
      popup?.close();
      return;
    }
    if (popup) {
      popup.location.href = url;
    } else {
      window.location.assign(url);
    }
  }

  const shiftCalMonth = (delta: number) => {
    const [y, m] = calMonth.split("-").map(Number);
    setCalMonth(getMonthKey(new Date(y, m - 1 + delta, 1)));
  };

  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <h1 className="me-title">Actividad</h1>
        <button
          type="button"
          className="me-btn me-btn-primary me-btn-sm"
          onClick={() => openCreateEntry(getTodayIso())}
        >
          <Plus size={15} /> Nueva nota
        </button>
      </header>

      <div className="glass-segmented" style={{ alignSelf: "flex-start" }} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "timeline"}
          className="glass-segmented-btn"
          data-active={subTab === "timeline"}
          onClick={() => setSubTab("timeline")}
        >
          Historial
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "calendario"}
          className="glass-segmented-btn"
          data-active={subTab === "calendario"}
          onClick={() => setSubTab("calendario")}
        >
          Calendario
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "estadisticas"}
          className="glass-segmented-btn"
          data-active={subTab === "estadisticas"}
          onClick={() => setSubTab("estadisticas")}
        >
          Estadísticas
        </button>
      </div>

      {/* ---------------- TIMELINE ---------------- */}
      {subTab === "timeline" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div className="me-search-bar" style={{ flex: 1 }}>
              <Search size={16} style={{ color: "var(--ink-tertiary)" }} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar en tu historial…"
              />
            </div>
            <button
              type="button"
              className="me-btn me-btn-glass me-btn-sm"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              style={{
                color: typeFilter !== "todas" ? "var(--accent)" : undefined,
                borderColor: typeFilter !== "todas" ? "var(--accent-ring)" : undefined,
              }}
            >
              <SlidersHorizontal size={14} />
              {typeFilter !== "todas" ? ACTIVITY_TYPE_LABELS[typeFilter] : "Filtrar"}
            </button>
          </div>

          {(filtersOpen || typeFilter !== "todas") && (
            <div className="glass-subtle" style={{ padding: 12 }}>
              <div className="me-chips">
                <button
                  type="button"
                  className="me-chip"
                  data-active={typeFilter === "todas"}
                  onClick={() => setTypeFilter("todas")}
                >
                  Todas ({activities.length})
                </button>
                {ALL_ENTRY_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="me-chip"
                    data-active={typeFilter === t}
                    onClick={() => setTypeFilter(t)}
                  >
                    {ACTIVITY_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {groupedTimeline.length === 0 ? (
            <EmptyState
              icon={<Activity size={22} />}
              title="Tu historial está listo para empezar"
              description="Registra notas diarias, reflexiones, logros, decisiones y aprendizajes. Las tareas e hitos completados también se guardan automáticamente aquí."
              action={
                <button
                  type="button"
                  className="me-btn me-btn-primary"
                  onClick={() => openCreateEntry(getTodayIso())}
                >
                  <Plus size={15} /> Crear primera nota
                </button>
              }
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {groupedTimeline.map(([dateKey, items]) => (
                <section key={dateKey} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <h2
                    className="me-eyebrow"
                    style={{ paddingLeft: 4, color: "var(--ink-secondary)" }}
                  >
                    {formatHumanDate(dateKey)}
                  </h2>
                  <div className="me-list">
                    {items.map((entry) => (
                      <article key={entry.id} className="glass-surface me-card-compact">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <span className="me-badge me-badge-accent">
                              {ACTIVITY_TYPE_LABELS[entry.entry_type]}
                            </span>
                            {entry.project_id && projectMap.has(entry.project_id) && (
                              <span className="me-badge">{projectMap.get(entry.project_id)}</span>
                            )}
                            {entry.tags.map((tag) => (
                              <span key={tag} className="me-badge">
                                #{tag}
                              </span>
                            ))}
                          </div>
                          <div style={{ display: "flex", gap: 4 }}>
                            <button
                              type="button"
                              className="me-icon-btn"
                              onClick={() => openEditEntry(entry)}
                              aria-label="Editar registro"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              className="me-icon-btn"
                              onClick={() => setDeleteTarget(entry)}
                              aria-label="Eliminar registro"
                            >
                              <Trash2 size={14} style={{ color: "var(--danger)" }} />
                            </button>
                          </div>
                        </div>

                        <h3 style={{ margin: "10px 0 4px", fontSize: "var(--text-md)" }}>
                          {entry.title}
                        </h3>
                        {entry.content && (
                          <p
                            style={{
                              margin: 0,
                              fontSize: "var(--text-sm)",
                              color: "var(--ink-secondary)",
                              whiteSpace: "pre-wrap",
                              lineHeight: 1.55,
                            }}
                          >
                            {entry.content}
                          </p>
                        )}
                        {entry.attachment_path && (
                          <button
                            type="button"
                            className="me-btn me-btn-glass me-btn-sm"
                            style={{ marginTop: 10 }}
                            onClick={() => handleOpenAttachment(entry.attachment_path!)}
                          >
                            <Paperclip size={13} />
                            {entry.attachment_name || "Ver archivo adjunto"}
                            <ExternalLink size={12} />
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- CALENDAR ---------------- */}
      {subTab === "calendario" && (
        <div className="me-split-pane">
          <section className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <CalendarDays size={17} style={{ color: "var(--accent)" }} />
                {formatMonthLabel(calMonth)}
              </h2>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  type="button"
                  className="me-icon-btn"
                  onClick={() => shiftCalMonth(-1)}
                  aria-label="Mes anterior"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="me-icon-btn"
                  onClick={() => shiftCalMonth(1)}
                  aria-label="Mes siguiente"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: 6,
                textAlign: "center",
                marginBottom: 8,
                fontSize: 11,
                fontWeight: 600,
                color: "var(--ink-tertiary)",
              }}
            >
              {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
              {calendarDays.map((cell, idx) => {
                if (!cell.iso || cell.day === null) {
                  return <div key={`empty-${idx}`} />;
                }
                const isSelected = cell.iso === selectedDay;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(cell.iso!)}
                    style={{
                      aspectRatio: "1",
                      borderRadius: "var(--radius-sm)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 3,
                      fontSize: "var(--text-sm)",
                      fontWeight: isSelected ? 700 : cell.count > 0 ? 600 : 400,
                      background: isSelected
                        ? "var(--accent)"
                        : cell.count > 0
                          ? "var(--accent-soft)"
                          : "transparent",
                      color: isSelected ? "#FFFFFF" : "var(--ink-primary)",
                      border: isSelected
                        ? "1px solid transparent"
                        : cell.count > 0
                          ? "1px solid rgba(0, 122, 255, 0.22)"
                          : "1px solid transparent",
                    }}
                  >
                    <span className="tabular">{cell.day}</span>
                    {cell.count > 0 && (
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 999,
                          background: isSelected ? "#FFFFFF" : "var(--accent)",
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">{formatHumanDate(selectedDay)}</h2>
              <button
                type="button"
                className="me-btn me-btn-glass me-btn-sm"
                onClick={() => openCreateEntry(selectedDay)}
              >
                <Plus size={14} /> Añadir aquí
              </button>
            </div>
            {selectedDayEntries.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Sin entradas registradas este día.
              </p>
            ) : (
              <div className="me-list">
                {selectedDayEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="me-row"
                    style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span className="me-badge me-badge-accent">
                        {ACTIVITY_TYPE_LABELS[entry.entry_type]}
                      </span>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          type="button"
                          className="me-icon-btn"
                          style={{ width: 30, height: 30 }}
                          onClick={() => openEditEntry(entry)}
                          aria-label="Editar registro"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="me-icon-btn"
                          style={{ width: 30, height: 30 }}
                          onClick={() => setDeleteTarget(entry)}
                          aria-label="Eliminar registro"
                        >
                          <Trash2 size={13} style={{ color: "var(--danger)" }} />
                        </button>
                      </div>
                    </div>
                    <strong style={{ fontSize: "var(--text-base)" }}>{entry.title}</strong>
                    {entry.content && (
                      <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                        {entry.content}
                      </p>
                    )}
                    {entry.attachment_path && (
                      <button
                        type="button"
                        className="me-btn me-btn-glass me-btn-sm"
                        style={{ alignSelf: "flex-start", marginTop: 4 }}
                        onClick={() => handleOpenAttachment(entry.attachment_path!)}
                      >
                        <Paperclip size={13} />
                        {entry.attachment_name || "Ver adjunto"}
                        <ExternalLink size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ---------------- UNIFIED STATISTICS ---------------- */}
      {subTab === "estadisticas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="me-grid-4">
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Proyectos completados</div>
              <div className="me-kpi-value tabular">{stats.completedProjects}</div>
              <div className="me-kpi-sub">
                {pluralize(stats.activeProjects, "proyecto activo", "proyectos activos")}
              </div>
            </div>
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Ideas convertidas</div>
              <div className="me-kpi-value tabular">
                {stats.convertedIdeas} / {stats.totalIdeas}
              </div>
              <div className="me-kpi-sub tabular">
                Tasa de conversión: {stats.conversionRate}%
              </div>
            </div>
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Tareas completadas</div>
              <div className="me-kpi-value tabular">{stats.completedTasks}</div>
              <div className="me-kpi-sub">
                {pluralize(stats.pendingTasks, "pendiente", "pendientes")} actualmente
              </div>
            </div>
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Objetivos alcanzados</div>
              <div className="me-kpi-value tabular">{stats.achievedGoals}</div>
              <div className="me-kpi-sub">
                {pluralize(stats.activeGoals, "objetivo activo", "objetivos activos")}
              </div>
            </div>
          </div>

          <div className="me-grid-2">
            <section className="glass-surface me-card">
              <div className="me-card-header">
                <h2 className="me-card-title">
                  <BarChart3 size={17} style={{ color: "var(--accent)" }} />
                  Evolución financiera mensual
                </h2>
              </div>
              <MonthlyEvolutionChart
                data={financeEvolution}
                currency={preferredCurrency}
              />
            </section>

            <section className="glass-surface me-card">
              <div className="me-card-header">
                <h2 className="me-card-title">Actividad histórica por tipo</h2>
                <span className="me-badge tabular">
                  {pluralize(activities.length, "registro", "registros")}
                </span>
              </div>
              {stats.activityByType.length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Aún no hay actividad histórica registrada.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {stats.activityByType.map((item) => {
                    const pct = Math.round((item.count / Math.max(1, activities.length)) * 100);
                    return (
                      <div key={item.type} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "var(--text-sm)" }}>
                          <span>{item.label}</span>
                          <strong className="tabular">
                            {item.count} ({pct}%)
                          </strong>
                        </div>
                        <div className="me-progress-track">
                          <div className="me-progress-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
          <section className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">Constancia de actividad real</h2>
              <span className="me-card-meta">Días con registros guardados</span>
            </div>
            <ActivityHeatmap activities={activities} weeks={12} />
          </section>
        </div>
      )}

      {/* ---------------- NEW / EDIT ACTIVITY MODAL ---------------- */}
      <GlassModal
        open={modalOpen}
        title={editingEntry ? "Editar registro de actividad" : "Nuevo registro de actividad"}
        onClose={closeEntryModal}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={closeEntryModal}>
              Cancelar
            </button>
            <button type="submit" form="activity-form" className="me-btn me-btn-primary" disabled={saving}>
              {saving ? "Guardando…" : "Guardar registro"}
            </button>
          </>
        }
      >
        <form id="activity-form" onSubmit={handleSaveEntry} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Tipo</span>
              <select
                className="me-select"
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as ActivityEntryType)}
              >
                {ALL_ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ACTIVITY_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="me-field">
              <span className="me-label">Fecha</span>
              <input
                type="date"
                className="me-input"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </label>
          </div>

          <label className="me-field">
            <span className="me-label">Título</span>
            <input
              className="me-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Decisión clave sobre el trimestre"
            />
          </label>

          <label className="me-field">
            <span className="me-label">Contenido / Reflexión</span>
            <textarea
              className="me-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Anota aprendizajes, contexto o conclusiones…"
            />
          </label>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Proyecto asociado (opcional)</span>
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
              <span className="me-label">Etiquetas (comas)</span>
              <input
                className="me-input"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="foco, hábito, lectura"
              />
            </label>
          </div>

          {!editingEntry && isCloudConfigured && !isLocalPreview && (
            <label className="me-field">
              <span className="me-label">Foto o documento adjunto (máx. 5 MB)</span>
              <input
                type="file"
                className="me-input"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          )}
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar registro"
        description={`¿Eliminar "${deleteTarget?.title ?? ""}" del historial?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteTarget) await deleteActivity(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
