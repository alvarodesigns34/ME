import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";

interface AuthScreenProps {
  requireAccountAuthorization?: boolean;
}

export function AuthScreen({
  requireAccountAuthorization = false,
}: AuthScreenProps) {
  const {
    isCloudConfigured,
    user,
    signIn,
    signUp,
    signOut,
    verifyAccessKey,
    authorizeAccount,
    enterLocalPreview,
  } = useMeData();

  // Stage 1: Private Access Key Gate -> Stage 2: Supabase Auth
  const [gateUnlocked, setGateUnlocked] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleVerifyGate(e: FormEvent) {
    e.preventDefault();
    const trimmed = accessKey.trim();
    if (!trimmed) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (requireAccountAuthorization) {
        const res = await authorizeAccount(trimmed);
        if (!res.ok) {
          setError(res.error ?? "Clave de acceso incorrecta.");
        } else {
          setAccessKey("");
        }
        return;
      }

      const res = await verifyAccessKey(trimmed);
      if (!res.ok) {
        setError(res.error ?? "Clave de acceso incorrecta.");
      } else {
        setGateUnlocked(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const key = accessKey.trim() || undefined;
      if (mode === "signin") {
        const res = await signIn(email.trim(), password, key);
        if (res.error) {
          setError(res.error);
          return;
        }
        setAccessKey("");
      } else {
        if (password.length < 8) {
          setError("La contraseña debe tener al menos 8 caracteres.");
          return;
        }
        const res = await signUp(email.trim(), password, displayName, key);
        if (res.error) {
          setError(res.error);
          return;
        }
        if (res.needsConfirmation) {
          setNotice(
            "Cuenta creada. Confirma tu correo electrónico y, al iniciar sesión, introduce de nuevo tu clave privada para activar el acceso.",
          );
          setAccessKey("");
        } else {
          setAccessKey("");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        position: "relative",
        zIndex: 1,
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: "calc(var(--sat) + 24px) 18px calc(var(--sab) + 24px)",
      }}
    >
      <div
        className="glass-elevated me-view-enter"
        style={{
          width: "100%",
          maxWidth: 420,
          padding: "34px 26px 28px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 12,
          }}
        >
          <img
            src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
            alt="ME"
            width={72}
            height={72}
            style={{
              borderRadius: 20,
              boxShadow: "0 16px 34px -12px rgba(0, 0, 0, 0.35)",
              display: "block",
            }}
          />
          <div>
            <h1 className="me-title" style={{ fontSize: "1.75rem" }}>
              ME
            </h1>
            <p
              className="me-subtitle"
              style={{ fontSize: "var(--text-sm)", marginTop: 4 }}
            >
              {requireAccountAuthorization
                ? "Verificación de propietario requerida"
                : gateUnlocked
                  ? "Acceso desbloqueado · Identifícate"
                  : "Espacio privado protegido"}
            </p>
          </div>
        </div>

        {isCloudConfigured ? (
          requireAccountAuthorization || !gateUnlocked ? (
            <form
              onSubmit={handleVerifyGate}
              style={{ display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div
                className="glass-subtle"
                style={{
                  padding: "12px 14px",
                  fontSize: "var(--text-xs)",
                  color: "var(--ink-secondary)",
                  lineHeight: 1.5,
                  textAlign: "center",
                }}
              >
                {requireAccountAuthorization
                  ? `Sesión iniciada (${user?.email ?? ""}). Introduce la clave privada de ME para autorizar esta cuenta en Supabase y desbloquear tus datos y Mistral AI.`
                  : "Introduce tu clave privada de acceso. Se verifica criptográficamente en el servidor con bloqueo automático ante intentos fallidos."}
              </div>

              <label className="me-field">
                <span className="me-label">Clave de acceso privada</span>
                <div
                  className="me-search-bar"
                  style={{ borderRadius: "var(--radius-sm)" }}
                >
                  <KeyRound size={16} style={{ color: "var(--accent)" }} />
                  <input
                    type="password"
                    required
                    autoFocus
                    value={accessKey}
                    onChange={(e) => setAccessKey(e.target.value)}
                    placeholder="Introduce tu clave privada"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              </label>

              {error && (
                <div
                  className="me-badge me-badge-danger"
                  style={{
                    borderRadius: "var(--radius-sm)",
                    padding: "10px 12px",
                    whiteSpace: "normal",
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="me-btn me-btn-primary"
                disabled={busy || !accessKey.trim()}
                style={{ width: "100%", marginTop: 4 }}
              >
                {busy
                  ? "Verificando…"
                  : requireAccountAuthorization
                    ? "Autorizar mi cuenta"
                    : "Desbloquear acceso"}
                <ArrowRight size={16} />
              </button>

              {requireAccountAuthorization && (
                <button
                  type="button"
                  className="me-btn me-btn-ghost"
                  onClick={signOut}
                  style={{ width: "100%" }}
                >
                  <LogOut size={15} /> Cerrar sesión
                </button>
              )}
            </form>
          ) : (
            <>
              <div className="glass-segmented" style={{ alignSelf: "center" }}>
                <button
                  type="button"
                  className="glass-segmented-btn"
                  data-active={mode === "signin"}
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                    setNotice(null);
                  }}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  className="glass-segmented-btn"
                  data-active={mode === "signup"}
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setNotice(null);
                  }}
                >
                  Crear cuenta
                </button>
              </div>

              <form
                onSubmit={handleAuthSubmit}
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
              >
                {mode === "signup" && (
                  <label className="me-field">
                    <span className="me-label">Nombre visible</span>
                    <div
                      className="me-search-bar"
                      style={{ borderRadius: "var(--radius-sm)" }}
                    >
                      <User size={16} style={{ color: "var(--ink-tertiary)" }} />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="¿Cómo quieres que te salude ME?"
                        autoComplete="name"
                      />
                    </div>
                  </label>
                )}

                <label className="me-field">
                  <span className="me-label">Correo electrónico</span>
                  <div
                    className="me-search-bar"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    <Mail size={16} style={{ color: "var(--ink-tertiary)" }} />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@ejemplo.com"
                      autoComplete="email"
                    />
                  </div>
                </label>

                <label className="me-field">
                  <span className="me-label">Contraseña</span>
                  <div
                    className="me-search-bar"
                    style={{ borderRadius: "var(--radius-sm)" }}
                  >
                    <Lock size={16} style={{ color: "var(--ink-tertiary)" }} />
                    <input
                      type="password"
                      required
                      minLength={mode === "signup" ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === "signup" ? "Mínimo 8 caracteres" : "Tu contraseña"
                      }
                      autoComplete={
                        mode === "signin" ? "current-password" : "new-password"
                      }
                    />
                  </div>
                </label>

                {error && (
                  <div
                    className="me-badge me-badge-danger"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      padding: "10px 12px",
                      whiteSpace: "normal",
                    }}
                  >
                    {error}
                  </div>
                )}

                {notice && (
                  <div
                    className="me-badge me-badge-positive"
                    style={{
                      borderRadius: "var(--radius-sm)",
                      padding: "10px 12px",
                      whiteSpace: "normal",
                    }}
                  >
                    {notice}
                  </div>
                )}

                <button
                  type="submit"
                  className="me-btn me-btn-primary"
                  disabled={busy}
                  style={{ width: "100%", marginTop: 4 }}
                >
                  {busy
                    ? "Verificando…"
                    : mode === "signin"
                      ? "Entrar en ME"
                      : "Crear mi cuenta privada"}
                  <ArrowRight size={16} />
                </button>
              </form>
            </>
          )
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              className="glass-subtle"
              style={{
                padding: 16,
                fontSize: "var(--text-sm)",
                color: "var(--ink-secondary)",
                lineHeight: 1.55,
              }}
            >
              <strong
                style={{
                  color: "var(--ink-primary)",
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Backend Supabase pendiente de conexión
              </strong>
              Configura{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>
                VITE_SUPABASE_URL
              </code>{" "}
              y{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>
                VITE_SUPABASE_PUBLISHABLE_KEY
              </code>{" "}
              para activar la clave privada, PostgreSQL y Mistral AI.
            </div>
            <button
              type="button"
              className="me-btn me-btn-primary"
              onClick={enterLocalPreview}
              style={{ width: "100%" }}
            >
              Entrar en modo de prueba local
              <ArrowRight size={16} />
            </button>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            fontSize: "var(--text-xs)",
            color: "var(--ink-tertiary)",
          }}
        >
          <ShieldCheck size={14} style={{ flexShrink: 0 }} />
          <span>Acceso único protegido por bcrypt + RLS en Supabase</span>
        </div>
      </div>
    </div>
  );
}
