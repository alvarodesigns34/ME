import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_ORIGINS = [
  "https://alvarodesigns34.github.io",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:5173",
];

function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin =
    origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

interface PendingAction {
  type:
    | "create_idea"
    | "create_task"
    | "complete_task"
    | "create_transaction"
    | "create_activity";
  summary: string;
  payload: Record<string, unknown>;
}

interface SubscriptionRow {
  id: string;
  name: string;
  price: number | string;
  currency: string;
  billing_frequency: string;
  custom_interval_value: number | null;
  custom_interval_unit: string | null;
  next_renewal_date: string;
  category: string;
  status: string;
}

function normalizeSubscriptionMonthly(sub: SubscriptionRow): number {
  const price = Number(sub.price) || 0;
  switch (sub.billing_frequency) {
    case "semanal":
      return (price * 52) / 12;
    case "mensual":
      return price;
    case "trimestral":
      return price / 3;
    case "anual":
      return price / 12;
    case "personalizada": {
      const n = Math.max(1, Number(sub.custom_interval_value) || 1);
      switch (sub.custom_interval_unit) {
        case "dias":
          return price * (30.4375 / n);
        case "semanas":
          return (price * 52) / 12 / n;
        case "meses":
          return price / n;
        case "anos":
          return price / (12 * n);
        default:
          return price;
      }
    }
    default:
      return price;
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405, corsHeaders);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return jsonResponse(
      { error: "Autenticación requerida." },
      401,
      corsHeaders,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ??
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { error: "Configuración del servidor incompleta." },
      500,
      corsHeaders,
    );
  }

  // Scoped client carrying the caller's JWT: enforces all PostgreSQL RLS policies!
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse(
      { error: "Sesión inválida o expirada." },
      401,
      corsHeaders,
    );
  }

  let body: {
    mode?: "chat" | "confirm_action" | "health";
    conversation_id?: string;
    message?: string;
    message_id?: string;
    action?: PendingAction;
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido." }, 400, corsHeaders);
  }

  // Health check endpoint (never leaks secrets)
  if (body.mode === "health") {
    const mistralConfigured = Boolean(Deno.env.get("MISTRAL_API_KEY"));
    const model = Deno.env.get("MISTRAL_MODEL") ?? "mistral-small-2603";
    return jsonResponse(
      {
        ok: true,
        mistral_configured: mistralConfigured,
        model,
      },
      200,
      corsHeaders,
    );
  }

  // Explicit user-confirmed mutation execution
  if (body.mode === "confirm_action") {
    const action = body.action;
    if (!action || !action.type || !action.payload) {
      return jsonResponse({ error: "Acción inválida." }, 400, corsHeaders);
    }

    try {
      let resultMessage = "";
      let createdRecord: unknown = null;

      switch (action.type) {
        case "create_idea": {
          const title = String(action.payload.title ?? "").trim();
          if (!title) throw new Error("El título de la idea es obligatorio.");
          const { data, error } = await supabase
            .from("ideas")
            .insert({
              user_id: user.id,
              title,
              description: String(action.payload.description ?? ""),
              category: String(action.payload.category ?? "General"),
              priority: ["baja", "media", "alta", "urgente"].includes(
                String(action.payload.priority ?? "media"),
              )
                ? String(action.payload.priority ?? "media")
                : "media",
              status: "nueva",
            })
            .select()
            .single();
          if (error) throw error;
          createdRecord = data;
          resultMessage = `Idea guardada correctamente: "${title}".`;
          break;
        }
        case "create_task": {
          const title = String(action.payload.title ?? "").trim();
          if (!title) throw new Error("El título de la tarea es obligatorio.");
          const { data, error } = await supabase
            .from("tasks")
            .insert({
              user_id: user.id,
              title,
              description: String(action.payload.description ?? ""),
              due_date: action.payload.due_date
                ? String(action.payload.due_date)
                : null,
              priority: ["baja", "media", "alta", "urgente"].includes(
                String(action.payload.priority ?? "media"),
              )
                ? String(action.payload.priority ?? "media")
                : "media",
              category: String(action.payload.category ?? "Personal"),
              is_today_priority: Boolean(action.payload.is_today_priority),
            })
            .select()
            .single();
          if (error) throw error;
          createdRecord = data;
          resultMessage = `Tarea creada correctamente: "${title}".`;
          break;
        }
        case "complete_task": {
          const taskId = String(action.payload.task_id ?? "").trim();
          if (!taskId) throw new Error("Falta el identificador de la tarea.");
          const { data, error } = await supabase
            .from("tasks")
            .update({
              is_completed: true,
              completed_at: new Date().toISOString(),
            })
            .eq("id", taskId)
            .eq("user_id", user.id)
            .select()
            .single();
          if (error) throw error;
          createdRecord = data;
          resultMessage = `Tarea marcada como completada: "${data.title}".`;
          break;
        }
        case "create_transaction": {
          const type =
            action.payload.type === "income" ? "income" : "expense";
          const amount = Number(action.payload.amount);
          const description = String(action.payload.description ?? "").trim();
          if (!Number.isFinite(amount) || amount <= 0) {
            throw new Error("La cantidad debe ser un número positivo.");
          }
          if (!description) {
            throw new Error("La descripción es obligatoria.");
          }
          const { data, error } = await supabase
            .from("transactions")
            .insert({
              user_id: user.id,
              type,
              amount: Number(amount.toFixed(2)),
              currency: "EUR",
              description,
              category: String(action.payload.category ?? "General"),
              transaction_date: action.payload.transaction_date
                ? String(action.payload.transaction_date)
                : new Date().toISOString().slice(0, 10),
              periodicity: "unico",
              notes: String(action.payload.notes ?? ""),
            })
            .select()
            .single();
          if (error) throw error;
          createdRecord = data;
          resultMessage = `${type === "income" ? "Ingreso" : "Gasto"} registrado: ${description} (${amount.toFixed(2)} €).`;
          break;
        }
        case "create_activity": {
          const title = String(action.payload.title ?? "").trim();
          if (!title) throw new Error("El título es obligatorio.");
          const validTypes = [
            "nota_diaria",
            "reflexion",
            "logro",
            "decision",
            "aprendizaje",
            "experimento",
          ];
          const entryType = validTypes.includes(
            String(action.payload.entry_type ?? "nota_diaria"),
          )
            ? String(action.payload.entry_type ?? "nota_diaria")
            : "nota_diaria";
          const { data, error } = await supabase
            .from("activity_entries")
            .insert({
              user_id: user.id,
              entry_type: entryType,
              title,
              content: String(action.payload.content ?? ""),
              entry_date: new Date().toISOString().slice(0, 10),
            })
            .select()
            .single();
          if (error) throw error;
          createdRecord = data;
          resultMessage = `Entrada de actividad registrada: "${title}".`;
          break;
        }
        default:
          return jsonResponse(
            { error: "Tipo de acción no soportado." },
            400,
            corsHeaders,
          );
      }

      if (body.message_id) {
        await supabase
          .from("ai_messages")
          .update({ action_status: "confirmed" })
          .eq("id", body.message_id)
          .eq("user_id", user.id);
      }

      return jsonResponse(
        { ok: true, message: resultMessage, record: createdRecord },
        200,
        corsHeaders,
      );
    } catch (err) {
      return jsonResponse(
        {
          error:
            err instanceof Error
              ? err.message
              : "No se pudo ejecutar la acción.",
        },
        400,
        corsHeaders,
      );
    }
  }

  // Chat mode
  const userMessage = String(body.message ?? "").trim();
  if (!userMessage || userMessage.length > 4000) {
    return jsonResponse(
      { error: "El mensaje debe tener entre 1 y 4000 caracteres." },
      400,
      corsHeaders,
    );
  }

  const mistralApiKey = Deno.env.get("MISTRAL_API_KEY");
  if (!mistralApiKey) {
    return jsonResponse(
      {
        error:
          "El secreto MISTRAL_API_KEY aún no está configurado en Supabase Edge Functions.",
        code: "MISTRAL_NOT_CONFIGURED",
      },
      503,
      corsHeaders,
    );
  }

  const mistralModel = Deno.env.get("MISTRAL_MODEL") ?? "mistral-small-2603";
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayIso.slice(0, 7);

  // Query live RLS-scoped data for the authenticated user
  const [
    profileRes,
    projectsRes,
    tasksRes,
    ideasRes,
    goalsRes,
    milestonesRes,
    transactionsRes,
    subscriptionsRes,
    activityRes,
  ] = await Promise.all([
    supabase.from("profiles").select("display_name, preferred_currency").single(),
    supabase
      .from("projects")
      .select("id, name, status, start_date, target_date, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50),
    supabase
      .from("tasks")
      .select(
        "id, title, due_date, priority, category, project_id, goal_id, is_completed, completed_at, is_today_priority",
      )
      .order("created_at", { ascending: false })
      .limit(120),
    supabase
      .from("ideas")
      .select("id, title, category, priority, status, idea_date, is_archived, created_at")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("goals")
      .select("id, title, category, target_date, status, completed_at")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("milestones")
      .select("id, title, is_completed, project_id, goal_id, due_date")
      .limit(150),
    supabase
      .from("transactions")
      .select(
        "id, type, amount, currency, description, category, transaction_date, periodicity",
      )
      .order("transaction_date", { ascending: false })
      .limit(150),
    supabase
      .from("subscriptions")
      .select(
        "id, name, price, currency, billing_frequency, custom_interval_value, custom_interval_unit, next_renewal_date, category, status",
      )
      .order("next_renewal_date", { ascending: true })
      .limit(80),
    supabase
      .from("activity_entries")
      .select("id, entry_type, title, content, entry_date, project_id")
      .order("entry_date", { ascending: false })
      .limit(60),
  ]);

  const projects = projectsRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const ideas = ideasRes.data ?? [];
  const goals = goalsRes.data ?? [];
  const milestones = milestonesRes.data ?? [];
  const transactions = transactionsRes.data ?? [];
  const subscriptions = (subscriptionsRes.data ?? []) as SubscriptionRow[];
  const activities = activityRes.data ?? [];

  // Pre-compute exact mathematical summaries so the model never miscalculates
  const activeSubs = subscriptions.filter((s) => s.status === "activa");
  const monthlySubsTotal = activeSubs.reduce(
    (sum, s) => sum + normalizeSubscriptionMonthly(s),
    0,
  );
  const annualSubsTotal = monthlySubsTotal * 12;

  const currentMonthTx = transactions.filter((t) =>
    String(t.transaction_date).startsWith(currentMonthPrefix),
  );
  const monthIncome = currentMonthTx
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const monthExpense = currentMonthTx
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const projectsWithMetrics = projects.map((p) => {
    const pTasks = tasks.filter((t) => t.project_id === p.id);
    const pMilestones = milestones.filter((m) => m.project_id === p.id);
    const totalUnits = pTasks.length + pMilestones.length;
    const doneUnits =
      pTasks.filter((t) => t.is_completed).length +
      pMilestones.filter((m) => m.is_completed).length;
    const progress = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    const daysSinceUpdate = Math.floor(
      (Date.now() - new Date(p.updated_at).getTime()) / (1000 * 60 * 60 * 24),
    );
    return {
      ...p,
      progress_percent: progress,
      tasks_done: pTasks.filter((t) => t.is_completed).length,
      tasks_total: pTasks.length,
      milestones_done: pMilestones.filter((m) => m.is_completed).length,
      milestones_total: pMilestones.length,
      days_since_last_update: daysSinceUpdate,
    };
  });

  const goalsWithMetrics = goals.map((g) => {
    const gMilestones = milestones.filter((m) => m.goal_id === g.id);
    const gTasks = tasks.filter((t) => t.goal_id === g.id);
    const totalUnits = gMilestones.length + gTasks.length;
    const doneUnits =
      gMilestones.filter((m) => m.is_completed).length +
      gTasks.filter((t) => t.is_completed).length;
    const progress =
      g.status === "completado"
        ? 100
        : totalUnits > 0
          ? Math.round((doneUnits / totalUnits) * 100)
          : 0;
    return {
      ...g,
      progress_percent: progress,
      milestones_done: gMilestones.filter((m) => m.is_completed).length,
      milestones_total: gMilestones.length,
    };
  });

  const contextSnapshot = {
    today_date: todayIso,
    current_month: currentMonthPrefix,
    user_display_name: profileRes.data?.display_name || "Usuario",
    currency: profileRes.data?.preferred_currency || "EUR",
    finance_summary: {
      current_month_real_income_eur: Number(monthIncome.toFixed(2)),
      current_month_real_expense_eur: Number(monthExpense.toFixed(2)),
      current_month_net_balance_eur: Number((monthIncome - monthExpense).toFixed(2)),
      active_subscriptions_count: activeSubs.length,
      active_subscriptions_monthly_normalized_eur: Number(monthlySubsTotal.toFixed(2)),
      active_subscriptions_annual_normalized_eur: Number(annualSubsTotal.toFixed(2)),
    },
    subscriptions: subscriptions.map((s) => ({
      name: s.name,
      price: Number(s.price),
      currency: s.currency,
      billing_frequency: s.billing_frequency,
      monthly_equivalent: Number(normalizeSubscriptionMonthly(s).toFixed(2)),
      next_renewal_date: s.next_renewal_date,
      category: s.category,
      status: s.status,
    })),
    recent_transactions: transactions.slice(0, 40),
    projects: projectsWithMetrics,
    tasks_today_and_pending: tasks
      .filter((t) => !t.is_completed)
      .slice(0, 50),
    tasks_recently_completed: tasks
      .filter((t) => t.is_completed)
      .slice(0, 20),
    ideas: ideas.slice(0, 40),
    goals: goalsWithMetrics,
    recent_activity: activities.slice(0, 35),
  };

  // Ensure conversation exists
  let conversationId = body.conversation_id;
  if (!conversationId) {
    const { data: conv, error: convErr } = await supabase
      .from("ai_conversations")
      .insert({
        user_id: user.id,
        title: userMessage.slice(0, 60),
      })
      .select("id")
      .single();
    if (convErr || !conv) {
      return jsonResponse(
        { error: "No se pudo iniciar la conversación." },
        500,
        corsHeaders,
      );
    }
    conversationId = conv.id;
  }

  // Fetch recent history for context continuity
  const { data: historyRows } = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(12);

  // Persist user message
  await supabase.from("ai_messages").insert({
    user_id: user.id,
    conversation_id: conversationId,
    role: "user",
    content: userMessage,
  });

  const systemPrompt = `Eres el asistente personal integrado en ME, un sistema operativo personal elegante y minimalista.
Responde siempre en español claro, preciso, conciso y natural.

REGLAS ESTRICTAS DE VERACIDAD Y SEGURIDAD:
1. Usa EXCLUSIVAMENTE los datos reales proporcionados en el bloque JSON [DATOS_REALES_ME].
2. NUNCA inventes registros, cifras, fechas, proyectos, suscripciones ni transacciones. Si una lista está vacía o no hay datos, dilo con total claridad.
3. Diferencia siempre entre pagos efectivamente realizados en el mes (real_expense / real_income) y el coste mensual normalizado de suscripciones activas.
4. Usa formato numérico europeo para importes (por ejemplo, 120,50 €).
5. NUNCA afirmes que ya has creado, editado o eliminado un registro. Si el usuario pide crear una idea, crear una tarea, completar una tarea, registrar un ingreso/gasto o guardar una nota de actividad, devuelve una propuesta de acción para que el usuario la confirme explícitamente.
6. Cuando propongas una acción que modifique datos, incluye al final de tu respuesta un bloque JSON delimitado exactamente así:
<ME_ACTION>{"type":"create_task","summary":"Crear tarea: ...","payload":{"title":"...","due_date":"YYYY-MM-DD","priority":"media","category":"Personal","is_today_priority":false}}</ME_ACTION>
Tipos permitidos:
- create_idea: payload { title, description?, category?, priority? }
- create_task: payload { title, description?, due_date?, priority?, category?, is_today_priority? }
- complete_task: payload { task_id } (usa solo un id real de tasks_today_and_pending)
- create_transaction: payload { type: "income"|"expense", amount: number, description, category?, transaction_date?, notes? }
- create_activity: payload { entry_type: "nota_diaria"|"reflexion"|"logro"|"decision"|"aprendizaje"|"experimento", title, content? }
Si el usuario solo pregunta o consulta datos, NO incluyas <ME_ACTION>.

[DATOS_REALES_ME]
${JSON.stringify(contextSnapshot)}
[/DATOS_REALES_ME]`;

  const messages = [
    { role: "system", content: systemPrompt },
    ...(historyRows ?? []).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: userMessage },
  ];

  const mistralRes = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${mistralApiKey}`,
    },
    body: JSON.stringify({
      model: mistralModel,
      messages,
      temperature: 0.25,
      max_tokens: 1024,
    }),
  });

  if (!mistralRes.ok) {
    const status = mistralRes.status;
    return jsonResponse(
      {
        error:
          status === 401
            ? "La clave de API de Mistral configurada no es válida."
            : status === 429
              ? "Se ha alcanzado temporalmente el límite de solicitudes de Mistral."
              : "No se pudo obtener respuesta de Mistral en este momento.",
      },
      502,
      corsHeaders,
    );
  }

  const mistralJson = await mistralRes.json();
  const rawContent: string =
    mistralJson?.choices?.[0]?.message?.content ??
    "No pude generar una respuesta en este momento.";

  let cleanContent = rawContent;
  let pendingAction: PendingAction | null = null;

  const actionMatch = rawContent.match(/<ME_ACTION>([\s\S]*?)<\/ME_ACTION>/);
  if (actionMatch) {
    cleanContent = rawContent.replace(actionMatch[0], "").trim();
    try {
      const parsed = JSON.parse(actionMatch[1]) as PendingAction;
      if (parsed && parsed.type && parsed.summary && parsed.payload) {
        pendingAction = parsed;
      }
    } catch {
      pendingAction = null;
    }
  }

  const { data: savedMsg } = await supabase
    .from("ai_messages")
    .insert({
      user_id: user.id,
      conversation_id: conversationId,
      role: "assistant",
      content: cleanContent,
      pending_action: pendingAction,
      action_status: pendingAction ? "pending" : null,
      model: mistralModel,
    })
    .select("id, created_at")
    .single();

  return jsonResponse(
    {
      conversation_id: conversationId,
      message_id: savedMsg?.id ?? null,
      reply: cleanContent,
      pending_action: pendingAction,
      model: mistralModel,
      created_at: savedMsg?.created_at ?? new Date().toISOString(),
    },
    200,
    corsHeaders,
  );
});
