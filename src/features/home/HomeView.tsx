import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckSquare,
  Eye,
  EyeOff,
  FolderKanban,
  Lightbulb,
  SlidersHorizontal,
  Target,
  Wallet,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import {
  computeMonthlyFinance,
  computeSubscriptionSummary,
} from "../../lib/finance";
import {
  formatCurrency,
  formatHumanDate,
  formatTodayHeader,
  getGreeting,
  getMonthKey,
  getTodayIso,
  pluralize,
} from "../../lib/format";
import { computeGoalProgress, computeProjectProgress } from "../../lib/progress";
import {
  ACTIVITY_TYPE_LABELS,
  DASHBOARD_MODULE_LABELS,
  IDEA_STATUS_LABELS,
} from "../../lib/labels";
import { triggerHaptic } from "../../lib/haptics";
import { GlassModal } from "../../components/ui/GlassModal";
import {
  DEFAULT_DASHBOARD_CONFIG,
  type DashboardModuleConfig,
  type DashboardModuleId,
  type NavSection,
} from "../../types/domain";

interface HomeViewProps {
  onNavigate: (section: NavSection, subTab?: string, projectId?: string) => void;
}

export function HomeView({ onNavigate }: HomeViewProps) {
  const {
    profile,
    tasks,
    projects,
    ideas,
    goals,
    goalProjects,
    milestones,
    transactions,
    subscriptions,
    activities,
    toggleTaskComplete,
    updateDashboardConfig,
  } = useMeData();

  const [customizeOpen, setCustomizeOpen] = useState(false);

  const todayIso = getTodayIso();
  const monthKey = getMonthKey();
  const currency = profile?.preferred_currency ?? "EUR";

  const modules = useMemo<DashboardModuleConfig[]>(() => {
    const configured = profile?.dashboard_config?.modules;
    const base =
      Array.isArray(configured) && configured.length > 0
        ? configured
        : DEFAULT_DASHBOARD_CONFIG.modules;
    return [...base].sort((a, b) => a.order - b.order);
  }, [profile]);

  const [draftModules, setDraftModules] = useState<DashboardModuleConfig[]>(modules);

  const openCustomizer = () => {
    setDraftModules(modules);
    setCustomizeOpen(true);
  };

  const moveModule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftModules.length) return;
    const copy = [...draftModules];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    setDraftModules(copy.map((m, idx) => ({ ...m, order: idx })));
    triggerHaptic("light");
  };

  const toggleModuleVisibility = (id: DashboardModuleId) => {
    setDraftModules((prev) =>
      prev.map((m) => (m.id === id ? { ...m, visible: !m.visible } : m)),
    );
    triggerHaptic("light");
  };

  const saveDashboardLayout = async () => {
    const ok = await updateDashboardConfig({ modules: draftModules });
    if (ok) setCustomizeOpen(false);
  };

  // Real computed metrics
  const priorityTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            !t.is_completed &&
            (t.is_today_priority ||
              t.priority === "urgente" ||
              (t.due_date !== null && t.due_date <= todayIso)),
        )
        .slice(0, 5),
    [tasks, todayIso],
  );

  const pendingTasks = useMemo(
    () => tasks.filter((t) => !t.is_completed),
    [tasks],
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status === "activo").slice(0, 4),
    [projects],
  );

  const recentIdeas = useMemo(
    () => ideas.filter((i) => !i.is_archived).slice(0, 4),
    [ideas],
  );

  const activeGoals = useMemo(
    () => goals.filter((g) => g.status === "activo").slice(0, 4),
    [goals],
  );

  const monthFinance = useMemo(
    () => computeMonthlyFinance(transactions, monthKey, currency),
    [transactions, monthKey, currency],
  );

  const subSummary = useMemo(
    () => computeSubscriptionSummary(subscriptions, todayIso, 30, currency),
    [subscriptions, todayIso, currency],
  );

  const renewalsToDisplay = useMemo(
    () => [...subSummary.overdueRenewals, ...subSummary.upcomingRenewals].slice(0, 4),
    [subSummary.overdueRenewals, subSummary.upcomingRenewals],
  );

  const recentActivity = useMemo(() => activities.slice(0, 5), [activities]);

  const greetingName = profile?.display_name?.trim();
  const visibleModules = modules.filter((m) => m.visible);

  const renderModule = (id: DashboardModuleId) => {
    switch (id) {
      case "priorities":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <CheckSquare size={18} style={{ color: "var(--accent)" }} />
                Prioridades del día
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("proyectos", "tareas")}
              >
                Ver Hoy <ArrowUpRight size={14} />
              </button>
            </div>
            {priorityTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Sin prioridades urgentes pendientes para hoy.
              </p>
            ) : (
              <div className="me-list">
                {priorityTasks.map((task) => (
                  <div key={task.id} className="me-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <button
                        type="button"
                        className="me-check"
                        data-checked={task.is_completed}
                        onClick={() => toggleTaskComplete(task)}
                        aria-label={`Completar tarea ${task.title}`}
                      >
                        {task.is_completed && <Check size={13} />}
                      </button>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 500,
                            fontSize: "var(--text-base)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {task.title}
                        </div>
                        <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                          {task.category}
                          {task.due_date ? ` · ${formatHumanDate(task.due_date)}` : ""}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`me-badge ${
                        task.priority === "urgente"
                          ? "me-badge-danger"
                          : task.priority === "alta"
                            ? "me-badge-warning"
                            : "me-badge-accent"
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case "finance":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Wallet size={18} style={{ color: "var(--positive)" }} />
                Balance mensual
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("finanzas")}
              >
                Finanzas <ArrowUpRight size={14} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <div className="me-kpi-label">Balance neto real del mes</div>
                <div
                  className="me-kpi-value tabular"
                  style={{
                    fontSize: "1.8rem",
                    color:
                      monthFinance.netBalance < 0
                        ? "var(--danger)"
                        : "var(--ink-primary)",
                  }}
                >
                  {formatCurrency(monthFinance.netBalance, currency)}
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 14,
                  paddingTop: 12,
                  borderTop: "0.5px solid var(--divider)",
                }}
              >
                <div>
                  <div className="me-kpi-label" style={{ marginBottom: 3 }}>Ingresos reales</div>
                  <div
                    className="tabular"
                    style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--positive)" }}
                  >
                    {formatCurrency(monthFinance.realIncome, currency)}
                  </div>
                </div>
                <div style={{ borderLeft: "0.5px solid var(--divider)", paddingLeft: 14 }}>
                  <div className="me-kpi-label" style={{ marginBottom: 3 }}>Gastos reales</div>
                  <div
                    className="tabular"
                    style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--danger)" }}
                  >
                    {formatCurrency(monthFinance.realExpenses, currency)}
                  </div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "var(--text-xs)",
                  color: "var(--ink-secondary)",
                  paddingTop: 4,
                  borderTop: "1px solid var(--divider)",
                }}
              >
                <span>Suscripciones activas (normalizado/mes)</span>
                <strong className="tabular" style={{ color: "var(--ink-primary)" }}>
                  {formatCurrency(subSummary.monthlyNormalizedTotal, currency)}
                </strong>
              </div>
            </div>
          </section>
        );

      case "tasks":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <CheckSquare size={18} style={{ color: "var(--ink-secondary)" }} />
                Tareas pendientes
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span className="me-badge tabular">
                  {pluralize(pendingTasks.length, "abierta", "abiertas")}
                </span>
                <button
                  type="button"
                  className="me-btn me-btn-ghost me-btn-sm"
                  onClick={() => onNavigate("proyectos", "tareas")}
                >
                  Ver <ArrowUpRight size={13} />
                </button>
              </div>
            </div>
            {pendingTasks.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Todas tus tareas están al día.
              </p>
            ) : (
              <div className="me-list">
                {pendingTasks.slice(0, 4).map((t) => (
                  <div key={t.id} className="me-row">
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <button
                        type="button"
                        className="me-check"
                        data-checked={false}
                        onClick={() => toggleTaskComplete(t)}
                        aria-label={`Completar ${t.title}`}
                      />
                      <span
                        style={{
                          fontSize: "var(--text-sm)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {t.title}
                      </span>
                    </div>
                    {t.due_date && (
                      <span className="me-card-meta tabular" style={{ flexShrink: 0 }}>
                        {formatHumanDate(t.due_date)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case "projects":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <FolderKanban size={18} style={{ color: "var(--accent)" }} />
                Proyectos activos
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("proyectos", "proyectos")}
              >
                Todos <ArrowUpRight size={14} />
              </button>
            </div>
            {activeProjects.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Aún no tienes proyectos activos. Convierte una idea o crea tu primer proyecto.
              </p>
            ) : (
              <div className="me-list">
                {activeProjects.map((project) => {
                  const progress = computeProjectProgress(project, tasks, milestones);
                  return (
                    <button
                      key={project.id}
                      type="button"
                      className="me-row"
                      onClick={() => onNavigate("proyectos", "proyectos", project.id)}
                      style={{ width: "100%", textAlign: "left", flexDirection: "column", alignItems: "stretch", gap: 8 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: "var(--text-base)", minWidth: 0 }}>
                          {project.name}
                        </span>
                        <span className="me-badge tabular" style={{ flexShrink: 0 }}>
                          {progress.hasTrackedWork
                            ? `${progress.percent}%`
                            : "Sin ítems"}
                        </span>
                      </div>
                      <div className="me-progress-track">
                        <div
                          className="me-progress-fill"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                        {progress.tasksDone}/{progress.tasksTotal} tareas · {progress.milestonesDone}/{progress.milestonesTotal} hitos
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );

      case "subscriptions":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <CalendarClock size={18} style={{ color: "var(--warning)" }} />
                Próximas renovaciones
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("finanzas", "suscripciones")}
              >
                Gestionar <ArrowUpRight size={14} />
              </button>
            </div>
            {renewalsToDisplay.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Sin renovaciones previstas en los próximos 30 días.
              </p>
            ) : (
              <div className="me-list">
                {renewalsToDisplay.map((sub) => (
                  <div key={sub.id} className="me-row">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: "var(--text-sm)" }}>
                        {sub.name}
                      </div>
                      <div
                        style={{
                          fontSize: "var(--text-xs)",
                          color: sub.daysUntil < 0 ? "var(--danger)" : "var(--ink-tertiary)",
                        }}
                      >
                        {sub.daysUntil < 0
                          ? `Vencida hace ${pluralize(Math.abs(sub.daysUntil), "día", "días")} · ${formatHumanDate(sub.next_renewal_date)}`
                          : sub.daysUntil === 0
                            ? "Renueva hoy"
                            : `En ${pluralize(sub.daysUntil, "día", "días")} · ${formatHumanDate(sub.next_renewal_date)}`}
                      </div>
                    </div>
                    <span className="tabular" style={{ fontWeight: 600, fontSize: "var(--text-sm)", flexShrink: 0 }}>
                      {formatCurrency(sub.price, sub.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );

      case "goals":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Target size={18} style={{ color: "var(--positive)" }} />
                Objetivos importantes
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("proyectos", "objetivos")}
              >
                Objetivos <ArrowUpRight size={14} />
              </button>
            </div>
            {activeGoals.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Define objetivos a medio y largo plazo para conectar tus proyectos y hitos.
              </p>
            ) : (
              <div className="me-list">
                {activeGoals.map((goal) => {
                  const prog = computeGoalProgress(
                    goal,
                    milestones,
                    tasks,
                    projects,
                    goalProjects,
                  );
                  return (
                    <div
                      key={goal.id}
                      className="me-row"
                      style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                        <span style={{ fontWeight: 600, fontSize: "var(--text-sm)", minWidth: 0 }}>
                          {goal.title}
                        </span>
                        <span
                          className="me-badge me-badge-positive tabular"
                          style={{ flexShrink: 0, alignSelf: "flex-start", lineHeight: 1.2 }}
                        >
                          {prog.percent}%
                        </span>
                      </div>
                      <div className="me-progress-track">
                        <div
                          className="me-progress-fill"
                          data-tone="positive"
                          style={{ width: `${prog.percent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );

      case "ideas":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Lightbulb size={18} style={{ color: "var(--warning)" }} />
                Ideas recientes
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("ideas")}
              >
                Todas <ArrowUpRight size={14} />
              </button>
            </div>
            {recentIdeas.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Captura ideas al instante y conviértelas en proyectos cuando estén listas.
              </p>
            ) : (
              <div className="me-list">
                {recentIdeas.map((idea) => {
                  const shortStatus =
                    idea.status === "convertida"
                      ? "En proyecto"
                      : IDEA_STATUS_LABELS[idea.status];
                  return (
                    <div key={idea.id} className="me-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 500,
                            fontSize: "var(--text-sm)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {idea.title}
                        </div>
                        <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)", marginTop: 2 }}>
                          {idea.category}
                        </div>
                      </div>
                      <span className="me-badge" style={{ flexShrink: 0 }}>
                        {shortStatus}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );

      case "activity":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Activity size={18} style={{ color: "var(--accent)" }} />
                Actividad reciente
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("actividad")}
              >
                Historial <ArrowUpRight size={14} />
              </button>
            </div>
            {recentActivity.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Tus notas, logros, hitos y tareas completadas aparecerán aquí cronológicamente.
              </p>
            ) : (
              <div className="me-list">
                {recentActivity.map((entry) => (
                  <div key={entry.id} className="me-row">
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 500,
                          fontSize: "var(--text-sm)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {entry.title}
                      </div>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                        {ACTIVITY_TYPE_LABELS[entry.entry_type]} · {formatHumanDate(entry.entry_date)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
    }
  };

  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Whisper-Quiet Apple Hero Header */}
      <header className="me-page-header" style={{ marginBottom: 0, alignItems: "flex-end" }}>
        <div>
          <p className="me-eyebrow">{formatTodayHeader()}</p>
          <h1 className="me-title">
            {getGreeting()}
            {greetingName ? `, ${greetingName}` : ""}
          </h1>
        </div>
        <button
          type="button"
          className="me-btn me-btn-glass me-btn-sm"
          onClick={openCustomizer}
          aria-label="Personalizar módulos de Inicio"
        >
          <SlidersHorizontal size={14} />
          Personalizar
        </button>
      </header>

      {/* Unified Liquid Glass Quick Capture Strip */}
      <div className="glass-surface me-quick-strip" role="group" aria-label="Accesos rápidos">
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => onNavigate("ideas")}
        >
          <Lightbulb size={17} style={{ color: "var(--warning)" }} />
          <span>Idea</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => onNavigate("proyectos", "tareas")}
        >
          <CheckSquare size={17} style={{ color: "var(--accent)" }} />
          <span>Tarea</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => onNavigate("finanzas", "movimientos")}
        >
          <Wallet size={17} style={{ color: "var(--positive)" }} />
          <span>Movimiento</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => onNavigate("actividad")}
        >
          <Activity size={17} style={{ color: "var(--ink-primary)" }} />
          <span>Nota</span>
        </button>
      </div>

      {/* Modular Customizable Dashboard Grid */}
      {visibleModules.length === 0 ? (
        <div className="glass-surface me-card" style={{ textAlign: "center", padding: 32 }}>
          <p style={{ margin: "0 0 12px", color: "var(--ink-secondary)" }}>
            Todos los módulos del inicio están ocultos.
          </p>
          <button type="button" className="me-btn me-btn-primary" onClick={openCustomizer}>
            Restaurar módulos
          </button>
        </div>
      ) : (
        <div className="me-grid-2">{visibleModules.map((m) => renderModule(m.id))}</div>
      )}

      {/* Dashboard Customizer Sheet */}
      <GlassModal
        open={customizeOpen}
        title="Personalizar Inicio"
        subtitle="Reordena u oculta los módulos de tu pantalla principal."
        onClose={() => setCustomizeOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="me-btn me-btn-glass"
              onClick={() => setCustomizeOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="me-btn me-btn-primary"
              onClick={saveDashboardLayout}
            >
              Guardar distribución
            </button>
          </>
        }
      >
        <div className="me-list">
          {draftModules.map((mod, idx) => (
            <div key={mod.id} className="me-row">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  className="me-icon-btn"
                  onClick={() => toggleModuleVisibility(mod.id)}
                  aria-label={mod.visible ? "Ocultar módulo" : "Mostrar módulo"}
                >
                  {mod.visible ? (
                    <Eye size={16} style={{ color: "var(--accent)" }} />
                  ) : (
                    <EyeOff size={16} />
                  )}
                </button>
                <span
                  style={{
                    fontWeight: 500,
                    opacity: mod.visible ? 1 : 0.45,
                  }}
                >
                  {DASHBOARD_MODULE_LABELS[mod.id]}
                </span>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="me-icon-btn"
                  disabled={idx === 0}
                  onClick={() => moveModule(idx, -1)}
                  aria-label="Subir"
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="me-icon-btn"
                  disabled={idx === draftModules.length - 1}
                  onClick={() => moveModule(idx, 1)}
                  aria-label="Bajar"
                >
                  <ArrowDown size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassModal>
    </div>
  );
}
