import { useState, type FormEvent } from "react";
import { ArrowRight, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useMeData } from "../../context/MeDataContext";

export function AuthScreen() {
  const { isCloudConfigured, signIn, signUp, enterLocalPreview } = useMeData();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === "signin") {
        const res = await signIn(email.trim(), password);
        if (res.error) setError(res.error);
      } else {
        if (password.length < 8) {
          setError("La contraseña debe tener al menos 8 caracteres.");
          return;
        }
        const res = await signUp(email.trim(), password, displayName);
        if (res.error) {
          setError(res.error);
        } else if (res.needsConfirmation) {
          setNotice(
            "Cuenta creada. Revisa tu correo electrónico para confirmar tu dirección antes de iniciar sesión.",
          );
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
          padding: "32px 26px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 12 }}>
          <img
            src="./icons/icon-192.png"
            alt="ME"
            width={68}
            height={68}
            style={{
              borderRadius: 20,
              boxShadow: "0 14px 32px -10px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.16)",
            }}
          />
          <div>
            <h1 className="me-title" style={{ fontSize: "1.7rem" }}>
              ME
            </h1>
            <p className="me-subtitle" style={{ fontSize: "var(--text-sm)", marginTop: 4 }}>
              Sistema operativo personal
            </p>
          </div>
        </div>

        {isCloudConfigured ? (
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

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {mode === "signup" && (
                <label className="me-field">
                  <span className="me-label">Nombre visible</span>
                  <div className="me-search-bar" style={{ borderRadius: "var(--radius-sm)" }}>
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
                <div className="me-search-bar" style={{ borderRadius: "var(--radius-sm)" }}>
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
                <div className="me-search-bar" style={{ borderRadius: "var(--radius-sm)" }}>
                  <Lock size={16} style={{ color: "var(--ink-tertiary)" }} />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  />
                </div>
              </label>

              {error && (
                <div
                  className="me-badge me-badge-danger"
                  style={{ borderRadius: "var(--radius-sm)", padding: "10px 12px", whiteSpace: "normal" }}
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  className="me-badge me-badge-positive"
                  style={{ borderRadius: "var(--radius-sm)", padding: "10px 12px", whiteSpace: "normal" }}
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
                    : "Crear mi espacio ME"}
                <ArrowRight size={16} />
              </button>
            </form>
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              className="glass-subtle"
              style={{ padding: 16, fontSize: "var(--text-sm)", color: "var(--ink-secondary)", lineHeight: 1.55 }}
            >
              <strong style={{ color: "var(--ink-primary)", display: "block", marginBottom: 6 }}>
                Backend Supabase pendiente de conexión
              </strong>
              Configura <code style={{ fontFamily: "var(--font-mono)" }}>VITE_SUPABASE_URL</code> y{" "}
              <code style={{ fontFamily: "var(--font-mono)" }}>VITE_SUPABASE_PUBLISHABLE_KEY</code> para activar
              autenticación, persistencia en PostgreSQL y el asistente con Mistral.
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
          <ShieldCheck size={14} />
          <span>Datos aislados con Row Level Security en Supabase</span>
        </div>
      </div>
    </div>
  );
}
