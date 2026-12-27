import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  CheckCircle2,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { extractEdgeError } from "../../lib/edgeErrors";
import { getTodayIso } from "../../lib/format";
import { useMeData } from "../../context/MeDataContext";
import { useToast } from "../../context/ToastContext";
import { GlassModal } from "../../components/ui/GlassModal";
import type { AIMessage, PendingAIAction } from "../../types/domain";

interface AssistantSheetProps {
  open: boolean;
  onClose: () => void;
}

const SUGGESTED_PROMPTS = [
  "Dame un resumen rápido de mi día",
  "¿Cuánto gasto al mes en suscripciones?",
  "¿Qué proyectos llevan tiempo sin actividad?",
  "Analiza mis gastos de este mes frente al anterior",
  "¿Cómo voy con mis objetivos?",
  "Resume mi actividad de este mes",
];

const ACTION_TYPE_LABELS: Record<PendingAIAction["type"], string> = {
  create_idea: "Guardar idea",
  convert_idea_to_project: "Convertir idea en proyecto",
  create_project: "Crear proyecto",
  update_project_status: "Cambiar estado de proyecto",
  create_task: "Crear tarea",
  complete_task: "Completar tarea",
  create_goal: "Crear objetivo",
  create_milestone: "Añadir hito",
  complete_milestone: "Completar hito",
  create_transaction: "Registrar movimiento",
  create_subscription: "Crear suscripción",
  update_subscription_status: "Actualizar suscripción",
  create_activity: "Registrar actividad",
};

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} style={{ fontWeight: 600 }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function renderFormattedMessage(content: string) {
  const lines = content.split("\n");
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} style={{ height: 6 }} />;
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
      return (
        <div
          key={idx}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            paddingLeft: 2,
            marginTop: idx > 0 ? 3 : 0,
          }}
        >
          <span style={{ opacity: 0.65, lineHeight: 1.5 }}>•</span>
          <span style={{ flex: 1 }}>{renderInlineBold(trimmed.slice(2))}</span>
        </div>
      );
    }
    return (
      <div key={idx} style={{ marginTop: idx > 0 ? 3 : 0 }}>
        {renderInlineBold(line)}
      </div>
    );
  });
}

function getActionDetails(action: PendingAIAction): Array<{ label: string; value: string }> {
  const p = action.payload ?? {};
  const details: Array<{ label: string; value: string }> = [
    { label: "Operación", value: ACTION_TYPE_LABELS[action.type] ?? action.type },
  ];
  if (p.title) details.push({ label: "Título", value: String(p.title) });
  if (p.name) details.push({ label: "Nombre", value: String(p.name) });
  if (p.task_title) details.push({ label: "Tarea", value: String(p.task_title) });
  if (p.idea_title) details.push({ label: "Idea", value: String(p.idea_title) });
  if (p.milestone_title) details.push({ label: "Hito", value: String(p.milestone_title) });
  if (p.subscription_name) details.push({ label: "Suscripción", value: String(p.subscription_name) });
  if (p.project_name) details.push({ label: "Proyecto", value: String(p.project_name) });
  if (p.goal_title) details.push({ label: "Objetivo", value: String(p.goal_title) });
  if (p.status) details.push({ label: "Nuevo estado", value: String(p.status) });
  if (p.description) details.push({ label: "Detalle", value: String(p.description) });
  if (p.content) details.push({ label: "Contenido", value: String(p.content) });
  if (p.amount !== undefined) {
    const kind = p.type === "income" ? "Ingreso" : "Gasto";
    const cur = p.currency ? ` ${String(p.currency)}` : "";
    details.push({ label: kind, value: `${String(p.amount)}${cur}` });
  }
  if (p.price !== undefined) {
    const cur = p.currency ? ` ${String(p.currency)}` : "";
    details.push({
      label: "Precio",
      value: `${String(p.price)}${cur}${p.billing_frequency ? ` · ${String(p.billing_frequency)}` : ""}`,
    });
  }
  if (p.category) details.push({ label: "Categoría", value: String(p.category) });
  if (p.priority) details.push({ label: "Prioridad", value: String(p.priority) });
  if (p.recurrence && p.recurrence !== "ninguna") {
    details.push({ label: "Recurrencia", value: String(p.recurrence) });
  }
  if (p.due_date) details.push({ label: "Fecha límite", value: String(p.due_date) });
  if (p.target_date) details.push({ label: "Fecha objetivo", value: String(p.target_date) });
  if (p.transaction_date) details.push({ label: "Fecha", value: String(p.transaction_date) });
  if (p.next_renewal_date) details.push({ label: "Renovación", value: String(p.next_renewal_date) });
  return details;
}

