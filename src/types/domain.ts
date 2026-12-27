export type CurrencyCode = "EUR" | "USD" | "GBP";
export type ThemePreference = "system" | "light" | "dark";
export type Priority = "baja" | "media" | "alta" | "urgente";

export type IdeaStatus =
  | "nueva"
  | "explorando"
  | "en_desarrollo"
  | "convertida"
  | "completada"
  | "descartada";

export type ProjectStatus = "activo" | "pausado" | "completado" | "archivado";
export type CoverStyle = "ocean" | "graphite" | "sage" | "sand" | "dusk" | "frost";
export type GoalStatus = "activo" | "pausado" | "completado" | "archivado";
export type TaskRecurrence = "ninguna" | "diaria" | "semanal" | "mensual" | "anual";
export type TransactionType = "income" | "expense";
export type TransactionPeriodicity =
  | "unico"
  | "semanal"
  | "quincenal"
  | "mensual"
  | "trimestral"
  | "anual";

export type BillingFrequency =
  | "semanal"
  | "mensual"
  | "trimestral"
  | "anual"
  | "personalizada";

export type CustomIntervalUnit = "dias" | "semanas" | "meses" | "anos";
export type SubscriptionStatus = "activa" | "pausada" | "cancelada";

export type ActivityEntryType =
  | "nota_diaria"
  | "reflexion"
  | "logro"
  | "tarea_completada"
  | "hito_proyecto"
  | "decision"
  | "aprendizaje"
  | "experimento";

export type CategoryScope =
  | "idea"
  | "project"
  | "task"
  | "goal"
  | "income"
  | "expense"
  | "subscription";

export type DashboardModuleId =
  | "priorities"
  | "finance"
  | "tasks"
  | "projects"
  | "subscriptions"
  | "goals"
  | "ideas"
  | "activity";

export interface DashboardModuleConfig {
  id: DashboardModuleId;
  visible: boolean;
  order: number;
}

export interface DashboardConfig {
  modules: DashboardModuleConfig[];
}

export interface Profile {
  id: string;
  display_name: string;
  preferred_currency: CurrencyCode;
  theme_preference: ThemePreference;
  dashboard_config: DashboardConfig;
  is_authorized?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  scope: CategoryScope;
  color: string;
  icon: string;
  created_at: string;
}

export interface Idea {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  priority: Priority;
  idea_date: string;
  status: IdeaStatus;
  is_archived: boolean;
  converted_project_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string;
  cover_style: CoverStyle;
  cover_image_url: string | null;
  status: ProjectStatus;
  start_date: string | null;
  target_date: string | null;
  notes: string;
  source_idea_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  target_date: string | null;
  status: GoalStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoalProjectLink {
  goal_id: string;
  project_id: string;
  user_id: string;
}

export interface Milestone {
  id: string;
  user_id: string;
  title: string;
  description: string;
  due_date: string | null;
  is_completed: boolean;
  completed_at: string | null;
  project_id: string | null;
  goal_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string;
  due_date: string | null;
  priority: Priority;
  category: string;
  project_id: string | null;
  goal_id: string | null;
  is_completed: boolean;
  completed_at: string | null;
  recurrence: TaskRecurrence;
  is_today_priority: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  currency: CurrencyCode;
  description: string;
  category: string;
  transaction_date: string;
  periodicity: TransactionPeriodicity;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  name: string;
  description: string;
  price: number;
  currency: CurrencyCode;
  billing_frequency: BillingFrequency;
  custom_interval_value: number | null;
  custom_interval_unit: CustomIntervalUnit | null;
  next_renewal_date: string;
  category: string;
  status: SubscriptionStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityEntry {
  id: string;
  user_id: string;
  entry_type: ActivityEntryType;
  title: string;
  content: string;
  entry_date: string;
  tags: string[];
  project_id: string | null;
  task_id: string | null;
  goal_id: string | null;
  idea_id: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface PendingAIAction {
  type:
    | "create_idea"
    | "convert_idea_to_project"
    | "create_project"
    | "update_project_status"
    | "create_task"
    | "complete_task"
    | "create_goal"
    | "create_milestone"
    | "complete_milestone"
    | "create_transaction"
    | "create_subscription"
    | "update_subscription_status"
    | "create_activity";
  summary: string;
  payload: Record<string, unknown>;
}

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  pending_action?: PendingAIAction | null;
  action_status?: "pending" | "confirmed" | "cancelled" | "failed" | null;
  model?: string | null;
  created_at: string;
}

export type NavSection = "inicio" | "ideas" | "proyectos" | "finanzas" | "actividad";

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  modules: [
    { id: "priorities", visible: true, order: 0 },
    { id: "finance", visible: true, order: 1 },
    { id: "projects", visible: true, order: 2 },
    { id: "subscriptions", visible: true, order: 3 },
    { id: "tasks", visible: false, order: 4 },
    { id: "goals", visible: false, order: 5 },
    { id: "ideas", visible: false, order: 6 },
    { id: "activity", visible: false, order: 7 },
  ],
};
