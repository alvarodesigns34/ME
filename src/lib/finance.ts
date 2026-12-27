import type { Subscription, Transaction } from "../types/domain";
import { diffDays, getMonthKey, getTodayIso, parseLocalDate } from "./format";

/**
 * Rounds currency figures accurately to 2 decimal places using epsilon correction.
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calculates the normalized monthly equivalent cost of a subscription.
 * Example: An annual subscription of 120 EUR -> 10.00 EUR/month.
 */
export function getSubscriptionMonthlyCost(sub: Pick<
  Subscription,
  "price" | "billing_frequency" | "custom_interval_value" | "custom_interval_unit"
>): number {
  const price = Number(sub.price);
  if (!Number.isFinite(price) || price <= 0) return 0;

  switch (sub.billing_frequency) {
    case "semanal":
      return roundMoney((price * 52) / 12);
    case "mensual":
      return roundMoney(price);
    case "trimestral":
      return roundMoney(price / 3);
    case "anual":
      return roundMoney(price / 12);
    case "personalizada": {
      const interval = Math.max(1, Number(sub.custom_interval_value) || 1);
      switch (sub.custom_interval_unit) {
        case "dias":
          return roundMoney(price * (30.4375 / interval));
        case "semanas":
          return roundMoney(((price * 52) / 12) / interval);
        case "meses":
          return roundMoney(price / interval);
        case "anos":
          return roundMoney(price / (12 * interval));
        default:
          return roundMoney(price);
      }
    }
    default:
      return roundMoney(price);
  }
}

/**
 * Calculates the normalized annual equivalent cost of a subscription.
 */
export function getSubscriptionAnnualCost(sub: Pick<
  Subscription,
  "price" | "billing_frequency" | "custom_interval_value" | "custom_interval_unit"
>): number {
  const price = Number(sub.price);
  if (!Number.isFinite(price) || price <= 0) return 0;

  switch (sub.billing_frequency) {
    case "semanal":
      return roundMoney(price * 52);
    case "mensual":
      return roundMoney(price * 12);
    case "trimestral":
      return roundMoney(price * 4);
    case "anual":
      return roundMoney(price);
    case "personalizada": {
      const interval = Math.max(1, Number(sub.custom_interval_value) || 1);
      switch (sub.custom_interval_unit) {
        case "dias":
          return roundMoney(price * (365.25 / interval));
        case "semanas":
          return roundMoney(price * (52 / interval));
        case "meses":
          return roundMoney(price * (12 / interval));
        case "anos":
          return roundMoney(price / interval);
        default:
          return roundMoney(price * 12);
      }
    }
    default:
      return roundMoney(price * 12);
  }
}

export interface SubscriptionSummary {
  activeCount: number;
  pausedCount: number;
  cancelledCount: number;
  monthlyNormalizedTotal: number;
  annualNormalizedTotal: number;
  upcomingRenewals: Array<Subscription & { daysUntil: number }>;
}

/**
 * Aggregates subscription totals strictly from active records.
 */
export function computeSubscriptionSummary(
  subscriptions: Subscription[],
  todayIso: string = getTodayIso(),
  upcomingWindowDays: number = 30,
): SubscriptionSummary {
  const active = subscriptions.filter((s) => s.status === "activa");
  const paused = subscriptions.filter((s) => s.status === "pausada");
  const cancelled = subscriptions.filter((s) => s.status === "cancelada");

  const monthlyNormalizedTotal = roundMoney(
    active.reduce((sum, s) => sum + getSubscriptionMonthlyCost(s), 0),
  );
  const annualNormalizedTotal = roundMoney(
    active.reduce((sum, s) => sum + getSubscriptionAnnualCost(s), 0),
  );

  const upcomingRenewals = active
    .map((s) => ({
      ...s,
      daysUntil: diffDays(todayIso, s.next_renewal_date),
    }))
    .filter((s) => s.daysUntil >= 0 && s.daysUntil <= upcomingWindowDays)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    activeCount: active.length,
    pausedCount: paused.length,
    cancelledCount: cancelled.length,
    monthlyNormalizedTotal,
    annualNormalizedTotal,
    upcomingRenewals,
  };
}

export interface MonthlyFinanceSummary {
  monthKey: string;
  realIncome: number;
  realExpenses: number;
  netBalance: number;
  recurringExpensesInMonth: number;
  transactionCount: number;
  expensesByCategory: Array<{ category: string; amount: number; share: number }>;
  incomeByCategory: Array<{ category: string; amount: number; share: number }>;
}

/**
 * Computes actual realized cashflow strictly from recorded transactions in a given YYYY-MM month.
 * Deliberately keeps realized payments separate from normalized subscription estimates.
 */
