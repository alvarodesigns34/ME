import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { extractEdgeError } from "../lib/edgeErrors";
import { addRecurrenceDate, getTodayIso } from "../lib/format";
import { advanceSubscriptionRenewalDate, roundMoney } from "../lib/finance";
import { useTheme } from "./ThemeContext";
import { useToast } from "./ToastContext";
import {
  DEFAULT_DASHBOARD_CONFIG,
  type ActivityEntry,
  type Category,
  type CoverStyle,
  type DashboardConfig,
  type Goal,
  type GoalProjectLink,
  type Idea,
  type Milestone,
  type Profile,
  type Project,
  type Subscription,
  type Task,
  type Transaction,
} from "../types/domain";

export type AuthGateStatus = "checking" | "authorized" | "unauthorized" | "error";

interface LocalStoreShape {
  profile: Profile;
  categories: Category[];
  ideas: Idea[];
  projects: Project[];
  goals: Goal[];
  goalProjects: GoalProjectLink[];
  milestones: Milestone[];
  tasks: Task[];
  transactions: Transaction[];
  subscriptions: Subscription[];
  activities: ActivityEntry[];
}

const LOCAL_STORAGE_KEY = "me:local-preview-data:v1";
const LOCAL_USER_ID = "00000000-0000-0000-0000-000000000000";

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyLocalStore(): LocalStoreShape {
  const now = new Date().toISOString();
  return {
    profile: {
      id: LOCAL_USER_ID,
      display_name: "",
      preferred_currency: "EUR",
      theme_preference: "system",
      dashboard_config: DEFAULT_DASHBOARD_CONFIG,
      created_at: now,
      updated_at: now,
    },
    categories: [],
    ideas: [],
    projects: [],
    goals: [],
    goalProjects: [],
    milestones: [],
    tasks: [],
    transactions: [],
    subscriptions: [],
    activities: [],
  };
}

function loadLocalStore(): LocalStoreShape {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createEmptyLocalStore();
    const parsed = JSON.parse(raw) as Partial<LocalStoreShape>;
    return {
      ...createEmptyLocalStore(),
      ...parsed,
    };
  } catch {
    return createEmptyLocalStore();
  }
}

export interface MeDataContextValue {
  // Auth & Connection
  isCloudConfigured: boolean;
  isLocalPreview: boolean;
  isAuthorized: boolean;
  authGateStatus: AuthGateStatus;
  authLoading: boolean;
  dataLoading: boolean;
  isOnline: boolean;
  session: Session | null;
  user: User | null;
  verifyAccessKey: (
    accessKey: string,
  ) => Promise<{ ok: boolean; error?: string; locked?: boolean }>;
  authorizeAccount: (
    accessKey: string,
  ) => Promise<{ ok: boolean; error?: string; locked?: boolean }>;
  signIn: (
    email: string,
    password: string,
    accessKey?: string,
  ) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    accessKey?: string,
  ) => Promise<{ error: string | null; needsConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  enterLocalPreview: () => void;
  exitLocalPreview: () => void;
  refreshAll: () => Promise<void>;
  exportUserDataJson: () => void;

  // Domain State
  profile: Profile | null;
  categories: Category[];
  ideas: Idea[];
  projects: Project[];
  goals: Goal[];
  goalProjects: GoalProjectLink[];
  milestones: Milestone[];
  tasks: Task[];
  transactions: Transaction[];
  subscriptions: Subscription[];
  activities: ActivityEntry[];

  // Profile & Categories
  updateProfile: (
    patch: Partial<Pick<Profile, "display_name" | "preferred_currency" | "theme_preference" | "dashboard_config">>,
    options?: { silent?: boolean },
  ) => Promise<boolean>;
  updateDashboardConfig: (config: DashboardConfig) => Promise<boolean>;
  createCategory: (
    input: Pick<Category, "name" | "scope" | "color" | "icon">,
  ) => Promise<Category | null>;
  deleteCategory: (id: string) => Promise<void>;

  // Ideas
  createIdea: (
    input: Partial<Omit<Idea, "id" | "user_id" | "created_at" | "updated_at">> & { title: string },
  ) => Promise<Idea | null>;
  updateIdea: (id: string, patch: Partial<Idea>) => Promise<boolean>;
  deleteIdea: (id: string) => Promise<void>;
  convertIdeaToProject: (idea: Idea, coverStyle?: CoverStyle) => Promise<Project | null>;

  // Projects
  createProject: (
    input: Partial<Omit<Project, "id" | "user_id" | "created_at" | "updated_at">> & { name: string },
  ) => Promise<Project | null>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<boolean>;
  deleteProject: (id: string) => Promise<void>;

  // Goals
  createGoal: (
    input: Partial<Omit<Goal, "id" | "user_id" | "created_at" | "updated_at">> & { title: string },
  ) => Promise<Goal | null>;
  updateGoal: (id: string, patch: Partial<Goal>) => Promise<boolean>;
  deleteGoal: (id: string) => Promise<void>;
  toggleGoalProjectLink: (goalId: string, projectId: string) => Promise<void>;

  // Milestones
  createMilestone: (
    input: Partial<Omit<Milestone, "id" | "user_id" | "created_at" | "updated_at">> & { title: string },
  ) => Promise<Milestone | null>;
  toggleMilestone: (milestone: Milestone) => Promise<void>;
  deleteMilestone: (id: string) => Promise<void>;

  // Tasks
  createTask: (
    input: Partial<Omit<Task, "id" | "user_id" | "created_at" | "updated_at">> & { title: string },
    options?: { silent?: boolean },
  ) => Promise<Task | null>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<boolean>;
  toggleTaskComplete: (task: Task) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  // Finance: Transactions & Subscriptions
  createTransaction: (
    input: Omit<Transaction, "id" | "user_id" | "created_at" | "updated_at">,
    options?: { silent?: boolean },
  ) => Promise<Transaction | null>;
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<void>;

  createSubscription: (
    input: Omit<Subscription, "id" | "user_id" | "created_at" | "updated_at">,
  ) => Promise<Subscription | null>;
  updateSubscription: (
    id: string,
    patch: Partial<Subscription>,
    options?: { silent?: boolean },
  ) => Promise<boolean>;
  deleteSubscription: (id: string) => Promise<void>;
  recordSubscriptionPayment: (sub: Subscription) => Promise<void>;

  // Activity & Attachments
  createActivity: (
    input: Partial<Omit<ActivityEntry, "id" | "user_id" | "created_at" | "updated_at">> & {
      title: string;
    },
    file?: File | null,
  ) => Promise<ActivityEntry | null>;
  updateActivity: (id: string, patch: Partial<ActivityEntry>) => Promise<boolean>;
  deleteActivity: (id: string) => Promise<void>;
  getAttachmentUrl: (path: string) => Promise<string | null>;
}

const MeDataContext = createContext<MeDataContextValue | null>(null);

