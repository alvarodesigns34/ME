import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckSquare,
  CreditCard,
  FolderKanban,
  Lightbulb,
  Search,
  Target,
  Wallet,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { formatCurrency, formatHumanDate } from "../../lib/format";
import { GlassModal } from "./GlassModal";
import type { NavSection } from "../../types/domain";

interface SpotlightSearchProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (
    section: NavSection,
    subTab?: string,
    projectId?: string,
    monthKey?: string,
  ) => void;
}

interface SearchHit {
  id: string;
  title: string;
  meta: string;
  section: NavSection;
  subTab?: string;
  projectId?: string;
  monthKey?: string;
  kind: "idea" | "project" | "task" | "goal" | "tx" | "sub" | "activity";
}

export function SpotlightSearch({
  open,
  onClose,
  onNavigate,
}: SpotlightSearchProps) {
  const {
    ideas,
    projects,
    tasks,
    goals,
    transactions,
    subscriptions,
    activities,
  } = useMeData();

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const hits: SearchHit[] = [];

    for (const p of projects) {
      if (p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) {
        hits.push({
          id: `p-${p.id}`,
          title: p.name,
          meta: `Proyecto · ${p.status}`,
          section: "proyectos",
          subTab: "proyectos",
          projectId: p.id,
          kind: "project",
        });
      }
    }

    for (const i of ideas) {
      if (
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        hits.push({
          id: `i-${i.id}`,
          title: i.title,
          meta: `Idea · ${i.category}`,
          section: "ideas",
          kind: "idea",
        });
      }
    }

    for (const t of tasks) {
      if (t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)) {
        hits.push({
          id: `t-${t.id}`,
          title: t.title,
          meta: `Tarea · ${t.is_completed ? "Completada" : "Pendiente"}`,
          section: "proyectos",
          subTab: "tareas",
          kind: "task",
        });
      }
    }

    for (const g of goals) {
      if (g.title.toLowerCase().includes(q) || g.description.toLowerCase().includes(q)) {
        hits.push({
          id: `g-${g.id}`,
          title: g.title,
          meta: `Objetivo · ${g.status}`,
          section: "proyectos",
          subTab: "objetivos",
          kind: "goal",
        });
      }
    }

    for (const s of subscriptions) {
      if (s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)) {
        hits.push({
          id: `s-${s.id}`,
          title: s.name,
          meta: `Suscripción · ${formatCurrency(s.price, s.currency)}`,
          section: "finanzas",
          subTab: "suscripciones",
          kind: "sub",
        });
      }
    }

    for (const tx of transactions) {
      if (
        tx.description.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `tx-${tx.id}`,
          title: tx.description,
          meta: `${tx.type === "income" ? "Ingreso" : "Gasto"} · ${formatCurrency(tx.amount, tx.currency)} · ${formatHumanDate(tx.transaction_date)}`,
          section: "finanzas",
          subTab: "movimientos",
          monthKey: tx.transaction_date.slice(0, 7),
          kind: "tx",
        });
      }
    }

    for (const a of activities) {
      if (a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q)) {
        hits.push({
          id: `a-${a.id}`,
          title: a.title,
          meta: `Actividad · ${formatHumanDate(a.entry_date)}`,
          section: "actividad",
          kind: "activity",
        });
      }
    }

    return hits.slice(0, 18);
  }, [activities, goals, ideas, projects, query, subscriptions, tasks, transactions]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  function openHit(hit: SearchHit) {
    onNavigate(hit.section, hit.subTab, hit.projectId, hit.monthKey);
    onClose();
  }

  const renderIcon = (kind: SearchHit["kind"]) => {
    switch (kind) {
      case "project":
        return <FolderKanban size={15} style={{ color: "var(--accent)", flexShrink: 0 }} />;
      case "idea":
        return <Lightbulb size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />;
      case "task":
        return <CheckSquare size={15} style={{ color: "var(--positive)", flexShrink: 0 }} />;
      case "goal":
        return <Target size={15} style={{ color: "var(--positive)", flexShrink: 0 }} />;
      case "sub":
        return <CreditCard size={15} style={{ color: "var(--warning)", flexShrink: 0 }} />;
      case "tx":
        return <Wallet size={15} style={{ color: "var(--accent)", flexShrink: 0 }} />;
      case "activity":
        return <Activity size={15} style={{ color: "var(--ink-secondary)", flexShrink: 0 }} />;
    }
  };

  return (
    <GlassModal
      open={open}
      title="Buscar en ME"
      subtitle="Proyectos, ideas, tareas, objetivos, finanzas y actividad"
      onClose={onClose}
    >
      <div className="me-search-bar">
        <Search size={16} style={{ color: "var(--ink-tertiary)", flexShrink: 0 }} />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (results.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSelectedIndex((prev) => (prev + 1) % results.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              const target = results[selectedIndex] ?? results[0];
              if (target) openHit(target);
            }
          }}
          placeholder="Escribe para buscar en todo tu espacio…"
        />
      </div>

      {!query.trim() ? (
        <p style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
          Consejo: en ordenador puedes abrir esta búsqueda al instante con ⌘K o Ctrl+K y moverte con ↑ ↓ y Enter.
        </p>
      ) : results.length === 0 ? (
        <p style={{ margin: "10px 0 0", fontSize: "var(--text-sm)", color: "var(--ink-secondary)" }}>
          No se encontraron coincidencias para «{query}».
        </p>
      ) : (
        <div className="me-list" style={{ maxHeight: "48dvh", overflowY: "auto" }}>
          {results.map((hit, idx) => (
            <button
              key={hit.id}
              type="button"
              className="me-row"
              style={{
                width: "100%",
                textAlign: "left",
                borderColor: idx === selectedIndex ? "var(--accent)" : undefined,
                background: idx === selectedIndex ? "var(--accent-soft)" : undefined,
              }}
              onMouseEnter={() => setSelectedIndex(idx)}
              onClick={() => openHit(hit)}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                {renderIcon(hit.kind)}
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
                    {hit.title}
                  </div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--ink-tertiary)" }}>
                    {hit.meta}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </GlassModal>
  );
}
