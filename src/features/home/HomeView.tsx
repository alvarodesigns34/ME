import { useMemo, useState, type FormEvent } from "react";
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
  Plus,
  SlidersHorizontal,
  Target,
  Wallet,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { useToast } from "../../context/ToastContext";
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
  parseDecimalInput,
  pluralize,
} from "../../lib/format";
import { computeGoalProgress, computeProjectProgress } from "../../lib/progress";
import {
  ACTIVITY_TYPE_LABELS,
  DASHBOARD_MODULE_LABELS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  IDEA_STATUS_LABELS,
} from "../../lib/labels";
import { triggerHaptic } from "../../lib/haptics";
import { GlassModal } from "../../components/ui/GlassModal";
import {
  DEFAULT_DASHBOARD_CONFIG,
  type DashboardModuleConfig,
  type DashboardModuleId,
  type NavSection,
  type TransactionType,
} from "../../types/domain";

interface HomeViewProps {
  onNavigate: (section: NavSection, subTab?: string, projectId?: string) => void;
}

type QuickCaptureKind = "idea" | "task" | "transaction" | "note" | null;

const ESSENTIAL_IDS = new Set<DashboardModuleId>([
  "priorities",
  "finance",
  "projects",
  "subscriptions",
]);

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
    createIdea,
    createTask,
    createTransaction,
    createActivity,
  } = useMeData();
  const { showToast } = useToast();

  const [customizeOpen, setCustomizeOpen] = useState(false);

  // In-place Quick Capture Sheet state (1-tap capture without leaving Inicio)
  const [quickKind, setQuickKind] = useState<QuickCaptureKind>(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const [qTitle, setQTitle] = useState("");
  const [qNote, setQNote] = useState("");
  const [qDueDate, setQDueDate] = useState("");
  const [qTodayPriority, setQTodayPriority] = useState(true);
  const [qTxType, setQTxType] = useState<TransactionType>("expense");
  const [qAmount, setQAmount] = useState("");
  const [qCategory, setQCategory] = useState("Alimentación");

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

  const applyPreset = (preset: "essential" | "full") => {
    setDraftModules((prev) =>
      prev.map((m) => ({
        ...m,
        visible: preset === "full" ? true : ESSENTIAL_IDS.has(m.id),
      })),
    );
    triggerHaptic("light");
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

  const openQuickCapture = (kind: Exclude<QuickCaptureKind, null>) => {
    triggerHaptic("light");
    setQTitle("");
    setQNote("");
    setQDueDate(kind === "task" ? getTodayIso() : "");
    setQTodayPriority(true);
    setQTxType("expense");
    setQAmount("");
    setQCategory("Alimentación");
    setQuickKind(kind);
  };

  const handleQuickSave = async (e: FormEvent) => {
    e.preventDefault();
    if (quickSaving || !quickKind) return;

    setQuickSaving(true);
    try {
      if (quickKind === "idea") {
        if (!qTitle.trim()) return;
        const created = await createIdea({
          title: qTitle.trim(),
          description: qNote.trim(),
        });
        if (created) setQuickKind(null);
      } else if (quickKind === "task") {
        if (!qTitle.trim()) return;
        const created = await createTask({
          title: qTitle.trim(),
          due_date: qDueDate || null,
          is_today_priority: qTodayPriority,
        });
        if (created) setQuickKind(null);
      } else if (quickKind === "transaction") {
        const amount = parseDecimalInput(qAmount);
        if (!Number.isFinite(amount) || amount <= 0) {
          showToast("Introduce una cantidad válida (ej. 12,50).", "error");
          return;
        }
        if (!qTitle.trim()) return;
        const created = await createTransaction({
          type: qTxType,
          amount,
          currency,
          description: qTitle.trim(),
          category: qCategory,
          transaction_date: getTodayIso(),
          periodicity: "unico",
          notes: qNote.trim(),
        });
        if (created) setQuickKind(null);
      } else if (quickKind === "note") {
        if (!qTitle.trim()) return;
        const created = await createActivity({
          entry_type: "nota_diaria",
          title: qTitle.trim(),
          content: qNote.trim(),
          entry_date: getTodayIso(),
        });
        if (created) setQuickKind(null);
      }
    } finally {
      setQuickSaving(false);
    }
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
                <CheckSquare size={17} style={{ color: "var(--accent)" }} />
                Hoy
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("proyectos", "tareas")}
              >
                Ver todo <ArrowUpRight size={14} />
              </button>
            </div>
            {priorityTasks.length === 0 ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Día despejado.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => openQuickCapture("task")}
                >
                  <Plus size={13} /> Tarea
                </button>
              </div>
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
                        {task.due_date && (
                          <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                            {formatHumanDate(task.due_date)}
                          </div>
                        )}
                      </div>
                    </div>
                    {task.priority !== "media" && (
                      <span
                        className={`me-badge ${
                          task.priority === "urgente"
                            ? "me-badge-danger"
                            : task.priority === "alta"
                              ? "me-badge-warning"
                              : ""
                        }`}
                      >
                        {task.priority}
                      </span>
                    )}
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
                <Wallet size={17} style={{ color: "var(--positive)" }} />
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
                <div className="me-kpi-label">Balance real del mes</div>
                <div
                  className="me-kpi-value tabular"
                  style={{
                    fontSize: "1.85rem",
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
                  <div className="me-kpi-label" style={{ marginBottom: 3 }}>Ingresos</div>
                  <div
                    className="tabular"
                    style={{ fontWeight: 700, fontSize: "1.08rem", color: "var(--positive)" }}
                  >
                    {formatCurrency(monthFinance.realIncome, currency)}
                  </div>
                </div>
                <div style={{ borderLeft: "0.5px solid var(--divider)", paddingLeft: 14 }}>
                  <div className="me-kpi-label" style={{ marginBottom: 3 }}>Gastos</div>
                  <div
                    className="tabular"
                    style={{ fontWeight: 700, fontSize: "1.08rem", color: "var(--danger)" }}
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
                  paddingTop: 8,
                  borderTop: "0.5px solid var(--divider)",
                }}
              >
                <span>Suscripciones (equiv./mes)</span>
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
                <CheckSquare size={17} style={{ color: "var(--ink-secondary)" }} />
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
                <FolderKanban size={17} style={{ color: "var(--accent)" }} />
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Sin proyectos activos.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => onNavigate("proyectos", "proyectos")}
                >
                  <Plus size={13} /> Crear
                </button>
              </div>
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
                <CalendarClock size={17} style={{ color: "var(--warning)" }} />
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Sin renovaciones en 30 días.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => onNavigate("finanzas", "suscripciones")}
                >
                  <Plus size={13} /> Suscripción
                </button>
              </div>
            ) : (
              <div className="me-list">
                {renewalsToDisplay.map((sub) => {
                  const isOverdue = sub.next_renewal_date < todayIso;
                  return (
                    <div key={sub.id} className="me-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 500, fontSize: "var(--text-base)" }}>
                          {sub.name}
                        </div>
                        <div
                          style={{
                            fontSize: "var(--text-xs)",
                            color: isOverdue ? "var(--danger)" : "var(--ink-tertiary)",
                          }}
                        >
                          {isOverdue ? "Vencida · " : ""}
                          {formatHumanDate(sub.next_renewal_date)}
                        </div>
                      </div>
                      <strong className="tabular" style={{ fontSize: "var(--text-sm)", flexShrink: 0 }}>
                        {formatCurrency(sub.price, sub.currency)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );

      case "goals":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Target size={17} style={{ color: "var(--positive)" }} />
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Sin objetivos activos.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => onNavigate("proyectos", "objetivos")}
                >
                  <Plus size={13} /> Objetivo
                </button>
              </div>
            ) : (
              <div className="me-list">
                {activeGoals.map((goal) => {
                  const progress = computeGoalProgress(
                    goal,
                    milestones,
                    tasks,
                    projects,
                    goalProjects,
                  );
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      className="me-row"
                      onClick={() => onNavigate("proyectos", "objetivos")}
                      style={{ width: "100%", textAlign: "left", flexDirection: "column", alignItems: "stretch", gap: 7 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontWeight: 500, fontSize: "var(--text-base)", minWidth: 0 }}>
                          {goal.title}
                        </span>
                        <span className="me-badge me-badge-positive tabular" style={{ flexShrink: 0 }}>
                          {progress.percent}%
                        </span>
                      </div>
                      <div className="me-progress-track">
                        <div
                          className="me-progress-fill"
                          style={{ width: `${progress.percent}%`, background: "var(--positive)" }}
                        />
                      </div>
                    </button>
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
                <Lightbulb size={17} style={{ color: "var(--warning)" }} />
                Ideas recientes
              </h2>
              <button
                type="button"
                className="me-btn me-btn-ghost me-btn-sm"
                onClick={() => onNavigate("ideas")}
              >
                Ideas <ArrowUpRight size={14} />
              </button>
            </div>
            {recentIdeas.length === 0 ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Sin ideas recientes.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => openQuickCapture("idea")}
                >
                  <Plus size={13} /> Idea
                </button>
              </div>
            ) : (
              <div className="me-list">
                {recentIdeas.map((idea) => (
                  <button
                    key={idea.id}
                    type="button"
                    className="me-row"
                    onClick={() => onNavigate("ideas")}
                    style={{ width: "100%", textAlign: "left" }}
                  >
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
                        {idea.title}
                      </div>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                        {idea.category}
                      </div>
                    </div>
                    <span className="me-badge" style={{ flexShrink: 0 }}>
                      {IDEA_STATUS_LABELS[idea.status]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );

      case "activity":
        return (
          <section key={id} className="glass-surface me-card">
            <div className="me-card-header">
              <h2 className="me-card-title">
                <Activity size={17} style={{ color: "var(--accent)" }} />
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
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                  Sin actividad registrada.
                </p>
                <button
                  type="button"
                  className="me-btn me-btn-glass me-btn-sm"
                  onClick={() => openQuickCapture("note")}
                >
                  <Plus size={13} /> Nota
                </button>
              </div>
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

  const quickTitleByKind: Record<Exclude<QuickCaptureKind, null>, string> = {
    idea: "Nueva idea rápida",
    task: "Nueva tarea",
    transaction: "Nuevo movimiento",
    note: "Nueva nota diaria",
  };

  const quickCategories =
    qTxType === "income" ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;

  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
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

      {/* Instant In-Place Quick Capture Dock (1 tap -> capture without losing context) */}
      <div className="glass-surface me-quick-strip" role="group" aria-label="Captura rápida">
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => openQuickCapture("idea")}
        >
          <Lightbulb size={17} style={{ color: "var(--warning)" }} />
          <span>Idea</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => openQuickCapture("task")}
        >
          <CheckSquare size={17} style={{ color: "var(--accent)" }} />
          <span>Tarea</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => openQuickCapture("transaction")}
        >
          <Wallet size={17} style={{ color: "var(--positive)" }} />
          <span>Movimiento</span>
        </button>
        <button
          type="button"
          className="me-quick-tile"
          onClick={() => openQuickCapture("note")}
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

      {/* In-Place Quick Capture Modal */}
      <GlassModal
        open={quickKind !== null}
        title={quickKind ? quickTitleByKind[quickKind] : ""}
        onClose={() => setQuickKind(null)}
        footer={
          <>
            <button
              type="button"
              className="me-btn me-btn-glass"
              onClick={() => setQuickKind(null)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="me-quick-capture-form"
              className="me-btn me-btn-primary"
              disabled={quickSaving || !qTitle.trim() || (quickKind === "transaction" && !qAmount.trim())}
            >
              {quickSaving ? "Guardando…" : "Guardar"}
            </button>
          </>
        }
      >
        <form
          id="me-quick-capture-form"
          onSubmit={handleQuickSave}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          {quickKind === "transaction" && (
            <>
              <div className="glass-segmented" style={{ alignSelf: "flex-start" }}>
                <button
                  type="button"
                  className="glass-segmented-btn"
                  data-active={qTxType === "expense"}
                  onClick={() => {
                    setQTxType("expense");
                    setQCategory("Alimentación");
                  }}
                >
                  Gasto
                </button>
                <button
                  type="button"
                  className="glass-segmented-btn"
                  data-active={qTxType === "income"}
                  onClick={() => {
                    setQTxType("income");
                    setQCategory("Nómina");
                  }}
                >
                  Ingreso
                </button>
              </div>
              <div className="me-grid-2">
                <label className="me-field">
                  <span className="me-label">Importe ({currency})</span>
                  <input
                    className="me-input tabular"
                    type="text"
                    inputMode="decimal"
                    required
                    autoFocus
                    value={qAmount}
                    onChange={(e) => setQAmount(e.target.value)}
                    placeholder="0,00"
                  />
                </label>
                <label className="me-field">
                  <span className="me-label">Categoría</span>
                  <select
                    className="me-select"
                    value={qCategory}
                    onChange={(e) => setQCategory(e.target.value)}
                  >
                    {quickCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}

          <label className="me-field">
            <span className="me-label">
              {quickKind === "transaction" ? "Concepto" : "Título"}
            </span>
            <input
              className="me-input"
              type="text"
              required
              autoFocus={quickKind !== "transaction"}
              value={qTitle}
              onChange={(e) => setQTitle(e.target.value)}
              placeholder={
                quickKind === "idea"
                  ? "¿Qué tienes en mente?"
                  : quickKind === "task"
                    ? "¿Qué necesitas hacer?"
                    : quickKind === "transaction"
                      ? "Ej. Compra supermercado"
                      : "¿Qué quieres recordar hoy?"
              }
            />
          </label>

          {quickKind === "task" && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <label className="me-field" style={{ flex: "1 1 160px" }}>
                <span className="me-label">Fecha</span>
                <input
                  className="me-input"
                  type="date"
                  value={qDueDate}
                  onChange={(e) => setQDueDate(e.target.value)}
                />
              </label>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: "var(--text-sm)",
                  marginTop: 18,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={qTodayPriority}
                  onChange={(e) => setQTodayPriority(e.target.checked)}
                />
                Prioridad de hoy
              </label>
            </div>
          )}

          {(quickKind === "idea" || quickKind === "note") && (
            <label className="me-field">
              <span className="me-label">Detalles (opcional)</span>
              <textarea
                className="me-textarea"
                rows={3}
                value={qNote}
                onChange={(e) => setQNote(e.target.value)}
                placeholder="Añade contexto si lo necesitas…"
              />
            </label>
          )}
        </form>
      </GlassModal>

      {/* Dashboard Customizer Sheet */}
      <GlassModal
        open={customizeOpen}
        title="Personalizar Inicio"
        subtitle="Elige qué módulos ves y en qué orden."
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
              Guardar
            </button>
          </>
        }
      >
        <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
          <button
            type="button"
            className="me-btn me-btn-glass me-btn-sm"
            onClick={() => applyPreset("essential")}
          >
            Vista esencial (4)
          </button>
          <button
            type="button"
            className="me-btn me-btn-glass me-btn-sm"
            onClick={() => applyPreset("full")}
          >
            Vista completa (8)
          </button>
        </div>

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
