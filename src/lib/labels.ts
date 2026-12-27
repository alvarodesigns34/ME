import type {
  ActivityEntryType,
  BillingFrequency,
  CoverStyle,
  DashboardModuleId,
  GoalStatus,
  IdeaStatus,
  Priority,
  ProjectStatus,
  SubscriptionStatus,
  TaskRecurrence,
  TransactionPeriodicity,
} from "../types/domain";

export const PRIORITY_LABELS: Record<Priority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  urgente: "Urgente",
};

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  nueva: "Nueva",
  explorando: "Explorando",
  en_desarrollo: "En desarrollo",
  convertida: "Convertida en proyecto",
  completada: "Completada",
  descartada: "Descartada",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  activo: "Activo",
  pausado: "Pausado",
  completado: "Completado",
  archivado: "Archivado",
};

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  activo: "Activo",
  pausado: "Pausado",
  completado: "Completado",
  archivado: "Archivado",
};

export const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  ninguna: "Sin repetición",
  diaria: "Diaria",
  semanal: "Semanal",
  mensual: "Mensual",
  anual: "Anual",
};

export const PERIODICITY_LABELS: Record<TransactionPeriodicity, string> = {
  unico: "Único",
  semanal: "Semanal",
  quincenal: "Quincenal",
  mensual: "Mensual",
  trimestral: "Trimestral",
  anual: "Anual",
};

export const BILLING_FREQUENCY_LABELS: Record<BillingFrequency, string> = {
  semanal: "Semanal",
  mensual: "Mensual",
  trimestral: "Trimestral",
  anual: "Anual",
  personalizada: "Personalizada",
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  activa: "Activa",
  pausada: "Pausada",
  cancelada: "Cancelada",
};

export const ACTIVITY_TYPE_LABELS: Record<ActivityEntryType, string> = {
  nota_diaria: "Nota diaria",
  reflexion: "Reflexión",
  logro: "Logro",
  tarea_completada: "Tarea completada",
  hito_proyecto: "Hito de proyecto",
  decision: "Decisión",
  aprendizaje: "Aprendizaje",
  experimento: "Experimento",
};

export const DASHBOARD_MODULE_LABELS: Record<DashboardModuleId, string> = {
  priorities: "Prioridades del día",
  finance: "Balance financiero mensual",
  tasks: "Tareas pendientes",
  projects: "Proyectos activos",
  subscriptions: "Próximas renovaciones",
  goals: "Objetivos importantes",
  ideas: "Ideas recientes",
  activity: "Actividad reciente",
};

export const COVER_STYLES: Array<{ value: CoverStyle; label: string }> = [
  { value: "ocean", label: "Océano" },
  { value: "graphite", label: "Grafito" },
  { value: "sage", label: "Salvia" },
  { value: "sand", label: "Arena" },
  { value: "dusk", label: "Crepúsculo" },
  { value: "frost", label: "Escarcha" },
];

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Vivienda",
  "Alimentación",
  "Transporte",
  "Suscripciones",
  "Salud",
  "Ocio",
  "Educación",
  "Tecnología",
  "Otros",
];

export const DEFAULT_INCOME_CATEGORIES = [
  "Nómina",
  "Freelance",
  "Proyectos",
  "Inversiones",
  "Reembolsos",
  "Otros",
];

export const DEFAULT_SUBSCRIPTION_CATEGORIES = [
  "Software",
  "IA y Productividad",
  "Nube y Hosting",
  "Entretenimiento",
  "Salud y Deporte",
  "Noticias y Lectura",
  "Otros",
];

export const DEFAULT_IDEA_CATEGORIES = [
  "Producto",
  "Personal",
  "Creatividad",
  "Negocio",
  "Tecnología",
  "Aprendizaje",
  "General",
];
