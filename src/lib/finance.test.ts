import { describe, expect, it } from "vitest";
import {
  advanceSubscriptionRenewalDate,
  computeMonthlyEvolution,
  computeMonthlyFinance,
  computeSubscriptionSummary,
  computeSubscriptionTotalsByCurrency,
  getSubscriptionAnnualCost,
  getSubscriptionMonthlyCost,
  getUpcomingPaymentSchedule,
} from "./finance";
import {
  addRecurrenceDate,
  formatCurrency,
  formatShortDate,
  formatShortMonth,
  isSafeHttpsUrl,
  parseDecimalInput,
  pluralize,
} from "./format";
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

  it("excludes paused and cancelled subscriptions from active totals and detects overdue renewals", () => {
    const subs = [
      makeSub({ id: "1", price: 120, billing_frequency: "anual", status: "activa", next_renewal_date: "2026-12-30" }),
      makeSub({ id: "2", price: 15, billing_frequency: "mensual", status: "pausada", next_renewal_date: "2026-12-29" }),
      makeSub({ id: "3", price: 20, billing_frequency: "mensual", status: "cancelada", next_renewal_date: "2026-12-28" }),
      makeSub({ id: "4", price: 10, billing_frequency: "mensual", status: "activa", next_renewal_date: "2026-12-20" }),
    ];
    const summary = computeSubscriptionSummary(subs, "2026-12-27", 30, "EUR");
    expect(summary.activeCount).toBe(2);
    expect(summary.pausedCount).toBe(1);
    expect(summary.cancelledCount).toBe(1);
    expect(summary.monthlyNormalizedTotal).toBe(20);
    expect(summary.annualNormalizedTotal).toBe(240);
    expect(summary.upcomingRenewals).toHaveLength(1);
    expect(summary.upcomingRenewals[0].daysUntil).toBe(3);
    expect(summary.overdueRenewals).toHaveLength(1);
    expect(summary.overdueRenewals[0].daysUntil).toBe(-7);
  });

  it("computes realized monthly income, expenses, net balance, and isolates secondary currencies", () => {
    const txs = [
      makeTx({ id: "1", type: "income", amount: 2500, category: "Nómina", transaction_date: "2026-12-01" }),
      makeTx({ id: "2", type: "expense", amount: 800, category: "Vivienda", periodicity: "mensual", transaction_date: "2026-12-02" }),
      makeTx({ id: "3", type: "expense", amount: 200, category: "Alimentación", periodicity: "unico", transaction_date: "2026-12-15" }),
      makeTx({ id: "4", type: "expense", amount: 999, category: "Otros", transaction_date: "2026-11-15" }),
      makeTx({ id: "5", type: "expense", amount: 45, currency: "USD", category: "Software", transaction_date: "2026-12-18" }),
    ];

    const dec = computeMonthlyFinance(txs, "2026-12", "EUR");
    expect(dec.realIncome).toBe(2500);
    expect(dec.realExpenses).toBe(1000);
    expect(dec.netBalance).toBe(1500);
    expect(dec.recurringExpensesInMonth).toBe(800);
    expect(dec.hasOtherCurrencies).toBe(true);
    expect(dec.otherCurrencies).toEqual([
      { currency: "USD", income: 0, expenses: 45, net: -45 },
    ]);
    expect(dec.expensesByCategory).toEqual([
      { category: "Vivienda", amount: 800, share: 80 },
      { category: "Alimentación", amount: 200, share: 20 },
    ]);

    const evo = computeMonthlyEvolution(txs, 2, "2026-12", "EUR");
    expect(evo).toEqual([
      { monthKey: "2026-11", income: 0, expenses: 999, net: -999 },
      { monthKey: "2026-12", income: 2500, expenses: 1000, net: 1500 },
    ]);
  });

  it("builds a 60-day schedule, clamps Jan 31 -> Feb 28, and fast-forwards overdue subscriptions", () => {
    const subs = [
      makeSub({
        id: "m1",
        name: "Nube",
        price: 9.99,
        billing_frequency: "mensual",
        next_renewal_date: "2027-01-31",
        status: "activa",
      }),
      makeSub({
        id: "m2",
        name: "Dominio vencido",
        price: 12,
        billing_frequency: "mensual",
        next_renewal_date: "2026-10-15",
        status: "activa",
      }),
    ];
    const events = getUpcomingPaymentSchedule(subs, "2027-01-25", 45);
    const nubeDates = events.filter((e) => e.subscriptionId === "m1").map((e) => e.date);
    expect(nubeDates).toEqual(["2027-01-31", "2027-02-28"]);

    const overdueEvents = events.filter((e) => e.subscriptionId === "m2");
    expect(overdueEvents[0].daysUntil).toBeLessThan(0);
    expect(overdueEvents.some((e) => e.date === "2027-02-15")).toBe(true);
  });

  it("clamps end-of-month task recurrence, parses European decimals, and validates HTTPS URLs", () => {
    expect(formatCurrency(1234.5, "EUR")).toContain("€");
    expect(formatShortDate("2026-12-27")).toBe("27/12/2026");
    expect(formatShortMonth("2026-09")).toBe("Sep");
    expect(pluralize(1, "pago", "pagos")).toBe("1 pago");
    expect(pluralize(3, "pago", "pagos")).toBe("3 pagos");
    expect(parseDecimalInput("12,50")).toBe(12.5);
    expect(parseDecimalInput("1.234,56 €")).toBe(1234.56);
    expect(parseDecimalInput("9.99")).toBe(9.99);
    expect(addRecurrenceDate("2026-01-31", "mensual")).toBe("2026-02-28");
    expect(addRecurrenceDate("2028-01-31", "mensual")).toBe("2028-02-29");
    expect(addRecurrenceDate("2024-02-29", "anual")).toBe("2025-02-28");
    expect(isSafeHttpsUrl("https://images.unsplash.com/photo-1")).toBe(true);
    expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpsUrl("http://insecure.example.com")).toBe(false);
  });

  it("advances subscription renewal dates accurately and separates multi-currency totals", () => {
    expect(
      advanceSubscriptionRenewalDate(
        makeSub({ billing_frequency: "mensual", next_renewal_date: "2026-01-31" }),
      ),
    ).toBe("2026-02-28");
    expect(
      advanceSubscriptionRenewalDate(
        makeSub({ billing_frequency: "anual", next_renewal_date: "2024-02-29" }),
      ),
    ).toBe("2025-02-28");
    expect(
      advanceSubscriptionRenewalDate(
        makeSub({
          billing_frequency: "personalizada",
          custom_interval_value: 14,
          custom_interval_unit: "dias",
          next_renewal_date: "2026-12-27",
        }),
      ),
    ).toBe("2027-01-10");

    const mixed = computeSubscriptionTotalsByCurrency([
      makeSub({ id: "a", price: 120, currency: "EUR", billing_frequency: "anual", status: "activa" }),
      makeSub({ id: "b", price: 20, currency: "USD", billing_frequency: "mensual", status: "activa" }),
    ]);
    expect(mixed).toHaveLength(2);
    expect(mixed.find((m) => m.currency === "EUR")?.monthly).toBe(10);
    expect(mixed.find((m) => m.currency === "USD")?.monthly).toBe(20);
  });
});
