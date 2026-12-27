import { useState } from "react";
import type { MonthlyEvolutionPoint } from "../../lib/finance";
import { formatCurrency, formatMonthLabel, formatShortMonth } from "../../lib/format";
import type { CurrencyCode } from "../../types/domain";

interface MonthlyEvolutionChartProps {
  data: MonthlyEvolutionPoint[];
  currency: CurrencyCode;
}

export function MonthlyEvolutionChart({
  data,
  currency,
}: MonthlyEvolutionChartProps) {
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, data.length - 1));
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expenses]),
  );
  const active = data[activeIndex] ?? data[data.length - 1];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {active && (
        <div
          className="glass-subtle"
          style={{
            padding: "10px 14px",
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
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`,
          gap: 10,
          alignItems: "end",
          height: 176,
          paddingTop: 12,
        }}
        role="img"
        aria-label="Evolución mensual de ingresos y gastos"
      >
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
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                height: "100%",
                padding: "4px 2px",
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
                    opacity: point.income > 0 ? (isSelected ? 1 : 0.72) : 0.2,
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
                    opacity: point.expenses > 0 ? (isSelected ? 1 : 0.72) : 0.2,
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
                ({item.share.toFixed(1)}%)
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
