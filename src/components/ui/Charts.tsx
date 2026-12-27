import { useEffect, useMemo, useState } from "react";
import type { MonthlyEvolutionPoint } from "../../lib/finance";
import {
  formatCurrency,
  formatMonthLabel,
  formatShortMonth,
  getTodayIso,
  pluralize,
} from "../../lib/format";
import type { ActivityEntry, CurrencyCode } from "../../types/domain";

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  tone?: "accent" | "positive" | "warning" | "light";
  label?: string;
}

export function ProgressRing({
  percent,
  size = 48,
  strokeWidth = 4.5,
  tone = "accent",
  label,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    tone === "positive"
      ? "var(--positive)"
      : tone === "warning"
        ? "var(--warning)"
        : tone === "light"
          ? "#FFFFFF"
          : "var(--accent)";

  const trackColor =
    tone === "light" ? "rgba(255, 255, 255, 0.22)" : "var(--neutral-soft)";

  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        display: "inline-grid",
        placeItems: "center",
        flexShrink: 0,
      }}
      aria-label={label ?? `${clamped}% completado`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 480ms var(--ease-spring)" }}
        />
      </svg>
      <span
        className="tabular"
        style={{
          position: "absolute",
          fontSize: size >= 54 ? 12 : 10.5,
          fontWeight: 700,
          color: tone === "light" ? "#FFFFFF" : "var(--ink-primary)",
        }}
      >
        {clamped}%
      </span>
    </div>
  );
}

interface MonthlyEvolutionChartProps {
  data: MonthlyEvolutionPoint[];
  currency: CurrencyCode;
}