export function MeDataProvider({ children }: { children: ReactNode }) {
  const { setPreference } = useTheme();
  const { showToast } = useToast();

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [authGateStatus, setAuthGateStatus] = useState<AuthGateStatus>("checking");
  const [isLocalPreview, setIsLocalPreview] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  const [profile, setProfile] = useState<Profile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalProjects, setGoalProjects] = useState<GoalProjectLink[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);

  const user = session?.user ?? null;
  const userId = user?.id ?? null;
  const isAuthorized = authGateStatus === "authorized";

  const refreshSeqRef = useRef(0);
  const loadedUserIdRef = useRef<string | null>(null);
  const inFlightTaskToggleRef = useRef<Set<string>>(new Set());
  const inFlightSubPaymentRef = useRef<Set<string>>(new Set());

  // Network online/offline awareness
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Persist local preview store when in unconfigured local mode
  const persistLocal = useCallback(
    (next: Partial<LocalStoreShape>) => {
      if (!isLocalPreview) return;
      const current = loadLocalStore();
      const merged = { ...current, ...next };
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota
      }
    },
    [isLocalPreview],
  );

  // Supabase Auth subscription
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load all user records from Supabase (RLS + is_authorized enforced)
  // Keyed off primitive `userId` so background JWT refreshes never unmount views or clear forms.
  const refreshAll = useCallback(async () => {
    const seq = ++refreshSeqRef.current;

    if (isLocalPreview) {
      const local = loadLocalStore();
      setAuthGateStatus("authorized");
      setProfile(local.profile);
      setCategories(local.categories);
      setIdeas(local.ideas);
      setProjects(local.projects);
      setGoals(local.goals);
      setGoalProjects(local.goalProjects);
      setMilestones(local.milestones);
      setTasks(local.tasks);
      setTransactions(local.transactions);
      setSubscriptions(local.subscriptions);
      setActivities(local.activities);
      loadedUserIdRef.current = LOCAL_USER_ID;
      return;
    }

    if (!supabase || !userId) return;

    const isInitialForUser = loadedUserIdRef.current !== userId;
    if (isInitialForUser) {
      setDataLoading(true);
      setAuthGateStatus("checking");
    }

    try {
      // Check server-enforced owner authorization first
      const { data: profileData, error: profileErr } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (seq !== refreshSeqRef.current) return;

      if (profileErr) {
        if (isInitialForUser) setAuthGateStatus("error");
        showToast("No se pudo comprobar tu perfil en Supabase. Comprueba la conexión.", "error");
        return;
      }

      const p = profileData as Profile | null;
      if (p) {
        setProfile(p);
        if (p.theme_preference) setPreference(p.theme_preference);
      }

      if (!p || p.is_authorized !== true) {
        setAuthGateStatus("unauthorized");
        loadedUserIdRef.current = null;
        setCategories([]);
        setIdeas([]);
        setProjects([]);
        setGoals([]);
        setGoalProjects([]);
        setMilestones([]);
        setTasks([]);
        setTransactions([]);
        setSubscriptions([]);
        setActivities([]);
        return;
      }

      const [
        categoriesRes,
        ideasRes,
        projectsRes,
        goalsRes,
        goalProjectsRes,
        milestonesRes,
        tasksRes,
        transactionsRes,
        subscriptionsRes,
        activitiesRes,
      ] = await Promise.all([
        supabase.from("categories").select("*").order("name", { ascending: true }),
        supabase.from("ideas").select("*").order("created_at", { ascending: false }),
        supabase.from("projects").select("*").order("updated_at", { ascending: false }),
        supabase.from("goals").select("*").order("created_at", { ascending: false }),
        supabase.from("goal_projects").select("*"),
        supabase.from("milestones").select("*").order("sort_order", { ascending: true }),
        supabase.from("tasks").select("*").order("created_at", { ascending: false }),
        supabase
          .from("transactions")
          .select("*")
          .order("transaction_date", { ascending: false }),
        supabase
          .from("subscriptions")
          .select("*")
          .order("next_renewal_date", { ascending: true }),
        supabase
          .from("activity_entries")
          .select("*")
          .order("entry_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);

      if (seq !== refreshSeqRef.current) return;

      setCategories((categoriesRes.data ?? []) as Category[]);
      setIdeas((ideasRes.data ?? []) as Idea[]);
      setProjects((projectsRes.data ?? []) as Project[]);
      setGoals((goalsRes.data ?? []) as Goal[]);
      setGoalProjects((goalProjectsRes.data ?? []) as GoalProjectLink[]);
      setMilestones((milestonesRes.data ?? []) as Milestone[]);
      setTasks((tasksRes.data ?? []) as Task[]);
      setTransactions(
        ((transactionsRes.data ?? []) as Transaction[]).map((t) => ({
          ...t,
          amount: Number(t.amount),
        })),
      );
      setSubscriptions(
        ((subscriptionsRes.data ?? []) as Subscription[]).map((s) => ({
          ...s,
          price: Number(s.price),
        })),
      );
      setActivities((activitiesRes.data ?? []) as ActivityEntry[]);
      loadedUserIdRef.current = userId;
      setAuthGateStatus("authorized");
    } catch {
      if (seq !== refreshSeqRef.current) return;
      if (isInitialForUser) setAuthGateStatus("error");
      showToast("Error al sincronizar tus datos con Supabase.", "error");
    } finally {
      if (seq === refreshSeqRef.current) {
        setDataLoading(false);
      }
    }
  }, [isLocalPreview, setPreference, showToast, userId]);

  useEffect(() => {
    if (isLocalPreview || userId) {
      refreshAll();
    } else {
      refreshSeqRef.current += 1;
      loadedUserIdRef.current = null;
      setAuthGateStatus("unauthorized");
      setDataLoading(false);
      setProfile(null);
      setCategories([]);
      setIdeas([]);
      setProjects([]);
      setGoals([]);
      setGoalProjects([]);
      setMilestones([]);
      setTasks([]);
      setTransactions([]);
      setSubscriptions([]);
      setActivities([]);
    }
  }, [isLocalPreview, refreshAll, userId]);

  // Zero-trust access key gate verification (bcrypt + hashed-IP lockout on Edge Function)
  const verifyAccessKey = useCallback(async (accessKey: string) => {
    if (!supabase) return { ok: false, error: "Supabase no está configurado." };
    try {
      const { data, error } = await supabase.functions.invoke("me-gate", {
        body: { mode: "verify", access_key: accessKey },
      });
      if (data?.ok === true) return { ok: true };
      const parsed = await extractEdgeError(
        error,
        data,
        "Clave de acceso incorrecta.",
      );
      return {
        ok: false,
        error: parsed.message,
        locked: Boolean(parsed.locked || parsed.status === 429),
      };
    } catch {
      return { ok: false, error: "No se pudo verificar la clave en el servidor." };
    }
  }, []);

  const authorizeAccount = useCallback(
    async (accessKey: string) => {
      if (!supabase) return { ok: false, error: "Supabase no está configurado." };
      try {
        const { data, error } = await supabase.functions.invoke("me-gate", {
          body: { mode: "authorize", access_key: accessKey },
        });
        if (data?.ok === true && data?.authorized === true) {
          await refreshAll();
          showToast("Acceso autorizado correctamente.", "success");
          return { ok: true };
        }
        const parsed = await extractEdgeError(
          error,
          data,
          "No se pudo autorizar la cuenta.",
        );
        return {
          ok: false,
          error: parsed.message,
          locked: Boolean(parsed.locked || parsed.status === 429),
        };
      } catch {
        return { ok: false, error: "Error al autorizar la cuenta en el servidor." };
      }
    },
    [refreshAll, showToast],
  );

  // Auth methods (optionally authorize immediately with the unlocked access key)
  const signIn = useCallback(
    async (email: string, password: string, accessKey?: string) => {
      if (!supabase) return { error: "Supabase no está configurado." };
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message };

      if (accessKey && accessKey.trim()) {
        const { data: gateData, error: gateErr } = await supabase.functions.invoke(
          "me-gate",
          {
            body: { mode: "authorize", access_key: accessKey.trim() },
          },
        );
        if (!gateData?.ok || !gateData?.authorized) {
          const parsed = await extractEdgeError(
            gateErr,
            gateData,
            "No se pudo autorizar esta cuenta con la clave privada.",
          );
          return { error: parsed.message };
        }
        await refreshAll();
      }
      return { error: null };
    },
    [refreshAll],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      accessKey?: string,
    ) => {
      if (!supabase) return { error: "Supabase no está configurado." };
      const emailRedirectTo =
        typeof window !== "undefined"
          ? new URL(import.meta.env.BASE_URL, window.location.origin).toString()
          : undefined;
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo,
          data: { display_name: displayName.trim() },
        },
      });
      if (error) return { error: error.message };

      if (data.session && accessKey && accessKey.trim()) {
        const { data: gateData, error: gateErr } = await supabase.functions.invoke(
          "me-gate",
          {
            body: { mode: "authorize", access_key: accessKey.trim() },
          },
        );
        if (!gateData?.ok || !gateData?.authorized) {
          const parsed = await extractEdgeError(
            gateErr,
            gateData,
            "Cuenta creada, pero no se pudo autorizar con la clave privada.",
          );
          return { error: parsed.message };
        }
        await refreshAll();
      }

      return {
        error: null,
        needsConfirmation: !data.session,
      };
    },
    [refreshAll],
  );

  const signOut = useCallback(async () => {
    if (isLocalPreview) {
      setIsLocalPreview(false);
      return;
    }
    if (!supabase) return;
    await supabase.auth.signOut();
    showToast("Sesión cerrada.", "info");
  }, [isLocalPreview, showToast]);

  const enterLocalPreview = useCallback(() => {
    setIsLocalPreview(true);
  }, []);

  const exitLocalPreview = useCallback(() => {
    setIsLocalPreview(false);
  }, []);

  const currentUserId = isLocalPreview ? LOCAL_USER_ID : (userId ?? "");

  // Helper to log automatic activity entries cleanly
  const logAutoActivity = useCallback(
    async (payload: {
      entry_type: ActivityEntry["entry_type"];
      title: string;
      content?: string;
      project_id?: string | null;
      task_id?: string | null;
      goal_id?: string | null;
      idea_id?: string | null;
    }) => {
      const now = new Date().toISOString();
      const entryDate = getTodayIso();

      if (isLocalPreview) {
        const item: ActivityEntry = {
          id: newId(),
          user_id: LOCAL_USER_ID,
          entry_type: payload.entry_type,
          title: payload.title,
          content: payload.content ?? "",
          entry_date: entryDate,
          tags: [],
          project_id: payload.project_id ?? null,
          task_id: payload.task_id ?? null,
          goal_id: payload.goal_id ?? null,
          idea_id: payload.idea_id ?? null,
          attachment_path: null,
          attachment_name: null,
          created_at: now,
          updated_at: now,
        };
        setActivities((prev) => {
          const next = [item, ...prev];
          persistLocal({ activities: next });
          return next;
        });
        return;
      }

      if (!supabase || !userId) return;
      const { data } = await supabase
        .from("activity_entries")
        .insert({
          user_id: userId,
          entry_type: payload.entry_type,
          title: payload.title,
          content: payload.content ?? "",
          entry_date: entryDate,
          project_id: payload.project_id ?? null,
          task_id: payload.task_id ?? null,
          goal_id: payload.goal_id ?? null,
          idea_id: payload.idea_id ?? null,
        })
        .select()
        .single();
      if (data) setActivities((prev) => [data as ActivityEntry, ...prev]);
    },
    [isLocalPreview, persistLocal, userId],
  );

  // ---------------- PROFILE & CATEGORIES ----------------

  const updateProfile = useCallback<MeDataContextValue["updateProfile"]>(
    async (patch, options) => {
      if (patch.theme_preference) setPreference(patch.theme_preference);
      if (isLocalPreview) {
        setProfile((prev) => {
          if (!prev) return prev;
          const next = { ...prev, ...patch, updated_at: new Date().toISOString() };
          persistLocal({ profile: next });
          return next;
        });
        if (!options?.silent) showToast("Preferencias actualizadas.", "success");
        return true;
      }
      if (!supabase || !userId) return false;
      const { data, error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", userId)
        .select()
        .single();
      if (error) {
        showToast("No se pudieron guardar los cambios del perfil.", "error");
        return false;
      }
      setProfile(data as Profile);
      if (!options?.silent) showToast("Preferencias guardadas.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, setPreference, showToast, userId],
  );

  const updateDashboardConfig = useCallback(
    async (config: DashboardConfig) => {
      return updateProfile({ dashboard_config: config });
    },
    [updateProfile],
  );

  const createCategory = useCallback<MeDataContextValue["createCategory"]>(
    async (input) => {
      const trimmed = input.name.trim();
      if (!trimmed) return null;
      if (isLocalPreview) {
        const item: Category = {
          id: newId(),
          user_id: LOCAL_USER_ID,
          name: trimmed,
          scope: input.scope,
          color: input.color,
          icon: input.icon,
          created_at: new Date().toISOString(),
        };
        setCategories((prev) => {
          const next = [...prev, item].sort((a, b) => a.name.localeCompare(b.name));
          persistLocal({ categories: next });
          return next;
        });
        showToast("Categoría creada.", "success");
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("categories")
        .insert({ ...input, name: trimmed, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("Esa categoría ya existe o no se pudo crear.", "error");
        return null;
      }
      const created = data as Category;
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      showToast("Categoría creada.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setCategories((prev) => {
          const next = prev.filter((c) => c.id !== id);
          persistLocal({ categories: next });
          return next;
        });
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar la categoría.", "error");
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== id));
    },
    [isLocalPreview, persistLocal, showToast],
  );

  // ---------------- IDEAS ----------------

  const createIdea = useCallback<MeDataContextValue["createIdea"]>(
    async (input) => {
      const title = input.title.trim();
      if (!title) return null;
      const now = new Date().toISOString();
      const base = {
        title,
        description: input.description?.trim() ?? "",
        category: input.category?.trim() || "General",
        tags: input.tags ?? [],
        priority: input.priority ?? "media",
        idea_date: input.idea_date ?? getTodayIso(),
        status: input.status ?? "nueva",
        is_archived: input.is_archived ?? false,
        converted_project_id: input.converted_project_id ?? null,
      };

      if (isLocalPreview) {
        const item: Idea = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setIdeas((prev) => {
          const next = [item, ...prev];
          persistLocal({ ideas: next });
          return next;
        });
        showToast("Idea guardada.", "success");
        return item;
      }

      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("ideas")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo guardar la idea.", "error");
        return null;
      }
      const created = data as Idea;
      setIdeas((prev) => [created, ...prev]);
      showToast("Idea guardada.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateIdea = useCallback<MeDataContextValue["updateIdea"]>(
    async (id, patch) => {
      if (isLocalPreview) {
        setIdeas((prev) => {
          const next = prev.map((i) =>
            i.id === id ? { ...i, ...patch, updated_at: new Date().toISOString() } : i,
          );
          persistLocal({ ideas: next });
          return next;
        });
        showToast("Idea actualizada.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("ideas")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar la idea.", "error");
        return false;
      }
      setIdeas((prev) => prev.map((i) => (i.id === id ? (data as Idea) : i)));
      showToast("Idea actualizada.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const deleteIdea = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setIdeas((prev) => {
          const next = prev.filter((i) => i.id !== id);
          persistLocal({ ideas: next });
          return next;
        });
        showToast("Idea eliminada.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("ideas").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar la idea.", "error");
        return;
      }
      setIdeas((prev) => prev.filter((i) => i.id !== id));
      showToast("Idea eliminada.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  // ---------------- PROJECTS ----------------

  const createProject = useCallback<MeDataContextValue["createProject"]>(
    async (input) => {
      const name = input.name.trim();
      if (!name) return null;
      const now = new Date().toISOString();
      const base = {
        name,
        description: input.description?.trim() ?? "",
        cover_style: input.cover_style ?? ("ocean" as CoverStyle),
        cover_image_url: input.cover_image_url ?? null,
        status: input.status ?? ("activo" as const),
        start_date: input.start_date ?? getTodayIso(),
        target_date: input.target_date ?? null,
        notes: input.notes ?? "",
        source_idea_id: input.source_idea_id ?? null,
      };

      if (isLocalPreview) {
        const item: Project = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setProjects((prev) => {
          const next = [item, ...prev];
          persistLocal({ projects: next });
          return next;
        });
        showToast("Proyecto creado.", "success");
        return item;
      }

      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("projects")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo crear el proyecto.", "error");
        return null;
      }
      const created = data as Project;
      setProjects((prev) => [created, ...prev]);
      showToast("Proyecto creado.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateProject = useCallback<MeDataContextValue["updateProject"]>(
    async (id, patch) => {
      const previous = projects.find((p) => p.id === id);
      if (isLocalPreview) {
        setProjects((prev) => {
          const next = prev.map((p) =>
            p.id === id ? { ...p, ...patch, updated_at: new Date().toISOString() } : p,
          );
          persistLocal({ projects: next });
          return next;
        });
        if (patch.status === "completado" && previous?.status !== "completado") {
          await logAutoActivity({
            entry_type: "logro",
            title: `Proyecto completado: ${patch.name ?? previous?.name ?? ""}`,
            project_id: id,
          });
        }
        showToast("Proyecto actualizado.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("projects")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar el proyecto.", "error");
        return false;
      }
      setProjects((prev) => prev.map((p) => (p.id === id ? (data as Project) : p)));
      if (patch.status === "completado" && previous?.status !== "completado") {
        await logAutoActivity({
          entry_type: "logro",
          title: `Proyecto completado: ${(data as Project).name}`,
          project_id: id,
        });
      }
      showToast("Proyecto actualizado.", "success");
      return true;
    },
    [isLocalPreview, logAutoActivity, persistLocal, projects, showToast],
  );

  const deleteProject = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setProjects((prev) => {
          const next = prev.filter((p) => p.id !== id);
          persistLocal({ projects: next });
          return next;
        });
        setMilestones((prev) => {
          const next = prev.filter((m) => m.project_id !== id);
          persistLocal({ milestones: next });
          return next;
        });
        setTasks((prev) => {
          const next = prev.map((t) => (t.project_id === id ? { ...t, project_id: null } : t));
          persistLocal({ tasks: next });
          return next;
        });
        setGoalProjects((prev) => {
          const next = prev.filter((gp) => gp.project_id !== id);
          persistLocal({ goalProjects: next });
          return next;
        });
        setIdeas((prev) => {
          const next = prev.map((i) =>
            i.converted_project_id === id ? { ...i, converted_project_id: null } : i,
          );
          persistLocal({ ideas: next });
          return next;
        });
        setActivities((prev) => {
          const next = prev.map((a) =>
            a.project_id === id ? { ...a, project_id: null } : a,
          );
          persistLocal({ activities: next });
          return next;
        });
        showToast("Proyecto eliminado.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar el proyecto.", "error");
        return;
      }
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setMilestones((prev) => prev.filter((m) => m.project_id !== id));
      setTasks((prev) => prev.map((t) => (t.project_id === id ? { ...t, project_id: null } : t)));
      setGoalProjects((prev) => prev.filter((gp) => gp.project_id !== id));
      setIdeas((prev) =>
        prev.map((i) =>
          i.converted_project_id === id ? { ...i, converted_project_id: null } : i,
        ),
      );
      setActivities((prev) =>
        prev.map((a) => (a.project_id === id ? { ...a, project_id: null } : a)),
      );
      showToast("Proyecto eliminado.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const convertIdeaToProject = useCallback<MeDataContextValue["convertIdeaToProject"]>(
    async (idea, coverStyle = "ocean") => {
      const originMeta = [
        `Convertido desde idea (${idea.category}, prioridad ${idea.priority}).`,
        idea.tags.length > 0 ? `Etiquetas originales: ${idea.tags.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const created = await createProject({
        name: idea.title,
        description: idea.description,
        cover_style: coverStyle,
        status: "activo",
        start_date: getTodayIso(),
        notes: originMeta,
        source_idea_id: idea.id,
      });

      if (!created) return null;

      await updateIdea(idea.id, {
        status: "convertida",
        converted_project_id: created.id,
      });

      await logAutoActivity({
        entry_type: "hito_proyecto",
        title: `Idea convertida en proyecto: ${created.name}`,
        content: idea.description || "Inicio de proyecto a partir de una idea guardada.",
        project_id: created.id,
        idea_id: idea.id,
      });

      return created;
    },
    [createProject, logAutoActivity, updateIdea],
  );

  // ---------------- GOALS ----------------

  const createGoal = useCallback<MeDataContextValue["createGoal"]>(
    async (input) => {
      const title = input.title.trim();
      if (!title) return null;
      const now = new Date().toISOString();
      const base = {
        title,
        description: input.description?.trim() ?? "",
        category: input.category?.trim() || "Personal",
        target_date: input.target_date ?? null,
        status: input.status ?? ("activo" as const),
        completed_at: null,
      };
      if (isLocalPreview) {
        const item: Goal = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setGoals((prev) => {
          const next = [item, ...prev];
          persistLocal({ goals: next });
          return next;
        });
        showToast("Objetivo creado.", "success");
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("goals")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo crear el objetivo.", "error");
        return null;
      }
      const created = data as Goal;
      setGoals((prev) => [created, ...prev]);
      showToast("Objetivo creado.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateGoal = useCallback<MeDataContextValue["updateGoal"]>(
    async (id, patch) => {
      const prevGoal = goals.find((g) => g.id === id);
      const nextCompletedAt =
        patch.status === "completado"
          ? (patch.completed_at ?? prevGoal?.completed_at ?? new Date().toISOString())
          : patch.status !== undefined
            ? null
            : patch.completed_at !== undefined
              ? patch.completed_at
              : prevGoal?.completed_at ?? null;
      const enrichedPatch: Partial<Goal> = {
        ...patch,
        completed_at: nextCompletedAt,
      };
      if (isLocalPreview) {
        setGoals((prev) => {
          const next = prev.map((g) =>
            g.id === id
              ? { ...g, ...enrichedPatch, updated_at: new Date().toISOString() }
              : g,
          );
          persistLocal({ goals: next });
          return next;
        });
        if (enrichedPatch.status === "completado" && prevGoal?.status !== "completado") {
          await logAutoActivity({
            entry_type: "logro",
            title: `Objetivo alcanzado: ${enrichedPatch.title ?? prevGoal?.title ?? ""}`,
            goal_id: id,
          });
        }
        showToast("Objetivo actualizado.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("goals")
        .update(enrichedPatch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar el objetivo.", "error");
        return false;
      }
      setGoals((prev) => prev.map((g) => (g.id === id ? (data as Goal) : g)));
      if (enrichedPatch.status === "completado" && prevGoal?.status !== "completado") {
        await logAutoActivity({
          entry_type: "logro",
          title: `Objetivo alcanzado: ${(data as Goal).title}`,
          goal_id: id,
        });
      }
      showToast("Objetivo actualizado.", "success");
      return true;
    },
    [goals, isLocalPreview, logAutoActivity, persistLocal, showToast],
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setGoals((prev) => {
          const next = prev.filter((g) => g.id !== id);
          persistLocal({ goals: next });
          return next;
        });
        setMilestones((prev) => {
          const next = prev.filter((m) => m.goal_id !== id);
          persistLocal({ milestones: next });
          return next;
        });
        setGoalProjects((prev) => {
          const next = prev.filter((gp) => gp.goal_id !== id);
          persistLocal({ goalProjects: next });
          return next;
        });
        setTasks((prev) => {
          const next = prev.map((t) => (t.goal_id === id ? { ...t, goal_id: null } : t));
          persistLocal({ tasks: next });
          return next;
        });
        setActivities((prev) => {
          const next = prev.map((a) => (a.goal_id === id ? { ...a, goal_id: null } : a));
          persistLocal({ activities: next });
          return next;
        });
        showToast("Objetivo eliminado.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("goals").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar el objetivo.", "error");
        return;
      }
      setGoals((prev) => prev.filter((g) => g.id !== id));
      setMilestones((prev) => prev.filter((m) => m.goal_id !== id));
      setGoalProjects((prev) => prev.filter((gp) => gp.goal_id !== id));
      setTasks((prev) => prev.map((t) => (t.goal_id === id ? { ...t, goal_id: null } : t)));
      setActivities((prev) =>
        prev.map((a) => (a.goal_id === id ? { ...a, goal_id: null } : a)),
      );
      showToast("Objetivo eliminado.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const toggleGoalProjectLink = useCallback(
    async (goalId: string, projectId: string) => {
      const exists = goalProjects.some(
        (gp) => gp.goal_id === goalId && gp.project_id === projectId,
      );
      if (isLocalPreview) {
        setGoalProjects((prev) => {
          const next = exists
            ? prev.filter((gp) => !(gp.goal_id === goalId && gp.project_id === projectId))
            : [...prev, { goal_id: goalId, project_id: projectId, user_id: LOCAL_USER_ID }];
          persistLocal({ goalProjects: next });
          return next;
        });
        return;
      }
      if (!supabase || !userId) return;
      if (exists) {
        const { error } = await supabase
          .from("goal_projects")
          .delete()
          .eq("goal_id", goalId)
          .eq("project_id", projectId);
        if (error) {
          showToast("No se pudo desvincular el proyecto.", "error");
          return;
        }
        setGoalProjects((prev) =>
          prev.filter((gp) => !(gp.goal_id === goalId && gp.project_id === projectId)),
        );
      } else {
        const { error } = await supabase
          .from("goal_projects")
          .insert({ goal_id: goalId, project_id: projectId, user_id: userId });
        if (error) {
          showToast("No se pudo vincular el proyecto.", "error");
          return;
        }
        setGoalProjects((prev) => [
          ...prev,
          { goal_id: goalId, project_id: projectId, user_id: userId },
        ]);
      }
    },
    [goalProjects, isLocalPreview, persistLocal, showToast, userId],
  );

  // ---------------- MILESTONES ----------------

  const createMilestone = useCallback<MeDataContextValue["createMilestone"]>(
    async (input) => {
      const title = input.title.trim();
      if (!title || (!input.project_id && !input.goal_id)) return null;
      const now = new Date().toISOString();
      const base = {
        title,
        description: input.description?.trim() ?? "",
        due_date: input.due_date ?? null,
        is_completed: false,
        completed_at: null,
        project_id: input.project_id ?? null,
        goal_id: input.goal_id ?? null,
        sort_order: milestones.length,
      };
      if (isLocalPreview) {
        const item: Milestone = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setMilestones((prev) => {
          const next = [...prev, item];
          persistLocal({ milestones: next });
          return next;
        });
        showToast("Hito añadido.", "success");
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("milestones")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo añadir el hito.", "error");
        return null;
      }
      const created = data as Milestone;
      setMilestones((prev) => [...prev, created]);
      showToast("Hito añadido.", "success");
      return created;
    },
    [isLocalPreview, milestones.length, persistLocal, showToast, userId],
  );

  const toggleMilestone = useCallback(
    async (milestone: Milestone) => {
      const nextCompleted = !milestone.is_completed;
      const completedAt = nextCompleted ? new Date().toISOString() : null;
      if (isLocalPreview) {
        setMilestones((prev) => {
          const next = prev.map((m) =>
            m.id === milestone.id
              ? { ...m, is_completed: nextCompleted, completed_at: completedAt }
              : m,
          );
          persistLocal({ milestones: next });
          return next;
        });
      } else if (supabase) {
        const { data, error } = await supabase
          .from("milestones")
          .update({ is_completed: nextCompleted, completed_at: completedAt })
          .eq("id", milestone.id)
          .select()
          .single();
        if (error) {
          showToast("No se pudo actualizar el hito.", "error");
          return;
        }
        setMilestones((prev) =>
          prev.map((m) => (m.id === milestone.id ? (data as Milestone) : m)),
        );
      }

      if (nextCompleted) {
        await logAutoActivity({
          entry_type: "hito_proyecto",
          title: `Hito completado: ${milestone.title}`,
          project_id: milestone.project_id,
          goal_id: milestone.goal_id,
        });
        showToast("Hito completado.", "success");
      }
    },
    [isLocalPreview, logAutoActivity, persistLocal, showToast],
  );

  const deleteMilestone = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setMilestones((prev) => {
          const next = prev.filter((m) => m.id !== id);
          persistLocal({ milestones: next });
          return next;
        });
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("milestones").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar el hito.", "error");
        return;
      }
      setMilestones((prev) => prev.filter((m) => m.id !== id));
    },
    [isLocalPreview, persistLocal, showToast],
  );

  // ---------------- TASKS ----------------

  const createTask = useCallback<MeDataContextValue["createTask"]>(
    async (input, options) => {
      const title = input.title.trim();
      if (!title) return null;
      const now = new Date().toISOString();
      const base = {
        title,
        description: input.description?.trim() ?? "",
        due_date: input.due_date ?? null,
        priority: input.priority ?? ("media" as const),
        category: input.category?.trim() || "Personal",
        project_id: input.project_id ?? null,
        goal_id: input.goal_id ?? null,
        is_completed: false,
        completed_at: null,
        recurrence: input.recurrence ?? ("ninguna" as const),
        is_today_priority: input.is_today_priority ?? false,
      };
      if (isLocalPreview) {
        const item: Task = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setTasks((prev) => {
          const next = [item, ...prev];
          persistLocal({ tasks: next });
          return next;
        });
        if (!options?.silent) showToast("Tarea creada.", "success");
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("tasks")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo crear la tarea.", "error");
        return null;
      }
      const created = data as Task;
      setTasks((prev) => [created, ...prev]);
      if (!options?.silent) showToast("Tarea creada.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateTask = useCallback<MeDataContextValue["updateTask"]>(
    async (id, patch) => {
      if (isLocalPreview) {
        setTasks((prev) => {
          const next = prev.map((t) =>
            t.id === id ? { ...t, ...patch, updated_at: new Date().toISOString() } : t,
          );
          persistLocal({ tasks: next });
          return next;
        });
        showToast("Tarea actualizada.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("tasks")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar la tarea.", "error");
        return false;
      }
      setTasks((prev) => prev.map((t) => (t.id === id ? (data as Task) : t)));
      showToast("Tarea actualizada.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const toggleTaskComplete = useCallback(
    async (task: Task) => {
      if (inFlightTaskToggleRef.current.has(task.id)) return;
      inFlightTaskToggleRef.current.add(task.id);
      try {
        const nextCompleted = !task.is_completed;
        const completedAt = nextCompleted ? new Date().toISOString() : null;

        if (isLocalPreview) {
          setTasks((prev) => {
            const next = prev.map((t) =>
              t.id === task.id
                ? { ...t, is_completed: nextCompleted, completed_at: completedAt }
                : t,
            );
            persistLocal({ tasks: next });
            return next;
          });
        } else if (supabase) {
          const { data, error } = await supabase
            .from("tasks")
            .update({ is_completed: nextCompleted, completed_at: completedAt })
            .eq("id", task.id)
            .select()
            .single();
          if (error) {
            showToast("No se pudo actualizar el estado de la tarea.", "error");
            return;
          }
          setTasks((prev) => prev.map((t) => (t.id === task.id ? (data as Task) : t)));
        }

        if (nextCompleted) {
          await logAutoActivity({
            entry_type: "tarea_completada",
            title: `Tarea completada: ${task.title}`,
            project_id: task.project_id,
            task_id: task.id,
            goal_id: task.goal_id,
          });

          // Spawn next occurrence automatically for recurring tasks (silently so only one toast appears)
          if (task.recurrence !== "ninguna") {
            const nextDue = addRecurrenceDate(task.due_date ?? getTodayIso(), task.recurrence);
            await createTask(
              {
                title: task.title,
                description: task.description,
                due_date: nextDue,
                priority: task.priority,
                category: task.category,
                project_id: task.project_id,
                goal_id: task.goal_id,
                recurrence: task.recurrence,
                is_today_priority: false,
              },
              { silent: true },
            );
            showToast(`Tarea completada · Próxima repetición: ${nextDue}`, "success");
            return;
          }
          showToast("Tarea completada.", "success");
        }
      } finally {
        inFlightTaskToggleRef.current.delete(task.id);
      }
    },
    [createTask, isLocalPreview, logAutoActivity, persistLocal, showToast],
  );

  const deleteTask = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setTasks((prev) => {
          const next = prev.filter((t) => t.id !== id);
          persistLocal({ tasks: next });
          return next;
        });
        showToast("Tarea eliminada.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar la tarea.", "error");
        return;
      }
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast("Tarea eliminada.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  // ---------------- FINANCE: TRANSACTIONS & SUBSCRIPTIONS ----------------

  const createTransaction = useCallback<MeDataContextValue["createTransaction"]>(
    async (input, options) => {
      const amount = roundMoney(Number(input.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast("Introduce un importe válido mayor que 0.", "error");
        return null;
      }
      const now = new Date().toISOString();
      const base = {
        ...input,
        amount,
        description: input.description.trim(),
        category: input.category.trim() || "General",
        notes: input.notes.trim(),
      };
      if (isLocalPreview) {
        const item: Transaction = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setTransactions((prev) => {
          const next = [item, ...prev].sort((a, b) =>
            b.transaction_date.localeCompare(a.transaction_date),
          );
          persistLocal({ transactions: next });
          return next;
        });
        if (!options?.silent) {
          showToast(
            input.type === "income" ? "Ingreso registrado." : "Gasto registrado.",
            "success",
          );
        }
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("transactions")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo guardar el movimiento.", "error");
        return null;
      }
      const created = { ...(data as Transaction), amount: Number(data.amount) };
      setTransactions((prev) =>
        [created, ...prev].sort((a, b) =>
          b.transaction_date.localeCompare(a.transaction_date),
        ),
      );
      if (!options?.silent) {
        showToast(
          input.type === "income" ? "Ingreso registrado." : "Gasto registrado.",
          "success",
        );
      }
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateTransaction = useCallback<MeDataContextValue["updateTransaction"]>(
    async (id, patch) => {
      const cleanPatch = {
        ...patch,
        ...(patch.amount !== undefined ? { amount: roundMoney(Number(patch.amount)) } : {}),
      };
      if (cleanPatch.amount !== undefined && (!Number.isFinite(cleanPatch.amount) || cleanPatch.amount <= 0)) {
        showToast("Introduce un importe válido mayor que 0.", "error");
        return false;
      }
      if (isLocalPreview) {
        setTransactions((prev) => {
          const next = prev
            .map((t) =>
              t.id === id
                ? { ...t, ...cleanPatch, updated_at: new Date().toISOString() }
                : t,
            )
            .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
          persistLocal({ transactions: next });
          return next;
        });
        showToast("Movimiento actualizado.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("transactions")
        .update(cleanPatch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar el movimiento.", "error");
        return false;
      }
      const updated = { ...(data as Transaction), amount: Number(data.amount) };
      setTransactions((prev) =>
        prev
          .map((t) => (t.id === id ? updated : t))
          .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)),
      );
      showToast("Movimiento actualizado.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setTransactions((prev) => {
          const next = prev.filter((t) => t.id !== id);
          persistLocal({ transactions: next });
          return next;
        });
        showToast("Movimiento eliminado.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("transactions").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar el movimiento.", "error");
        return;
      }
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      showToast("Movimiento eliminado.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const createSubscription = useCallback<MeDataContextValue["createSubscription"]>(
    async (input) => {
      const price = roundMoney(Number(input.price));
      if (!Number.isFinite(price) || price <= 0) {
        showToast("Introduce un precio válido mayor que 0.", "error");
        return null;
      }
      const now = new Date().toISOString();
      const base = {
        ...input,
        price,
        name: input.name.trim(),
        description: input.description.trim(),
        category: input.category.trim() || "Software",
        notes: input.notes.trim(),
      };
      if (isLocalPreview) {
        const item: Subscription = {
          ...base,
          id: newId(),
          user_id: LOCAL_USER_ID,
          created_at: now,
          updated_at: now,
        };
        setSubscriptions((prev) => {
          const next = [...prev, item].sort((a, b) =>
            a.next_renewal_date.localeCompare(b.next_renewal_date),
          );
          persistLocal({ subscriptions: next });
          return next;
        });
        showToast("Suscripción añadida.", "success");
        return item;
      }
      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("subscriptions")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        showToast("No se pudo guardar la suscripción.", "error");
        return null;
      }
      const created = { ...(data as Subscription), price: Number(data.price) };
      setSubscriptions((prev) =>
        [...prev, created].sort((a, b) =>
          a.next_renewal_date.localeCompare(b.next_renewal_date),
        ),
      );
      showToast("Suscripción añadida.", "success");
      return created;
    },
    [isLocalPreview, persistLocal, showToast, userId],
  );

  const updateSubscription = useCallback<MeDataContextValue["updateSubscription"]>(
    async (id, patch, options) => {
      const cleanPatch = {
        ...patch,
        ...(patch.price !== undefined ? { price: roundMoney(Number(patch.price)) } : {}),
      };
      if (cleanPatch.price !== undefined && (!Number.isFinite(cleanPatch.price) || cleanPatch.price <= 0)) {
        showToast("Introduce un precio válido mayor que 0.", "error");
        return false;
      }
      if (isLocalPreview) {
        setSubscriptions((prev) => {
          const next = prev
            .map((s) =>
              s.id === id
                ? { ...s, ...cleanPatch, updated_at: new Date().toISOString() }
                : s,
            )
            .sort((a, b) => a.next_renewal_date.localeCompare(b.next_renewal_date));
          persistLocal({ subscriptions: next });
          return next;
        });
        if (!options?.silent) showToast("Suscripción actualizada.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("subscriptions")
        .update(cleanPatch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar la suscripción.", "error");
        return false;
      }
      const updated = { ...(data as Subscription), price: Number(data.price) };
      setSubscriptions((prev) =>
        prev
          .map((s) => (s.id === id ? updated : s))
          .sort((a, b) => a.next_renewal_date.localeCompare(b.next_renewal_date)),
      );
      if (!options?.silent) showToast("Suscripción actualizada.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const deleteSubscription = useCallback(
    async (id: string) => {
      if (isLocalPreview) {
        setSubscriptions((prev) => {
          const next = prev.filter((s) => s.id !== id);
          persistLocal({ subscriptions: next });
          return next;
        });
        showToast("Suscripción eliminada.", "info");
        return;
      }
      if (!supabase) return;
      const { error } = await supabase.from("subscriptions").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar la suscripción.", "error");
        return;
      }
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
      showToast("Suscripción eliminada.", "info");
    },
    [isLocalPreview, persistLocal, showToast],
  );

  // ---------------- ACTIVITY & STORAGE ATTACHMENTS ----------------

  const createActivity = useCallback<MeDataContextValue["createActivity"]>(
    async (input, file) => {
      const title = input.title.trim();
      if (!title) return null;
      const now = new Date().toISOString();

      let attachmentPath: string | null = input.attachment_path ?? null;
      let attachmentName: string | null = input.attachment_name ?? null;
      let uploadedPath: string | null = null;

      if (file && supabase && userId && !isLocalPreview) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${Date.now()}_${safeName}`;
        const { error: uploadErr } = await supabase.storage
          .from("me-attachments")
          .upload(path, file, { upsert: false });
        if (uploadErr) {
          showToast("No se pudo subir el archivo adjunto (máx. 5 MB).", "error");
        } else {
          attachmentPath = path;
          attachmentName = file.name;
          uploadedPath = path;
        }
      }

      const base = {
        entry_type: input.entry_type ?? ("nota_diaria" as const),
        title,
        content: input.content?.trim() ?? "",
        entry_date: input.entry_date ?? getTodayIso(),
        tags: input.tags ?? [],
        project_id: input.project_id ?? null,
        task_id: input.task_id ?? null,
        goal_id: input.goal_id ?? null,
        idea_id: input.idea_id ?? null,
        attachment_path: attachmentPath,
        attachment_name: attachmentName,
      };

      if (isLocalPreview) {
        const item: ActivityEntry = {
          ...base,
          id: newId(),
          user_id: currentUserId,
          created_at: now,
          updated_at: now,
        };
        setActivities((prev) => {
          const next = [item, ...prev];
          persistLocal({ activities: next });
          return next;
        });
        showToast("Registro guardado en Actividad.", "success");
        return item;
      }

      if (!supabase || !userId) return null;
      const { data, error } = await supabase
        .from("activity_entries")
        .insert({ ...base, user_id: userId })
        .select()
        .single();
      if (error) {
        // Clean up orphaned storage object if DB insert failed
        if (uploadedPath) {
          await supabase.storage.from("me-attachments").remove([uploadedPath]);
        }
        showToast("No se pudo guardar el registro.", "error");
        return null;
      }
      const created = data as ActivityEntry;
      setActivities((prev) => [created, ...prev]);
      showToast("Registro guardado en Actividad.", "success");
      return created;
    },
    [currentUserId, isLocalPreview, persistLocal, showToast, userId],
  );

  const updateActivity = useCallback<MeDataContextValue["updateActivity"]>(
    async (id, patch) => {
      if (isLocalPreview) {
        setActivities((prev) => {
          const next = prev.map((a) =>
            a.id === id ? { ...a, ...patch, updated_at: new Date().toISOString() } : a,
          );
          persistLocal({ activities: next });
          return next;
        });
        showToast("Actividad actualizada.", "success");
        return true;
      }
      if (!supabase) return false;
      const { data, error } = await supabase
        .from("activity_entries")
        .update(patch)
        .eq("id", id)
        .select()
        .single();
      if (error) {
        showToast("No se pudo actualizar el registro.", "error");
        return false;
      }
      setActivities((prev) => prev.map((a) => (a.id === id ? (data as ActivityEntry) : a)));
      showToast("Actividad actualizada.", "success");
      return true;
    },
    [isLocalPreview, persistLocal, showToast],
  );

  const deleteActivity = useCallback(
    async (id: string) => {
      const target = activities.find((a) => a.id === id);
      if (isLocalPreview) {
        setActivities((prev) => {
          const next = prev.filter((a) => a.id !== id);
          persistLocal({ activities: next });
          return next;
        });
        showToast("Registro eliminado.", "info");
        return;
      }
      if (!supabase) return;
      // Delete DB row FIRST so Storage object is never destroyed if DB deletion fails
      const { error } = await supabase.from("activity_entries").delete().eq("id", id);
      if (error) {
        showToast("No se pudo eliminar el registro.", "error");
        return;
      }
      if (target?.attachment_path) {
        await supabase.storage.from("me-attachments").remove([target.attachment_path]);
      }
      setActivities((prev) => prev.filter((a) => a.id !== id));
      showToast("Registro eliminado.", "info");
    },
    [activities, isLocalPreview, persistLocal, showToast],
  );

  const getAttachmentUrl = useCallback(async (path: string): Promise<string | null> => {
    if (!supabase || !path) return null;
    const { data, error } = await supabase.storage
      .from("me-attachments")
      .createSignedUrl(path, 300);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }, []);

  const recordSubscriptionPayment = useCallback(
    async (sub: Subscription) => {
      if (inFlightSubPaymentRef.current.has(sub.id)) return;
      inFlightSubPaymentRef.current.add(sub.id);
      try {
        const periodicityMap: Record<
          Subscription["billing_frequency"],
          Transaction["periodicity"]
        > = {
          semanal: "semanal",
          mensual: "mensual",
          trimestral: "trimestral",
          anual: "anual",
          personalizada: "mensual",
        };

        const created = await createTransaction(
          {
            type: "expense",
            amount: sub.price,
            currency: sub.currency,
            description: `Suscripción: ${sub.name}`,
            category: sub.category || "Suscripciones",
            transaction_date: getTodayIso(),
            periodicity: periodicityMap[sub.billing_frequency],
            notes: `Cobro registrado desde suscripción (${sub.billing_frequency}).`,
          },
          { silent: true },
        );

        if (!created) return;

        const nextRenewal = advanceSubscriptionRenewalDate(sub);
        await updateSubscription(
          sub.id,
          { next_renewal_date: nextRenewal },
          { silent: true },
        );
        showToast(
          `Pago registrado · Próxima renovación: ${nextRenewal}`,
          "success",
        );
      } finally {
        inFlightSubPaymentRef.current.delete(sub.id);
      }
    },
    [createTransaction, showToast, updateSubscription],
  );

  const exportUserDataJson = useCallback(() => {
    const payload = {
      exported_at: new Date().toISOString(),
      app: "ME",
      profile: profile
        ? {
            display_name: profile.display_name,
            preferred_currency: profile.preferred_currency,
            theme_preference: profile.theme_preference,
            dashboard_config: profile.dashboard_config,
          }
        : null,
      ideas,
      projects,
      goals,
      goal_projects: goalProjects,
      milestones,
      tasks,
      transactions,
      subscriptions,
      activities,
      categories,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ME-backup-${getTodayIso()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Delay revocation for iOS Safari / WebKit blob download handoff
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Copia de seguridad JSON descargada.", "success");
  }, [
    activities,
    categories,
    goalProjects,
    goals,
    ideas,
    milestones,
    profile,
    projects,
    showToast,
    subscriptions,
    tasks,
    transactions,
  ]);

  const value = useMemo<MeDataContextValue>(
    () => ({
      isCloudConfigured: isSupabaseConfigured,
      isLocalPreview,
      isAuthorized,
      authGateStatus,
      authLoading,
      dataLoading,
      isOnline,
      session,
      user,
      verifyAccessKey,
      authorizeAccount,
      signIn,
      signUp,
      signOut,
      enterLocalPreview,
      exitLocalPreview,
      refreshAll,
      exportUserDataJson,
      profile,
      categories,
      ideas,
      projects,
      goals,
      goalProjects,
      milestones,
      tasks,
      transactions,
      subscriptions,
      activities,
      updateProfile,
      updateDashboardConfig,
      createCategory,
      deleteCategory,
      createIdea,
      updateIdea,
      deleteIdea,
      convertIdeaToProject,
      createProject,
      updateProject,
      deleteProject,
      createGoal,
      updateGoal,
      deleteGoal,
      toggleGoalProjectLink,
      createMilestone,
      toggleMilestone,
      deleteMilestone,
      createTask,
      updateTask,
      toggleTaskComplete,
      deleteTask,
      createTransaction,
      updateTransaction,
      deleteTransaction,
      createSubscription,
      updateSubscription,
      deleteSubscription,
      recordSubscriptionPayment,
      createActivity,
      updateActivity,
      deleteActivity,
      getAttachmentUrl,
    }),
    [
      activities,
      authGateStatus,
      authLoading,
      authorizeAccount,
      categories,
      convertIdeaToProject,
      createActivity,
      createCategory,
      createGoal,
      createIdea,
      createMilestone,
      createProject,
      createSubscription,
      createTask,
      createTransaction,
      dataLoading,
      deleteActivity,
      deleteCategory,
      deleteGoal,
      deleteIdea,
      deleteMilestone,
      deleteProject,
      deleteSubscription,
      deleteTask,
      deleteTransaction,
      enterLocalPreview,
      exitLocalPreview,
      exportUserDataJson,
      getAttachmentUrl,
      goalProjects,
      goals,
      ideas,
      isAuthorized,
      isLocalPreview,
      isOnline,
      milestones,
      profile,
      projects,
      recordSubscriptionPayment,
      refreshAll,
      session,
      signIn,
      signOut,
      signUp,
      subscriptions,
      tasks,
      toggleGoalProjectLink,
      toggleMilestone,
      toggleTaskComplete,
      transactions,
      updateActivity,
      updateDashboardConfig,
      updateGoal,
      updateIdea,
      updateProfile,
      updateProject,
      updateSubscription,
      updateTask,
      updateTransaction,
      user,
      verifyAccessKey,
    ],
  );

  return <MeDataContext.Provider value={value}>{children}</MeDataContext.Provider>;
}

export function useMeData(): MeDataContextValue {
  const ctx = useContext(MeDataContext);
  if (!ctx) throw new Error("useMeData must be used within MeDataProvider");
  return ctx;
}
