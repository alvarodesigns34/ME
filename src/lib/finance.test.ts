import { describe, expect, it } from "vitest";
import {
  computeMonthlyEvolution,
  computeMonthlyFinance,
  computeSubscriptionSummary,
  getSubscriptionAnnualCost,
  getSubscriptionMonthlyCost,
  getUpcomingPaymentSchedule,
} from "./finance";
import { addRecurrenceDate, formatCurrency, formatShortDate } from "./format";
import type { Subscription, Transaction } from "../types/domain";

function makeSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: "sub-1",
    user_id: "user-1",
    name: "Servicio",
    description: "",
    price: 120,
    currency: "EUR",
    billing_frequency: "anual",
    custom_interval_value: null,
    custom_interval_unit: null,
    next_renewal_date: "2027-01-10",
    category: "Software",
    status: "activa",
    notes: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx-1",
    user_id: "user-1",
    type: "expense",
    amount: 50,
    currency: "EUR",
    description: "Compra",
    category: "Alimentación",
    transaction_date: "2026-12-10",
    periodicity: "unico",
    notes: "",
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    ...overrides,
  };
}

describe("Finance & Subscription Calculations", () => {
  it("normalizes an annual 120 EUR subscription to exactly 10.00 EUR/month", () => {
    const annual = makeSub({ price: 120, billing_frequency: "anual" });
    expect(getSubscriptionMonthlyCost(annual)).toBe(10);
    expect(getSubscriptionAnnualCost(annual)).toBe(120);
  });

  it("normalizes weekly, monthly, quarterly, and custom subscriptions accurately", () => {
    expect(
      getSubscriptionMonthlyCost(makeSub({ price: 12, billing_frequency: "semanal" })),
    ).toBe(52);
    expect(
      getSubscriptionAnnualCost(makeSub({ price: 12, billing_frequency: "semanal" })),
    ).toBe(624);

    expect(
      getSubscriptionMonthlyCost(makeSub({ price: 30, billing_frequency: "trimestral" })),
    ).toBe(10);
    expect(
      getSubscriptionAnnualCost(makeSub({ price: 30, billing_frequency: "trimestral" })),
    ).toBe(120);

    expect(
      getSubscriptionMonthlyCost(
        makeSub({
          price: 60,
          billing_frequency: "personalizada",
          custom_interval_value: 2,
          custom_interval_unit: "meses",
        }),
      ),
    ).toBe(30);
  });

  it("excludes paused and cancelled subscriptions from active totals", () => {
    const subs = [
      makeSub({ id: "1", price: 120, billing_frequency: "anual", status: "activa", next_renewal_date: "2026-12-30" }),
      makeSub({ id: "2", price: 15, billing_frequency: "mensual", status: "pausada", next_renewal_date: "2026-12-29" }),
      makeSub({ id: "3", price: 20, billing_frequency: "mensual", status: "cancelada", next_renewal_date: "2026-12-28" }),
    ];
    const summary = computeSubscriptionSummary(subs, "2026-12-27", 30);
    expect(summary.activeCount).toBe(1);
    expect(summary.pausedCount).toBe(1);
    expect(summary.cancelledCount).toBe(1);
    expect(summary.monthlyNormalizedTotal).toBe(10);
    expect(summary.annualNormalizedTotal).toBe(120);
    expect(summary.upcomingRenewals).toHaveLength(1);
    expect(summary.upcomingRenewals[0].daysUntil).toBe(3);
  });

  it("computes realized monthly income, expenses, net balance, and category shares strictly from DB rows", () => {
    const txs = [
      makeTx({ id: "1", type: "income", amount: 2500, category: "Nómina", transaction_date: "2026-12-01" }),
      makeTx({ id: "2", type: "expense", amount: 800, category: "Vivienda", periodicity: "mensual", transaction_date: "2026-12-02" }),
      makeTx({ id: "3", type: "expense", amount: 200, category: "Alimentación", periodicity: "unico", transaction_date: "2026-12-15" }),
      // Different month should not pollute December
      makeTx({ id: "4", type: "expense", amount: 999, category: "Otros", transaction_date: "2026-11-15" }),
    ];

    const dec = computeMonthlyFinance(txs, "2026-12");
    expect(dec.realIncome).toBe(2500);
    expect(dec.realExpenses).toBe(1000);
    expect(dec.netBalance).toBe(1500);
    expect(dec.recurringExpensesInMonth).toBe(800);
    expect(dec.expensesByCategory).toEqual([
      { category: "Vivienda", amount: 800, share: 80 },
      { category: "Alimentación", amount: 200, share: 20 },
    ]);

    const evo = computeMonthlyEvolution(txs, 2, "2026-12");
    expect(evo).toEqual([
      { monthKey: "2026-11", income: 0, expenses: 999, net: -999 },
      { monthKey: "2026-12", income: 2500, expenses: 1000, net: 1500 },
    ]);
  });

  it("builds a 60-day upcoming payment schedule with multiple cycles for monthly services", () => {
    const subs = [
      makeSub({
        id: "m1",
        name: "Nube",
        price: 9.99,
        billing_frequency: "mensual",
        next_renewal_date: "2026-12-30",
        status: "activa",
      }),
    ];
    const events = getUpcomingPaymentSchedule(subs, "2026-12-27", 60);
    expect(events.length).toBe(2);
    expect(events[0].date).toBe("2026-12-30");
    expect(events[1].date).toBe("2027-01-30");
  });

  it("formats European currency, dates, and task recurrence correctly", () => {
    expect(formatCurrency(1234.5, "EUR")).toContain("€");
    expect(formatShortDate("2026-12-27")).toBe("27/12/2026");
    expect(addRecurrenceDate("2026-12-27", "semanal")).toBe("2027-01-03");
    expect(addRecurrenceDate("2026-12-27", "mensual")).toBe("2027-01-27");
  });
});
