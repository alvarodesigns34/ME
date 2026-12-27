import { useEffect, useState, type FormEvent } from "react";
import { Download, LogOut, Monitor, Moon, ShieldCheck, Smartphone, Sun } from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { useTheme } from "../../context/ThemeContext";
import { GlassModal } from "../ui/GlassModal";
import type { CurrencyCode, ThemePreference } from "../../types/domain";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const {
    profile,
    user,
    isCloudConfigured,
    isLocalPreview,
    updateProfile,
    exportUserDataJson,
    signOut,
  } = useMeData();
  const { preference, setPreference } = useTheme();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [currency, setCurrency] = useState<CurrencyCode>(
    profile?.preferred_currency ?? "EUR",
  );
  const [themePref, setThemePref] = useState<ThemePreference>(preference);
  const [initialThemePref, setInitialThemePref] = useState<ThemePreference>(preference);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.display_name ?? "");
    setCurrency(profile?.preferred_currency ?? "EUR");
    setThemePref(preference);
    setInitialThemePref(preference);
    // Intentionally capture snapshot only when modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function handleCancel() {
    if (themePref !== initialThemePref) {
      setPreference(initialThemePref);
    }
    onClose();
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setPreference(themePref);
    const ok = await updateProfile({
      display_name: displayName.trim(),
      preferred_currency: currency,
      theme_preference: themePref,
    });
    if (ok) onClose();
  }

  return (
    <GlassModal
      open={open}
      title="Preferencias de ME"
      subtitle={
        isLocalPreview
          ? "Modo de prueba local (sin sincronización nube)"
          : user?.email ?? "Cuenta personal"
      }
      onClose={handleCancel}
      footer={
        <>
          <button
            type="button"
            className="me-btn me-btn-danger"
            style={{ marginRight: "auto" }}
            onClick={async () => {
              onClose();
              await signOut();
            }}
          >
            <LogOut size={15} /> {isLocalPreview ? "Salir" : "Cerrar sesión"}
          </button>
          <button type="button" className="me-btn me-btn-glass" onClick={handleCancel}>
            Cancelar
          </button>
          <button type="submit" form="settings-form" className="me-btn me-btn-primary">
            Guardar
          </button>
        </>
      }
    >
      <form id="settings-form" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <label className="me-field">
          <span className="me-label">Nombre para el saludo</span>
          <input
            className="me-input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Tu nombre"
          />
        </label>

        <div className="me-field">
          <span className="me-label">Apariencia</span>
          <div className="glass-segmented" style={{ alignSelf: "flex-start" }}>
            {(
              [
                ["system", "Sistema", Monitor],
                ["light", "Claro", Sun],
                ["dark", "Oscuro", Moon],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                className="glass-segmented-btn"
                data-active={themePref === key}
                onClick={() => {
                  setThemePref(key);
                  setPreference(key);
                }}
                style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        <label className="me-field">
          <span className="me-label">Moneda predeterminada</span>
          <select
            className="me-select"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
          >
            <option value="EUR">Euro (EUR · €)</option>
            <option value="USD">Dólar estadounidense (USD · $)</option>
            <option value="GBP">Libra esterlina (GBP · £)</option>
          </select>
        </label>

        <div
          className="glass-subtle"
          style={{ padding: 14, display: "flex", flexDirection: "column", gap: 8, fontSize: "var(--text-xs)", color: "var(--ink-secondary)" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--ink-primary)", fontWeight: 600 }}>
            <Smartphone size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />
            Instalar ME en iPhone (Safari)
          </div>
          <span>
            Pulsa el botón <strong>Compartir</strong> en Safari y elige{" "}
            <strong>Añadir a pantalla de inicio</strong> para abrir ME a pantalla completa como aplicación independiente.
          </span>
        </div>

        <button
          type="button"
          className="me-btn me-btn-glass"
          style={{
            justifyContent: "flex-start",
            maxWidth: "100%",
            minWidth: 0,
            overflow: "hidden",
          }}
          onClick={exportUserDataJson}
        >
          <Download size={15} style={{ flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            Exportar copia de seguridad (JSON)
          </span>
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: "var(--text-xs)",
            color: "var(--ink-tertiary)",
          }}
        >
          <ShieldCheck size={14} style={{ flexShrink: 0 }} />
          <span>
            {isCloudConfigured && !isLocalPreview
              ? "Cuenta autorizada · Protección bcrypt + RLS en Supabase."
              : "Ejecutándose en modo local temporal sin sincronización remota."}
          </span>
        </div>
      </form>
    </GlassModal>
  );
}