export function computeMonthlyFinance(
  transactions: Transaction[],
  monthKey: string = getMonthKey(),
): MonthlyFinanceSummary {
  const monthTx = transactions.filter((t) =>
    t.transaction_date.startsWith(monthKey),
  );

  let realIncome = 0;
  let realExpenses = 0;
  let recurringExpensesInMonth = 0;

  const expenseMap = new Map<string, number>();
  const incomeMap = new Map<string, number>();

  for (const tx of monthTx) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === "income") {
      realIncome += amount;
      incomeMap.set(tx.category, (incomeMap.get(tx.category) ?? 0) + amount);
    } else {
      realExpenses += amount;
      if (tx.periodicity !== "unico") {
        recurringExpensesInMonth += amount;
      }
      expenseMap.set(tx.category, (expenseMap.get(tx.category) ?? 0) + amount);
    }
  }

  realIncome = roundMoney(realIncome);
  realExpenses = roundMoney(realExpenses);
  recurringExpensesInMonth = roundMoney(recurringExpensesInMonth);

  const expensesByCategory = Array.from(expenseMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: roundMoney(amount),
      share: realExpenses > 0 ? Math.round((amount / realExpenses) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const incomeByCategory = Array.from(incomeMap.entries())
    .map(([category, amount]) => ({
      category,
      amount: roundMoney(amount),
      share: realIncome > 0 ? Math.round((amount / realIncome) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    monthKey,
    realIncome,
    realExpenses,
    netBalance: roundMoney(realIncome - realExpenses),
    recurringExpensesInMonth,
    transactionCount: monthTx.length,
    expensesByCategory,
    incomeByCategory,
  };
}

export interface MonthlyEvolutionPoint {
  monthKey: string;
  income: number;
  expenses: number;
  net: number;
}

/**
 * Builds the last N months of realized income, expenses, and net balance.
 */
export function computeMonthlyEvolution(
  transactions: Transaction[],
  monthsCount: number = 6,
  anchorMonthKey: string = getMonthKey(),
): MonthlyEvolutionPoint[] {
  const [yStr, mStr] = anchorMonthKey.split("-");
  const anchorYear = Number(yStr) || new Date().getFullYear();
  const anchorMonth = (Number(mStr) || new Date().getMonth() + 1) - 1;

  const points: MonthlyEvolutionPoint[] = [];
  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const d = new Date(anchorYear, anchorMonth - offset, 1);
    const key = getMonthKey(d);
    const summary = computeMonthlyFinance(transactions, key);
    points.push({
      monthKey: key,
      income: summary.realIncome,
      expenses: summary.realExpenses,
      net: summary.netBalance,
    });
  }
  return points;
}

/**
 * Returns the previous YYYY-MM key relative to a given YYYY-MM key.
 */
export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const d = new Date(Number(yStr), Number(mStr) - 2, 1);
  return getMonthKey(d);
}

/**
 * Generates upcoming payment occurrences for active subscriptions over the next N days.
 */
export interface UpcomingPaymentEvent {
  id: string;
  subscriptionId: string;
  name: string;
  category: string;
  amount: number;
  currency: Subscription["currency"];
  date: string;
  daysUntil: number;
}

export function getUpcomingPaymentSchedule(
  subscriptions: Subscription[],
  todayIso: string = getTodayIso(),
  horizonDays: number = 60,
): UpcomingPaymentEvent[] {
  const events: UpcomingPaymentEvent[] = [];
  const today = parseLocalDate(todayIso);
  if (!today) return events;

  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + horizonDays);

  for (const sub of subscriptions) {
    if (sub.status !== "activa") continue;
    const cursor = parseLocalDate(sub.next_renewal_date);
    if (!cursor) continue;

    let guard = 0;
    while (cursor <= endDate && guard < 24) {
      guard++;
      const iso = getTodayIso(cursor);
      const daysUntil = diffDays(todayIso, iso);
      if (daysUntil >= 0 && daysUntil <= horizonDays) {
        events.push({
          id: `${sub.id}:${iso}`,
          subscriptionId: sub.id,
          name: sub.name,
          category: sub.category,
          amount: Number(sub.price),
          currency: sub.currency,
          date: iso,
          daysUntil,
        });
      }

      // Advance cursor by subscription billing cadence
      switch (sub.billing_frequency) {
        case "semanal":
          cursor.setDate(cursor.getDate() + 7);
          break;
        case "mensual":
          cursor.setMonth(cursor.getMonth() + 1);
          break;
        case "trimestral":
          cursor.setMonth(cursor.getMonth() + 3);
          break;
        case "anual":
          cursor.setFullYear(cursor.getFullYear() + 1);
          break;
        case "personalizada": {
          const n = Math.max(1, Number(sub.custom_interval_value) || 1);
          if (sub.custom_interval_unit === "dias") cursor.setDate(cursor.getDate() + n);
          else if (sub.custom_interval_unit === "semanas") cursor.setDate(cursor.getDate() + n * 7);
          else if (sub.custom_interval_unit === "meses") cursor.setMonth(cursor.getMonth() + n);
          else if (sub.custom_interval_unit === "anos") cursor.setFullYear(cursor.getFullYear() + n);
          else cursor.setMonth(cursor.getMonth() + 1);
          break;
        }
      }
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}