export function AssistantSheet({ open, onClose }: AssistantSheetProps) {
  const { isCloudConfigured, isLocalPreview, isOnline, refreshAll } = useMeData();
  const { showToast } = useToast();

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const hasLoadedHistoryRef = useRef(false);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Check Edge Function health & load latest persisted conversation ONCE when opened
  useEffect(() => {
    if (!open || !supabase || isLocalPreview || !isCloudConfigured) return;
    let mounted = true;

    supabase.functions
      .invoke("me-assistant", { body: { mode: "health" } })
      .then(async ({ data, error }) => {
        if (!mounted) return;
        if (error) {
          const parsed = await extractEdgeError(
            error,
            data,
            "La Edge Function me-assistant requiere autorización activa o está reiniciándose.",
          );
          if (mounted) setStatusNote(parsed.message);
        } else if (data?.mistral_configured === false) {
          setStatusNote(
            "Falta configurar el secreto MISTRAL_API_KEY en Supabase → Edge Functions → Secrets.",
          );
        } else {
          setStatusNote(null);
        }
      })
      .catch(() => {
        if (mounted) {
          setStatusNote("No se pudo verificar el estado del asistente en el servidor.");
        }
      });

    if (!hasLoadedHistoryRef.current) {
      hasLoadedHistoryRef.current = true;
      setLoadingHistory(true);
      supabase.functions
        .invoke("me-assistant", { body: { mode: "history" } })
        .then(({ data }) => {
          if (!mounted || !data) return;
          if (data.conversation_id) setConversationId(data.conversation_id);
          if (Array.isArray(data.messages) && data.messages.length > 0) {
            setMessages(data.messages as AIMessage[]);
          }
        })
        .finally(() => {
          if (mounted) setLoadingHistory(false);
        });
    }

    return () => {
      mounted = false;
    };
  }, [isCloudConfigured, isLocalPreview, open]);

  async function sendPrompt(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    if (!isOnline) {
      showToast("El asistente con Mistral requiere conexión a internet.", "error");
      return;
    }

    if (!supabase || !isCloudConfigured || isLocalPreview) {
      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}`,
          role: "user",
          content: trimmed,
          created_at: new Date().toISOString(),
        },
        {
          id: `a-${Date.now() + 1}`,
          role: "assistant",
          content:
            "El asistente de Mistral funciona exclusivamente a través de la Edge Function segura en Supabase (con verificación de propietario y límite de tasa) para nunca exponer tu clave API en el navegador.",
          created_at: new Date().toISOString(),
        },
      ]);
      setInput("");
      return;
    }

    const tempUserMsg: AIMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setInput("");
    setSending(true);

    try {
      const { data, error } = await supabase.functions.invoke("me-assistant", {
        body: {
          mode: "chat",
          conversation_id: conversationId ?? undefined,
          message: trimmed,
          today_iso: getTodayIso(),
        },
      });

      if (error || data?.error) {
        const parsed = await extractEdgeError(
          error,
          data,
          "No se pudo conectar con el asistente en este momento.",
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content: parsed.message,
            created_at: new Date().toISOString(),
          },
        ]);
        return;
      }

      if (data.conversation_id) setConversationId(data.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          id: data.message_id || `a-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          pending_action: data.pending_action ?? null,
          action_status: data.pending_action ? "pending" : null,
          model: data.model ?? null,
          created_at: data.created_at ?? new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmAction(messageId: string) {
    if (!supabase || confirmingId) return;
    setConfirmingId(messageId);
    try {
      // Never send action payload from client: server executes ONLY the DB-stored pending_action
      const { data, error } = await supabase.functions.invoke("me-assistant", {
        body: {
          mode: "confirm_action",
          message_id: messageId,
          today_iso: getTodayIso(),
        },
      });
      if (error || data?.error) {
        const parsed = await extractEdgeError(
          error,
          data,
          "No se pudo ejecutar la acción.",
        );
        showToast(parsed.message, "error");
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, action_status: "failed" } : m)),
        );
        return;
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, action_status: "confirmed" } : m)),
      );
      showToast(data?.message || "Acción ejecutada.", "success");
      await refreshAll();
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleCancelAction(messageId: string) {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, action_status: "cancelled" } : m)),
    );
    if (supabase && isCloudConfigured && !isLocalPreview) {
      await supabase.functions.invoke("me-assistant", {
        body: {
          mode: "cancel_action",
          message_id: messageId,
        },
      });
    }
    showToast("Acción cancelada. No se modificó ningún dato.", "info");
  }

  function startNewConversation() {
    hasLoadedHistoryRef.current = true;
    setConversationId(null);
    setMessages([]);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendPrompt(input);
  }

  return (
    <GlassModal
      open={open}
      title="Asistente ME"
      subtitle={
        isCloudConfigured && !isLocalPreview
          ? "Mistral · Acceso privado protegido"
          : "Mistral · Modo local (requiere conexión a Supabase)"
      }
      onClose={onClose}
      wide
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 360 }}>
        {messages.length > 0 && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="button"
              className="me-btn me-btn-glass me-btn-sm"
              onClick={startNewConversation}
            >
              <Plus size={13} /> Nueva conversación
            </button>
          </div>
        )}

        {statusNote && (
          <div
            className="glass-subtle"
            style={{
              padding: "12px 14px",
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              fontSize: "var(--text-xs)",
              color: "var(--warning)",
            }}
          >
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{statusNote}</span>
          </div>
        )}

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            maxHeight: "48dvh",
            overflowY: "auto",
            paddingRight: 4,
          }}
        >
          {loadingHistory ? (
            <div style={{ padding: 12, fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
              Cargando conversación reciente…
            </div>
          ) : messages.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "4px 0" }}>
              <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
                Pregunta sobre tus proyectos, tareas, suscripciones, gastos reales, objetivos o actividad.
                Cualquier creación o modificación requerirá tu confirmación explícita.
              </p>
              <div className="me-chips">
                {SUGGESTED_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="me-chip"
                    onClick={() => sendPrompt(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "88%",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div
                  className={msg.role === "user" ? "" : "glass-subtle"}
                  style={{
                    padding: "11px 15px",
                    borderRadius: "var(--radius-md)",
                    background: msg.role === "user" ? "var(--accent)" : undefined,
                    color: msg.role === "user" ? "#FFFFFF" : "var(--ink-primary)",
                    fontSize: "var(--text-sm)",
                    lineHeight: 1.55,
                    whiteSpace: msg.role === "user" ? "pre-wrap" : "normal",
                  }}
                >
                  {msg.role === "assistant"
                    ? renderFormattedMessage(msg.content)
                    : msg.content}
                </div>

                {msg.pending_action && (
                  <div
                    className="glass-surface"
                    style={{
                      padding: 14,
                      borderRadius: "var(--radius-md)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: "var(--text-xs)", fontWeight: 600, color: "var(--accent)" }}>
                      Confirmación requerida
                    </div>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 500 }}>
                      {msg.pending_action.summary}
                    </div>
                    <div
                      className="glass-subtle"
                      style={{
                        padding: "8px 10px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        fontSize: "var(--text-xs)",
                      }}
                    >
                      {getActionDetails(msg.pending_action).map((d) => (
                        <div key={d.label} style={{ display: "flex", gap: 6 }}>
                          <span style={{ color: "var(--ink-tertiary)", fontWeight: 500 }}>
                            {d.label}:
                          </span>
                          <span style={{ color: "var(--ink-primary)", wordBreak: "break-word" }}>
                            {d.value}
                          </span>
                        </div>
                      ))}
                    </div>
                    {msg.action_status === "pending" ? (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="me-btn me-btn-primary me-btn-sm"
                          disabled={confirmingId === msg.id}
                          onClick={() => handleConfirmAction(msg.id)}
                        >
                          <CheckCircle2 size={14} />
                          {confirmingId === msg.id ? "Ejecutando…" : "Confirmar acción"}
                        </button>
                        <button
                          type="button"
                          className="me-btn me-btn-glass me-btn-sm"
                          disabled={confirmingId === msg.id}
                          onClick={() => handleCancelAction(msg.id)}
                        >
                          <XCircle size={14} /> Cancelar
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`me-badge ${
                          msg.action_status === "confirmed"
                            ? "me-badge-positive"
                            : msg.action_status === "failed"
                              ? "me-badge-danger"
                              : ""
                        }`}
                        style={{ alignSelf: "flex-start" }}
                      >
                        {msg.action_status === "confirmed"
                          ? "Acción confirmada y guardada"
                          : msg.action_status === "failed"
                            ? "Error al ejecutar"
                            : "Acción cancelada"}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {sending && (
            <div
              className="glass-subtle"
              style={{
                alignSelf: "flex-start",
                padding: "10px 14px",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: "var(--text-xs)",
                color: "var(--ink-secondary)",
              }}
            >
              <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
              Consultando tus datos reales en Supabase…
            </div>
          )}
          <div ref={listEndRef} />
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            className="me-input"
            style={{ borderRadius: "var(--radius-pill)" }}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pregúntale a ME sobre tus datos…"
            disabled={sending}
          />
          <button
            type="submit"
            className="me-btn me-btn-primary"
            disabled={!input.trim() || sending}
            aria-label="Enviar mensaje"
          >
            <Send size={15} />
          </button>
        </form>
      </div>
    </GlassModal>
  );
}
