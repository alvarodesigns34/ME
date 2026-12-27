import type { CurrencyCode, Subscription, Transaction } from "../types/domain";
import {
  addMonthsClamped,
  addYearsClamped,
  diffDays,
  getMonthKey,
  getTodayIso,
  parseLocalDate,
} from "./format";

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
      const interval = Math.max(1, Math.round(Number(sub.custom_interval_value) || 1));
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
      const interval = Math.max(1, Math.round(Number(sub.custom_interval_value) || 1));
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
  overdueRenewals: Array<Subscription & { daysUntil: number }>;
  upcomingRenewals: Array<Subscription & { daysUntil: number }>;
}

/**
 * Aggregates subscription totals strictly from active records.
 * Optionally filters normalized totals to a primary currency when requested.
 */
export function computeSubscriptionSummary(
  subscriptions: Subscription[],
  todayIso: string = getTodayIso(),
  upcomingWindowDays: number = 30,
  currencyFilter?: CurrencyCode,
): SubscriptionSummary {
  const active = subscriptions.filter((s) => s.status === "activa");
  const paused = subscriptions.filter((s) => s.status === "pausada");
  const cancelled = subscriptions.filter((s) => s.status === "cancelada");

  const activeForTotals = currencyFilter
    ? active.filter((s) => s.currency === currencyFilter)
    : active;

  const monthlyNormalizedTotal = roundMoney(
    activeForTotals.reduce((sum, s) => sum + getSubscriptionMonthlyCost(s), 0),
  );
  const annualNormalizedTotal = roundMoney(
    activeForTotals.reduce((sum, s) => sum + getSubscriptionAnnualCost(s), 0),
  );

  const withDays = active.map((s) => ({
    ...s,
    daysUntil: diffDays(todayIso, s.next_renewal_date),
  }));

  const overdueRenewals = withDays
    .filter((s) => s.daysUntil < 0)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const upcomingRenewals = withDays
    .filter((s) => s.daysUntil >= 0 && s.daysUntil <= upcomingWindowDays)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  return {
    activeCount: active.length,
    pausedCount: paused.length,
    cancelledCount: cancelled.length,
    monthlyNormalizedTotal,
    annualNormalizedTotal,
    overdueRenewals,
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
  hasOtherCurrencies: boolean;
  otherCurrencies: Array<{
    currency: CurrencyCode;
    income: number;
    expenses: number;
    net: number;
  }>;
  expensesByCategory: Array<{ category: string; amount: number; share: number }>;
  incomeByCategory: Array<{ category: string; amount: number; share: number }>;
}

/**
 * Computes actual realized cashflow strictly from recorded transactions in a given YYYY-MM month.
 * When `primaryCurrency` is supplied, primary totals never conflate different currencies, and any
 * other-currency transactions in the month are surfaced separately in `otherCurrencies`.
 */
export function computeMonthlyFinance(
  transactions: Transaction[],
  monthKey: string = getMonthKey(),
  primaryCurrency?: CurrencyCode,
): MonthlyFinanceSummary {
  const allMonthTx = transactions.filter((t) =>
    t.transaction_date.startsWith(monthKey),
  );

  const primaryTx = primaryCurrency
    ? allMonthTx.filter((t) => t.currency === primaryCurrency)
    : allMonthTx;
  const secondaryTx = primaryCurrency
    ? allMonthTx.filter((t) => t.currency !== primaryCurrency)
    : [];

  let realIncome = 0;
  let realExpenses = 0;
  let recurringExpensesInMonth = 0;

  const expenseMap = new Map<string, number>();
  const incomeMap = new Map<string, number>();

  for (const tx of primaryTx) {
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

  const otherMap = new Map<CurrencyCode, { income: number; expenses: number }>();
  for (const tx of secondaryTx) {
    const amount = Number(tx.amount) || 0;
    const prev = otherMap.get(tx.currency) ?? { income: 0, expenses: 0 };
    if (tx.type === "income") prev.income += amount;
    else prev.expenses += amount;
    otherMap.set(tx.currency, prev);
  }

  const otherCurrencies = Array.from(otherMap.entries()).map(([currency, v]) => ({
    currency,
    income: roundMoney(v.income),
    expenses: roundMoney(v.expenses),
    net: roundMoney(v.income - v.expenses),
  }));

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
    transactionCount: allMonthTx.length,
    hasOtherCurrencies: otherCurrencies.length > 0,
    otherCurrencies,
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
  primaryCurrency?: CurrencyCode,
): MonthlyEvolutionPoint[] {
  const [yStr, mStr] = anchorMonthKey.split("-");
  const anchorYear = Number(yStr) || new Date().getFullYear();
  const anchorMonth = (Number(mStr) || new Date().getMonth() + 1) - 1;

  const points: MonthlyEvolutionPoint[] = [];
  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const d = new Date(anchorYear, anchorMonth - offset, 1);
    const key = getMonthKey(d);
    const summary = computeMonthlyFinance(transactions, key, primaryCurrency);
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

function advanceDateByBillingCycle(
  date: Date,
  sub: Pick<
    Subscription,
    "billing_frequency" | "custom_interval_value" | "custom_interval_unit"
  >,
): Date {
  switch (sub.billing_frequency) {
    case "semanal":
      return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7);
    case "mensual":
      return addMonthsClamped(date, 1);
    case "trimestral":
      return addMonthsClamped(date, 3);
    case "anual":
      return addYearsClamped(date, 1);
    case "personalizada": {
      const n = Math.max(1, Math.round(Number(sub.custom_interval_value) || 1));
      if (sub.custom_interval_unit === "dias") {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
      }
      if (sub.custom_interval_unit === "semanas") {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n * 7);
      }
      if (sub.custom_interval_unit === "meses") {
        return addMonthsClamped(date, n);
      }
      if (sub.custom_interval_unit === "anos") {
        return addYearsClamped(date, n);
      }
      return addMonthsClamped(date, 1);
    }
    default:
      return addMonthsClamped(date, 1);
  }
}

/**
 * Generates upcoming payment occurrences for active subscriptions over the next N days.
 * Includes overdue renewals and fast-forwards stale past-due cursors cleanly.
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

  const endDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + horizonDays,
  );

  for (const sub of subscriptions) {
    if (sub.status !== "activa") continue;
    let cursor = parseLocalDate(sub.next_renewal_date);
    if (!cursor) continue;

    // If next_renewal_date is overdue, include it once as an overdue event,
    // then fast-forward to the first occurrence >= today so future renewals remain visible.
    const initialDaysUntil = diffDays(todayIso, getTodayIso(cursor));
    if (initialDaysUntil < 0) {
      const overdueIso = getTodayIso(cursor);
      events.push({
        id: `${sub.id}:${overdueIso}`,
        subscriptionId: sub.id,
        name: sub.name,
        category: sub.category,
        amount: Number(sub.price),
        currency: sub.currency,
        date: overdueIso,
        daysUntil: initialDaysUntil,
      });

      let ffGuard = 0;
      while (cursor < today && ffGuard < 500) {
        ffGuard++;
        cursor = advanceDateByBillingCycle(cursor, sub);
      }
    }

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

      cursor = advanceDateByBillingCycle(cursor, sub);
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Advances a subscription's next_renewal_date by one full billing cycle (day-clamped).
 */
export function advanceSubscriptionRenewalDate(
  sub: Pick<
    Subscription,
    "next_renewal_date" | "billing_frequency" | "custom_interval_value" | "custom_interval_unit"
  >,
): string {
  const base = parseLocalDate(sub.next_renewal_date) ?? new Date();
  const next = advanceDateByBillingCycle(base, sub);
  return getTodayIso(next);
}

/**
 * Groups active subscriptions normalized monthly totals by currency so mixed currencies are never silently conflated.
 */
export function computeSubscriptionTotalsByCurrency(
  subscriptions: Subscription[],
): Array<{ currency: Subscription["currency"]; monthly: number; annual: number; count: number }> {
  const map = new Map<Subscription["currency"], { monthly: number; annual: number; count: number }>();
  for (const sub of subscriptions) {
    if (sub.status !== "activa") continue;
    const prev = map.get(sub.currency) ?? { monthly: 0, annual: 0, count: 0 };
    map.set(sub.currency, {
      monthly: roundMoney(prev.monthly + getSubscriptionMonthlyCost(sub)),
      annual: roundMoney(prev.annual + getSubscriptionAnnualCost(sub)),
      count: prev.count + 1,
    });
  }
  return Array.from(map.entries()).map(([currency, stats]) => ({
    currency,
    ...stats,
  }));
}