export function MonthlyEvolutionChart({
  data,
  currency,
}: MonthlyEvolutionChartProps) {
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, data.length - 1));
  const lastMonthKey = data[data.length - 1]?.monthKey ?? "";

  useEffect(() => {
    setActiveIndex(Math.max(0, data.length - 1));
  }, [data.length, lastMonthKey]);

  const maxVal = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses]));
  const active = data[activeIndex] ?? data[data.length - 1];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {active && (
        <div
          className="glass-subtle"
          style={{
            padding: "11px 14px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <span style={{ fontSize: "var(--text-sm)", fontWeight: 600 }}>
            {formatMonthLabel(active.monthKey)}
          </span>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "var(--text-xs)" }}>
            <span className="tabular" style={{ color: "var(--positive)", fontWeight: 600 }}>
              Ingresos: {formatCurrency(active.income, currency)}
            </span>
            <span className="tabular" style={{ color: "var(--danger)", fontWeight: 600 }}>
              Gastos: {formatCurrency(active.expenses, currency)}
            </span>
            <span className="tabular" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
              Neto: {formatCurrency(active.net, currency)}
            </span>
          </div>
        </div>
      )}

      <div
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`,
          gap: 10,
          alignItems: "end",
          height: 176,
          paddingTop: 12,
        }}
        role="group"
        aria-label="Evolución mensual de ingresos y gastos"
      >
        {/* Subtle horizontal architectural reference guides */}
        {[25, 50, 75].map((pct) => (
          <div
            key={pct}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: `calc(${pct}% + 18px)`,
              borderTop: "0.5px dashed var(--divider)",
              pointerEvents: "none",
            }}
          />
        ))}
        {data.map((point, idx) => {
          const incomePct = Math.max(4, Math.round((point.income / maxVal) * 100));
          const expensePct = Math.max(4, Math.round((point.expenses / maxVal) * 100));
          const isSelected = idx === activeIndex;

          return (
            <button
              key={point.monthKey}
              type="button"
              onClick={() => setActiveIndex(idx)}
              onMouseEnter={() => setActiveIndex(idx)}
              aria-pressed={isSelected}
              style={{
                position: "relative",
                zIndex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                height: "100%",
                padding: "6px 2px",
                borderRadius: "var(--radius-sm)",
                background: isSelected ? "var(--hover-tint)" : "transparent",
                transition: "background-color 180ms ease",
              }}
            >
              <div
                style={{
                  flex: 1,
                  width: "100%",
                  display: "flex",
                  alignItems: "flex-end",
                  justifyContent: "center",
                  gap: 5,
                }}
              >
                <div
                  title={`Ingresos: ${formatCurrency(point.income, currency)}`}
                  style={{
                    width: "34%",
                    maxWidth: 16,
                    height: point.income > 0 ? `${incomePct}%` : "4px",
                    borderRadius: "999px",
                    background: "var(--positive)",
                    opacity: point.income > 0 ? (isSelected ? 1 : 0.68) : 0.18,
                    transition: "height 380ms var(--ease-spring), opacity 180ms ease",
                  }}
                />
                <div
                  title={`Gastos: ${formatCurrency(point.expenses, currency)}`}
                  style={{
                    width: "34%",
                    maxWidth: 16,
                    height: point.expenses > 0 ? `${expensePct}%` : "4px",
                    borderRadius: "999px",
                    background: "var(--danger)",
                    opacity: point.expenses > 0 ? (isSelected ? 1 : 0.68) : 0.18,
                    transition: "height 380ms var(--ease-spring), opacity 180ms ease",
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: isSelected ? 700 : 500,
                  color: isSelected ? "var(--ink-primary)" : "var(--ink-tertiary)",
                }}
              >
                {formatShortMonth(point.monthKey)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface CategoryBreakdownProps {
  items: Array<{ category: string; amount: number; share: number }>;
  currency: CurrencyCode;
  tone?: "danger" | "positive" | "accent";
}

export function CategoryBreakdownChart({
  items,
  currency,
  tone = "accent",
}: CategoryBreakdownProps) {
  if (items.length === 0) {
    return (
      <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--ink-tertiary)" }}>
        Aún no hay movimientos registrados en este periodo.
      </p>
    );
  }

  const colorVar =
    tone === "danger"
      ? "var(--danger)"
      : tone === "positive"
        ? "var(--positive)"
        : "var(--accent)";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {items.slice(0, 8).map((item) => (
        <div key={item.category} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 8,
              fontSize: "var(--text-sm)",
            }}
          >
            <span style={{ fontWeight: 500 }}>{item.category}</span>
            <span className="tabular" style={{ color: "var(--ink-secondary)", fontWeight: 600 }}>
              {formatCurrency(item.amount, currency)}{" "}
              <span style={{ color: "var(--ink-tertiary)", fontWeight: 400 }}>
                ({item.share.toFixed(1).replace(".", ",")}%)
              </span>
            </span>
          </div>
          <div className="me-progress-track">
            <div
              className="me-progress-fill"
              style={{ width: `${Math.max(3, item.share)}%`, background: colorVar }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

interface ActivityHeatmapProps {
  activities: ActivityEntry[];
  weeks?: number;
}

/**
 * Factual 12-week daily activity cadence heatmap (real logged entries only).
 */
export function ActivityHeatmap({ activities, weeks = 12 }: ActivityHeatmapProps) {
  const days = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const a of activities) {
      countMap.set(a.entry_date, (countMap.get(a.entry_date) ?? 0) + 1);
    }

    const totalDays = weeks * 7;
    const today = new Date();
    const list: Array<{ iso: string; count: number }> = [];
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = getTodayIso(d);
      list.push({ iso, count: countMap.get(iso) ?? 0 });
    }
    return list;
  }, [activities, weeks]);

  const activeDaysCount = days.filter((d) => d.count > 0).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
          gridTemplateRows: "repeat(7, 1fr)",
          gridAutoFlow: "column",
          gap: 4,
        }}
        role="img"
        aria-label={`Actividad diaria registrada en las últimas ${weeks} semanas`}
      >
        {days.map((d) => {
          const opacity =
            d.count === 0 ? 0.08 : d.count === 1 ? 0.42 : d.count === 2 ? 0.72 : 1;
          return (
            <div
              key={d.iso}
              title={`${d.iso}: ${pluralize(d.count, "registro", "registros")}`}
              style={{
                aspectRatio: "1",
                borderRadius: 4,
                background: d.count === 0 ? "var(--ink-primary)" : "var(--accent)",
                opacity,
              }}
            />
          );
        })}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          fontSize: "var(--text-xs)",
          color: "var(--ink-tertiary)",
        }}
      >
        <span className="tabular">
          {pluralize(activeDaysCount, "día", "días")} con actividad en las últimas {weeks} semanas
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <span>Menos</span>
          {[0.08, 0.42, 0.72, 1].map((op, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                background: i === 0 ? "var(--ink-primary)" : "var(--accent)",
                opacity: op,
              }}
            />
          ))}
          <span>Más</span>
        </span>
      </div>
    </div>
  );
}
