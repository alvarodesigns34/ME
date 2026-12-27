import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Edit3,
  Plus,
  Repeat,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useMeData } from "../../context/MeDataContext";
import { useToast } from "../../context/ToastContext";
import {
  computeMonthlyEvolution,
  computeMonthlyFinance,
  computeSubscriptionSummary,
  computeSubscriptionTotalsByCurrency,
  getPreviousMonthKey,
  getSubscriptionAnnualCost,
  getSubscriptionMonthlyCost,
  getUpcomingPaymentSchedule,
} from "../../lib/finance";
import {
  formatCurrency,
  formatHumanDate,
  formatMonthLabel,
  getMonthKey,
  getTodayIso,
  parseDecimalInput,
  pluralize,
} from "../../lib/format";
import {
  BILLING_FREQUENCY_LABELS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_SUBSCRIPTION_CATEGORIES,
  PERIODICITY_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
} from "../../lib/labels";
import {
  CategoryBreakdownChart,
  MonthlyEvolutionChart,
} from "../../components/ui/Charts";
import { GlassModal } from "../../components/ui/GlassModal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState } from "../../components/ui/EmptyState";
import type {
  BillingFrequency,
  CurrencyCode,
  CustomIntervalUnit,
  Subscription,
  SubscriptionStatus,
  Transaction,
  TransactionPeriodicity,
  TransactionType,
} from "../../types/domain";

export type FinanceSubTab = "resumen" | "movimientos" | "suscripciones" | "calendario";

interface FinanceViewProps {
  activeSubTab: FinanceSubTab;
  onChangeSubTab: (tab: FinanceSubTab) => void;
  externalMonthKey?: string;
}

export function FinanceView({
  activeSubTab,
  onChangeSubTab,
  externalMonthKey,
}: FinanceViewProps) {
  const {
    profile,
    transactions,
    subscriptions,
    categories,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    createSubscription,
    updateSubscription,
    deleteSubscription,
    recordSubscriptionPayment,
    createCategory,
  } = useMeData();
  const { showToast } = useToast();

  const defaultCurrency: CurrencyCode = profile?.preferred_currency ?? "EUR";
  const todayIso = getTodayIso();

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => externalMonthKey ?? getMonthKey(),
  );
  const [txTypeFilter, setTxTypeFilter] = useState<"todos" | TransactionType>("todos");
  const [txSearch, setTxSearch] = useState("");
  const [subStatusFilter, setSubStatusFilter] = useState<"todas" | SubscriptionStatus>("todas");
  const [recordingSubId, setRecordingSubId] = useState<string | null>(null);

  useEffect(() => {
    if (externalMonthKey) {
      setSelectedMonth(externalMonthKey);
    }
  }, [externalMonthKey]);

  // Transaction modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>("expense");
  const [txAmount, setTxAmount] = useState("");
  const [txCurrency, setTxCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [txDescription, setTxDescription] = useState("");
  const [txCategory, setTxCategory] = useState("Alimentación");
  const [txDate, setTxDate] = useState(todayIso);
  const [txPeriodicity, setTxPeriodicity] = useState<TransactionPeriodicity>("unico");
  const [txNotes, setTxNotes] = useState("");
  const [newCustomCategory, setNewCustomCategory] = useState("");

  // Subscription modal state
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [subName, setSubName] = useState("");
  const [subDescription, setSubDescription] = useState("");
  const [subPrice, setSubPrice] = useState("");
  const [subCurrency, setSubCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [subFrequency, setSubFrequency] = useState<BillingFrequency>("mensual");
  const [subCustomValue, setSubCustomValue] = useState("2");
  const [subCustomUnit, setSubCustomUnit] = useState<CustomIntervalUnit>("meses");
  const [subRenewalDate, setSubRenewalDate] = useState(todayIso);
  const [subCategory, setSubCategory] = useState("Software");
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>("activa");
  const [subNotes, setSubNotes] = useState("");

  // Delete confirmations
  const [deleteTxTarget, setDeleteTxTarget] = useState<Transaction | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<Subscription | null>(null);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(getMonthKey(next));
  };

  const monthSummary = useMemo(
    () => computeMonthlyFinance(transactions, selectedMonth, defaultCurrency),
    [transactions, selectedMonth, defaultCurrency],
  );

  const prevMonthKey = useMemo(() => getPreviousMonthKey(selectedMonth), [selectedMonth]);
  const prevMonthSummary = useMemo(
    () => computeMonthlyFinance(transactions, prevMonthKey, defaultCurrency),
    [transactions, prevMonthKey, defaultCurrency],
  );

  const evolution = useMemo(
    () => computeMonthlyEvolution(transactions, 6, selectedMonth, defaultCurrency),
    [transactions, selectedMonth, defaultCurrency],
  );

  const subSummary = useMemo(
    () => computeSubscriptionSummary(subscriptions, todayIso, 30, defaultCurrency),
    [subscriptions, todayIso, defaultCurrency],
  );

  const subsByCurrency = useMemo(
    () => computeSubscriptionTotalsByCurrency(subscriptions),
    [subscriptions],
  );

  const upcomingSchedule = useMemo(
    () => getUpcomingPaymentSchedule(subscriptions, todayIso, 60),
    [subscriptions, todayIso],
  );

  const availableTxCategories = useMemo(() => {
    const scope = txType === "income" ? "income" : "expense";
    const defaults =
      txType === "income" ? DEFAULT_INCOME_CATEGORIES : DEFAULT_EXPENSE_CATEGORIES;
    const custom = categories.filter((c) => c.scope === scope).map((c) => c.name);
    return Array.from(new Set([...defaults, ...custom]));
  }, [categories, txType]);

  const availableSubCategories = useMemo(() => {
    const custom = categories
      .filter((c) => c.scope === "subscription")
      .map((c) => c.name);
    return Array.from(new Set([...DEFAULT_SUBSCRIPTION_CATEGORIES, ...custom]));
  }, [categories]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (!t.transaction_date.startsWith(selectedMonth)) return false;
      if (txTypeFilter !== "todos" && t.type !== txTypeFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q)
      );
    });
  }, [selectedMonth, transactions, txSearch, txTypeFilter]);

  const filteredSubscriptions = useMemo(() => {
    if (subStatusFilter === "todas") return subscriptions;
    return subscriptions.filter((s) => s.status === subStatusFilter);
  }, [subStatusFilter, subscriptions]);

  function openNewTransaction(type: TransactionType = "expense") {
    setEditingTx(null);
    setTxType(type);
    setTxAmount("");
    setTxCurrency(defaultCurrency);
    setTxDescription("");
    setTxCategory(type === "income" ? "Nómina" : "Alimentación");
    setTxDate(getTodayIso());
    setTxPeriodicity("unico");
    setTxNotes("");
    setNewCustomCategory("");
    setTxModalOpen(true);
  }

  function openEditTransaction(tx: Transaction) {
    setEditingTx(tx);
    setTxType(tx.type);
    setTxAmount(String(tx.amount).replace(".", ","));
    setTxCurrency(tx.currency);
    setTxDescription(tx.description);
    setTxCategory(tx.category);
    setTxDate(tx.transaction_date);
    setTxPeriodicity(tx.periodicity);
    setTxNotes(tx.notes);
    setNewCustomCategory("");
    setTxModalOpen(true);
  }

  async function handleSaveTransaction(e: FormEvent) {
    e.preventDefault();
    const numericAmount = parseDecimalInput(txAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast("Introduce una cantidad válida mayor que 0 (ej. 12,50).", "error");
      return;
    }
    if (!txDescription.trim()) return;

    const payload = {
      type: txType,
      amount: numericAmount,
      currency: txCurrency,
      description: txDescription.trim(),
      category: txCategory.trim() || "General",
      transaction_date: txDate,
      periodicity: txPeriodicity,
      notes: txNotes.trim(),
    };

    const ok = editingTx
      ? await updateTransaction(editingTx.id, payload)
      : Boolean(await createTransaction(payload));

    if (ok) setTxModalOpen(false);
  }

  async function handleAddCustomCategory() {
    const trimmed = newCustomCategory.trim();
    if (!trimmed) return;
    await createCategory({
      name: trimmed,
      scope: txType === "income" ? "income" : "expense",
      color: "#007AFF",
      icon: "tag",
    });
    setTxCategory(trimmed);
    setNewCustomCategory("");
  }

  function openNewSubscription() {
    setEditingSub(null);
    setSubName("");
    setSubDescription("");
    setSubPrice("");
    setSubCurrency(defaultCurrency);
    setSubFrequency("mensual");
    setSubCustomValue("2");
    setSubCustomUnit("meses");
    setSubRenewalDate(getTodayIso());
    setSubCategory("Software");
    setSubStatus("activa");
    setSubNotes("");
    setSubModalOpen(true);
  }

  function openEditSubscription(sub: Subscription) {
    setEditingSub(sub);
    setSubName(sub.name);
    setSubDescription(sub.description);
    setSubPrice(String(sub.price).replace(".", ","));
    setSubCurrency(sub.currency);
    setSubFrequency(sub.billing_frequency);
    setSubCustomValue(String(sub.custom_interval_value ?? 1));
    setSubCustomUnit(sub.custom_interval_unit ?? "meses");
    setSubRenewalDate(sub.next_renewal_date);
    setSubCategory(sub.category);
    setSubStatus(sub.status);
    setSubNotes(sub.notes);
    setSubModalOpen(true);
  }

  async function handleSaveSubscription(e: FormEvent) {
    e.preventDefault();
    const price = parseDecimalInput(subPrice);
    if (!Number.isFinite(price) || price <= 0) {
      showToast("Introduce un precio válido mayor que 0 (ej. 9,99).", "error");
      return;
    }
    if (!subName.trim()) return;

    const parsedInterval = Math.max(1, Math.round(Number(subCustomValue) || 1));

    const payload = {
      name: subName.trim(),
      description: subDescription.trim(),
      price,
      currency: subCurrency,
      billing_frequency: subFrequency,
      custom_interval_value: subFrequency === "personalizada" ? parsedInterval : null,
      custom_interval_unit: subFrequency === "personalizada" ? subCustomUnit : null,
      next_renewal_date: subRenewalDate,
      category: subCategory.trim() || "Software",
      status: subStatus,
      notes: subNotes.trim(),
    };

    const ok = editingSub
      ? await updateSubscription(editingSub.id, payload)
      : Boolean(await createSubscription(payload));

    if (ok) setSubModalOpen(false);
  }

  async function handleRecordPayment(sub: Subscription) {
    if (recordingSubId) return;
    setRecordingSubId(sub.id);
    try {
      await recordSubscriptionPayment(sub);
    } finally {
      setRecordingSubId(null);
    }
  }

  const netDelta = monthSummary.netBalance - prevMonthSummary.netBalance;
  const upcoming30Total = upcomingSchedule
    .filter((ev) => ev.daysUntil >= 0 && ev.daysUntil <= 30 && ev.currency === defaultCurrency)
    .reduce((sum, ev) => sum + ev.amount, 0);

  return (
    <div className="me-view-enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="me-page-header" style={{ marginBottom: 0 }}>
        <h1 className="me-title">Finanzas</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {activeSubTab === "suscripciones" || activeSubTab === "calendario" ? (
            <button
              type="button"
              className="me-btn me-btn-primary me-btn-sm"
              onClick={openNewSubscription}
            >
              <Plus size={15} /> Suscripción
            </button>
          ) : (
            <>
              <button
                type="button"
                className="me-btn me-btn-glass me-btn-sm"
                onClick={openNewSubscription}
              >
                <Repeat size={14} /> Suscripción
              </button>
              <button
                type="button"
                className="me-btn me-btn-primary me-btn-sm"
                onClick={() => openNewTransaction("expense")}
              >
                <Plus size={15} /> Movimiento
              </button>
            </>
          )}
        </div>
      </header>

      {/* Sub-navigation & Month Picker */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div className="glass-segmented me-finance-tabs" role="tablist" aria-label="Vistas financieras">
          {(
            [
              ["resumen", "Resumen", "Resumen"],
              ["movimientos", "Movimientos", "Movim."],
              ["suscripciones", "Suscripciones", "Suscrip."],
              ["calendario", "Calendario", "Pagos"],
            ] as Array<[FinanceSubTab, string, string]>
          ).map(([key, fullLabel, shortLabel]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeSubTab === key}
              className="glass-segmented-btn"
              data-active={activeSubTab === key}
              onClick={() => onChangeSubTab(key)}
            >
              <span className="me-tab-full">{fullLabel}</span>
              <span className="me-tab-short">{shortLabel}</span>
            </button>
          ))}
        </div>

        {(activeSubTab === "resumen" || activeSubTab === "movimientos") && (
          <div className="glass-segmented" style={{ padding: "3px 6px" }}>
            <button
              type="button"
              className="me-icon-btn"
              style={{ width: 30, height: 30, border: "none", background: "transparent" }}
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
            >
              <ChevronLeft size={16} />
            </button>
            <span
              style={{
                padding: "0 10px",
                fontSize: "var(--text-sm)",
                fontWeight: 600,
                minWidth: 130,
                textAlign: "center",
              }}
            >
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              className="me-icon-btn"
              style={{ width: 30, height: 30, border: "none", background: "transparent" }}
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* ---------------- RESUMEN ---------------- */}
      {activeSubTab === "resumen" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Signature Apple Wallet-Style Unified Balance Card */}
          <section
            className="glass-surface me-card"
            style={{ display: "flex", flexDirection: "column", gap: 18 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div>
                <div className="me-kpi-label">Balance neto real · {formatMonthLabel(selectedMonth)}</div>
                <div
                  className="me-kpi-value tabular"
                  style={{
                    fontSize: "clamp(1.9rem, 5vw, 2.35rem)",
                    color: monthSummary.netBalance < 0 ? "var(--danger)" : "var(--ink-primary)",
                  }}
                >
                  {formatCurrency(monthSummary.netBalance, defaultCurrency)}
                </div>
              </div>
              <span
                className={`me-badge tabular ${
                  netDelta > 0 ? "me-badge-positive" : netDelta < 0 ? "me-badge-danger" : ""
                }`}
              >
                {netDelta >= 0 ? "+" : ""}
                {formatCurrency(netDelta, defaultCurrency)} vs. mes ant.
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
                gap: 14,
                paddingTop: 14,
                borderTop: "0.5px solid var(--divider)",
              }}
            >
              <div>
                <div className="me-kpi-label" style={{ marginBottom: 4, justifyContent: "flex-start", gap: 5 }}>
                  <ArrowDownLeft size={13} style={{ color: "var(--positive)" }} /> Ingresos
                </div>
                <div className="tabular" style={{ fontWeight: 700, fontSize: "1.15rem", color: "var(--positive)" }}>
                  {formatCurrency(monthSummary.realIncome, defaultCurrency)}
                </div>
                <div className="me-kpi-sub">
                  Ant.: {formatCurrency(prevMonthSummary.realIncome, defaultCurrency)}
                </div>
              </div>

              <div>
                <div className="me-kpi-label" style={{ marginBottom: 4, justifyContent: "flex-start", gap: 5 }}>
                  <ArrowUpRight size={13} style={{ color: "var(--danger)" }} /> Gastos
                </div>
                <div className="tabular" style={{ fontWeight: 700, fontSize: "1.15rem", color: "var(--danger)" }}>
                  {formatCurrency(monthSummary.realExpenses, defaultCurrency)}
                </div>
                <div className="me-kpi-sub">
                  Recurrentes: {formatCurrency(monthSummary.recurringExpensesInMonth, defaultCurrency)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onChangeSubTab("suscripciones")}
                style={{ textAlign: "left", padding: 0, cursor: "pointer" }}
              >
                <div className="me-kpi-label" style={{ marginBottom: 4, justifyContent: "flex-start", gap: 5 }}>
                  <Repeat size={13} style={{ color: "var(--warning)" }} /> Suscripciones / mes
                </div>
                <div className="tabular" style={{ fontWeight: 700, fontSize: "1.15rem", color: "var(--ink-primary)" }}>
                  {formatCurrency(subSummary.monthlyNormalizedTotal, defaultCurrency)}
                </div>
                <div className="me-kpi-sub tabular">
                  {formatCurrency(subSummary.annualNormalizedTotal, defaultCurrency)}/año
                </div>
              </button>
            </div>
          </section>

          {monthSummary.hasOtherCurrencies && (
            <div
              className="glass-subtle"
              style={{
                padding: "10px 14px",
                fontSize: "var(--text-xs)",
                color: "var(--ink-secondary)",
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "center",
              }}
            >
              <strong>Otras divisas en {formatMonthLabel(selectedMonth)}:</strong>
              {monthSummary.otherCurrencies.map((oc) => (
                <span key={oc.currency} className="me-badge tabular">
                  {oc.currency}: +{formatCurrency(oc.income, oc.currency)} / −
                  {formatCurrency(oc.expenses, oc.currency)}
                </span>
              ))}
            </div>
          )}

          <div className="me-grid-2">
            <section className="glass-surface me-card">
              <div className="me-card-header">
                <h2 className="me-card-title">
                  <TrendingUp size={17} style={{ color: "var(--accent)" }} />
                  Evolución últimos 6 meses
                </h2>
                <span className="me-card-meta">Pagos reales registrados</span>
              </div>
              <MonthlyEvolutionChart data={evolution} currency={defaultCurrency} />
            </section>

            <section className="glass-surface me-card">
              <div className="me-card-header">
                <h2 className="me-card-title">Gastos por categoría</h2>
                <span className="me-card-meta">{formatMonthLabel(selectedMonth)}</span>
              </div>
              <CategoryBreakdownChart
                items={monthSummary.expensesByCategory}
                currency={defaultCurrency}
                tone="danger"
              />
            </section>
          </div>
        </div>
      )}

      {/* ---------------- MOVIMIENTOS ---------------- */}
      {activeSubTab === "movimientos" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div className="me-search-bar" style={{ flex: "1 1 220px" }}>
              <Search size={16} style={{ color: "var(--ink-tertiary)" }} />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Buscar descripción, categoría o nota…"
              />
            </div>
            <div className="me-chips">
              {(
                [
                  ["todos", "Todos"],
                  ["income", "Ingresos"],
                  ["expense", "Gastos"],
                ] as Array<["todos" | TransactionType, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="me-chip"
                  data-active={txTypeFilter === key}
                  onClick={() => setTxTypeFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <EmptyState
              icon={<Wallet size={22} />}
              title="Sin movimientos en este mes"
              description="Registra tus ingresos y gastos reales para calcular balances, categorías y comparativas mensuales."
              action={
                <button
                  type="button"
                  className="me-btn me-btn-primary"
                  onClick={() => openNewTransaction("expense")}
                >
                  <Plus size={15} /> Registrar movimiento
                </button>
              }
            />
          ) : (
            <div className="glass-surface me-card">
              <div className="me-list">
                {filteredTransactions.map((tx) => (
                  <div key={tx.id} className="me-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: "var(--text-base)" }}>
                        {tx.description}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                        <span className="me-badge">{tx.category}</span>
                        <span className="me-badge tabular">{formatHumanDate(tx.transaction_date)}</span>
                        {tx.periodicity !== "unico" && (
                          <span className="me-badge me-badge-accent">
                            {PERIODICITY_LABELS[tx.periodicity]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span
                        className="tabular"
                        style={{
                          fontWeight: 700,
                          fontSize: "var(--text-base)",
                          color: tx.type === "income" ? "var(--positive)" : "var(--danger)",
                        }}
                      >
                        {tx.type === "income" ? "+" : "−"}
                        {formatCurrency(tx.amount, tx.currency)}
                      </span>
                      <button
                        type="button"
                        className="me-icon-btn"
                        onClick={() => openEditTransaction(tx)}
                        aria-label="Editar movimiento"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="me-icon-btn"
                        onClick={() => setDeleteTxTarget(tx)}
                        aria-label="Eliminar movimiento"
                      >
                        <Trash2 size={14} style={{ color: "var(--danger)" }} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- SUSCRIPCIONES ---------------- */}
      {activeSubTab === "suscripciones" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="me-grid-3 me-kpi-3-ipad">
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Coste mensual normalizado</div>
              <div className="me-kpi-value tabular">
                {formatCurrency(subSummary.monthlyNormalizedTotal, defaultCurrency)}
              </div>
              <div className="me-kpi-sub">
                {subsByCurrency.length > 1
                  ? subsByCurrency
                      .map((c) => `${formatCurrency(c.monthly, c.currency)}/mes`)
                      .join(" · ")
                  : `Solo activas (${subSummary.activeCount}) · separado de pagos reales`}
              </div>
            </div>
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Coste anual equivalente</div>
              <div className="me-kpi-value tabular">
                {formatCurrency(subSummary.annualNormalizedTotal, defaultCurrency)}
              </div>
              <div className="me-kpi-sub">
                {pluralize(subSummary.pausedCount, "pausada", "pausadas")} ·{" "}
                {pluralize(subSummary.cancelledCount, "cancelada", "canceladas")}
              </div>
            </div>
            <div className="glass-surface me-card-compact">
              <div className="me-kpi-label">Renovaciones próximos 30 días</div>
              <div className="me-kpi-value tabular">
                {formatCurrency(upcoming30Total, defaultCurrency)}
              </div>
              <div className="me-kpi-sub">
                {pluralize(subSummary.upcomingRenewals.length, "cobro previsto", "cobros previstos")}
                {subSummary.overdueRenewals.length > 0
                  ? ` · ${pluralize(subSummary.overdueRenewals.length, "vencida", "vencidas")}`
                  : ""}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div className="me-chips">
              {(
                [
                  ["todas", "Todas"],
                  ["activa", "Activas"],
                  ["pausada", "Pausadas"],
                  ["cancelada", "Canceladas"],
                ] as Array<["todas" | SubscriptionStatus, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="me-chip"
                  data-active={subStatusFilter === key}
                  onClick={() => setSubStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="me-btn me-btn-primary me-btn-sm"
              onClick={openNewSubscription}
            >
              <Plus size={14} /> Nueva suscripción
            </button>
          </div>

          {filteredSubscriptions.length === 0 ? (
            <EmptyState
              icon={<CreditCard size={22} />}
              title="Sin suscripciones registradas"
              description="Añade tus servicios semanales, mensuales, trimestrales, anuales o personalizados para conocer su coste mensual y anual equivalente."
              action={
                <button type="button" className="me-btn me-btn-primary" onClick={openNewSubscription}>
                  <Plus size={15} /> Añadir suscripción
                </button>
              }
            />
          ) : (
            <div className="me-grid-2">
              {filteredSubscriptions.map((sub) => {
                const monthlyEq = getSubscriptionMonthlyCost(sub);
                const annualEq = getSubscriptionAnnualCost(sub);
                const isOverdue = sub.status === "activa" && sub.next_renewal_date < todayIso;
                return (
                  <article
                    key={sub.id}
                    className="glass-surface me-card"
                    style={{ display: "flex", flexDirection: "column", gap: 12 }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div>
                        <h3 style={{ margin: "0 0 4px", fontSize: "var(--text-md)" }}>{sub.name}</h3>
                        {sub.description && (
                          <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--ink-secondary)" }}>
                            {sub.description}
                          </p>
                        )}
                      </div>
                      <span
                        className={`me-badge ${
                          sub.status === "activa"
                            ? "me-badge-positive"
                            : sub.status === "pausada"
                              ? "me-badge-warning"
                              : "me-badge-danger"
                        }`}
                      >
                        {SUBSCRIPTION_STATUS_LABELS[sub.status]}
                      </span>
                    </div>

                    <div
                      className="glass-subtle"
                      style={{
                        padding: "10px 14px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "11px", color: "var(--ink-tertiary)" }}>
                          Cobro ({BILLING_FREQUENCY_LABELS[sub.billing_frequency]})
                        </div>
                        <strong className="tabular" style={{ fontSize: "1.1rem" }}>
                          {formatCurrency(sub.price, sub.currency)}
                        </strong>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div className="tabular" style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                          Equiv.: {formatCurrency(monthlyEq, sub.currency)}/mes
                        </div>
                        <div className="tabular" style={{ fontSize: "11px", color: "var(--ink-tertiary)" }}>
                          {formatCurrency(annualEq, sub.currency)}/año
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        fontSize: "var(--text-xs)",
                        color: isOverdue ? "var(--danger)" : "var(--ink-secondary)",
                      }}
                    >
                      <span>
                        {sub.category} · {isOverdue ? "Vencida:" : "Próx.:"}{" "}
                        <strong className="tabular">{formatHumanDate(sub.next_renewal_date)}</strong>
                      </span>
                      <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                        {sub.status === "activa" && (
                          <button
                            type="button"
                            className="me-btn me-btn-glass me-btn-sm"
                            disabled={recordingSubId === sub.id}
                            onClick={() => handleRecordPayment(sub)}
                            title="Registra este cobro como gasto real de hoy y avanza la próxima renovación"
                          >
                            <CheckCircle2 size={13} style={{ color: "var(--positive)" }} />
                            {recordingSubId === sub.id ? "Guardando…" : "Cobro"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="me-icon-btn"
                          onClick={() => openEditSubscription(sub)}
                          aria-label="Editar suscripción"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="me-icon-btn"
                          onClick={() => setDeleteSubTarget(sub)}
                          aria-label="Eliminar suscripción"
                        >
                          <Trash2 size={14} style={{ color: "var(--danger)" }} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------------- CALENDARIO DE PRÓXIMOS PAGOS ---------------- */}
      {activeSubTab === "calendario" && (
        <section className="glass-surface me-card">
          <div className="me-card-header">
            <h2 className="me-card-title">
              <CalendarClock size={18} style={{ color: "var(--warning)" }} />
              Próximos pagos (60 días)
            </h2>
            <span className="me-badge tabular">
              {pluralize(upcomingSchedule.length, "pago", "pagos")}
            </span>
          </div>

          {upcomingSchedule.length === 0 ? (
            <EmptyState
              icon={<CalendarClock size={22} />}
              title="Sin pagos programados en los próximos 60 días"
              description="Cuando tengas suscripciones activas con fecha de renovación próxima aparecerán organizadas aquí."
            />
          ) : (
            <div className="me-list">
              {upcomingSchedule.map((ev) => (
                <div key={ev.id} className="me-row">
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "var(--text-base)" }}>{ev.name}</div>
                    <div
                      style={{
                        fontSize: "var(--text-xs)",
                        color: ev.daysUntil < 0 ? "var(--danger)" : "var(--ink-tertiary)",
                      }}
                    >
                      {formatHumanDate(ev.date)} · {ev.category} ·{" "}
                      {ev.daysUntil < 0
                        ? `Vencido hace ${pluralize(Math.abs(ev.daysUntil), "día", "días")}`
                        : ev.daysUntil === 0
                          ? "Hoy"
                          : `En ${pluralize(ev.daysUntil, "día", "días")}`}
                    </div>
                  </div>
                  <strong className="tabular" style={{ fontSize: "var(--text-base)" }}>
                    {formatCurrency(ev.amount, ev.currency)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ---------------- TRANSACTION MODAL ---------------- */}
      <GlassModal
        open={txModalOpen}
        title={editingTx ? "Editar movimiento" : txType === "income" ? "Nuevo ingreso" : "Nuevo gasto"}
        onClose={() => setTxModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setTxModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="tx-form" className="me-btn me-btn-primary">
              Guardar
            </button>
          </>
        }
      >
        <form id="tx-form" onSubmit={handleSaveTransaction} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="glass-segmented" style={{ alignSelf: "flex-start" }}>
            <button
              type="button"
              className="glass-segmented-btn"
              data-active={txType === "expense"}
              onClick={() => setTxType("expense")}
            >
              Gasto
            </button>
            <button
              type="button"
              className="glass-segmented-btn"
              data-active={txType === "income"}
              onClick={() => setTxType("income")}
            >
              Ingreso
            </button>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Cantidad ({txCurrency})</span>
              <input
                className="me-input tabular"
                type="text"
                inputMode="decimal"
                required
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="0,00"
              />
            </label>
            <label className="me-field">
              <span className="me-label">Moneda</span>
              <select
                className="me-select"
                value={txCurrency}
                onChange={(e) => setTxCurrency(e.target.value as CurrencyCode)}
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Fecha</span>
              <input
                type="date"
                className="me-input"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
              />
            </label>
            <label className="me-field">
              <span className="me-label">Periodicidad</span>
              <select
                className="me-select"
                value={txPeriodicity}
                onChange={(e) => setTxPeriodicity(e.target.value as TransactionPeriodicity)}
              >
                {(Object.keys(PERIODICITY_LABELS) as TransactionPeriodicity[]).map((p) => (
                  <option key={p} value={p}>
                    {PERIODICITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="me-field">
            <span className="me-label">Descripción</span>
            <input
              className="me-input"
              required
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              placeholder={txType === "income" ? "Ej. Factura diseño" : "Ej. Compra semanal"}
            />
          </label>

          <label className="me-field">
            <span className="me-label">Categoría</span>
            <select
              className="me-select"
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
            >
              {availableTxCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="me-input"
              style={{ minHeight: 40 }}
              value={newCustomCategory}
              onChange={(e) => setNewCustomCategory(e.target.value)}
              placeholder="O crear categoría personalizada…"
            />
            <button
              type="button"
              className="me-btn me-btn-glass me-btn-sm"
              onClick={handleAddCustomCategory}
              disabled={!newCustomCategory.trim()}
            >
              Añadir
            </button>
          </div>

          <label className="me-field">
            <span className="me-label">Notas (opcional)</span>
            <textarea
              className="me-textarea"
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="Detalles adicionales…"
            />
          </label>
        </form>
      </GlassModal>

      {/* ---------------- SUBSCRIPTION MODAL ---------------- */}
      <GlassModal
        open={subModalOpen}
        title={editingSub ? "Editar suscripción" : "Nueva suscripción"}
        onClose={() => setSubModalOpen(false)}
        footer={
          <>
            <button type="button" className="me-btn me-btn-glass" onClick={() => setSubModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="sub-form" className="me-btn me-btn-primary">
              Guardar suscripción
            </button>
          </>
        }
      >
        <form id="sub-form" onSubmit={handleSaveSubscription} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="me-field">
            <span className="me-label">Nombre del servicio</span>
            <input
              className="me-input"
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="Ej. iCloud+, Spotify, Dominio…"
            />
          </label>

          <label className="me-field">
            <span className="me-label">Descripción breve</span>
            <input
              className="me-input"
              value={subDescription}
              onChange={(e) => setSubDescription(e.target.value)}
              placeholder="Plan o detalle"
            />
          </label>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Precio</span>
              <input
                className="me-input tabular"
                type="text"
                inputMode="decimal"
                required
                value={subPrice}
                onChange={(e) => setSubPrice(e.target.value)}
                placeholder="120,00"
              />
            </label>

            <label className="me-field">
              <span className="me-label">Moneda</span>
              <select
                className="me-select"
                value={subCurrency}
                onChange={(e) => setSubCurrency(e.target.value as CurrencyCode)}
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
          </div>

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Frecuencia de facturación</span>
              <select
                className="me-select"
                value={subFrequency}
                onChange={(e) => setSubFrequency(e.target.value as BillingFrequency)}
              >
                {(Object.keys(BILLING_FREQUENCY_LABELS) as BillingFrequency[]).map((f) => (
                  <option key={f} value={f}>
                    {BILLING_FREQUENCY_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>

            <label className="me-field">
              <span className="me-label">Próxima renovación</span>
              <input
                type="date"
                className="me-input"
                required
                value={subRenewalDate}
                onChange={(e) => setSubRenewalDate(e.target.value)}
              />
            </label>
          </div>

          {subFrequency === "personalizada" && (
            <div className="me-form-row me-form-row-2">
              <label className="me-field">
                <span className="me-label">Cada (número entero)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  className="me-input tabular"
                  value={subCustomValue}
                  onChange={(e) => setSubCustomValue(e.target.value)}
                />
              </label>
              <label className="me-field">
                <span className="me-label">Unidad</span>
                <select
                  className="me-select"
                  value={subCustomUnit}
                  onChange={(e) => setSubCustomUnit(e.target.value as CustomIntervalUnit)}
                >
                  <option value="dias">Días</option>
                  <option value="semanas">Semanas</option>
                  <option value="meses">Meses</option>
                  <option value="anos">Años</option>
                </select>
              </label>
            </div>
          )}

          <div className="me-form-row me-form-row-2">
            <label className="me-field">
              <span className="me-label">Categoría</span>
              <select
                className="me-select"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
              >
                {availableSubCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="me-field">
              <span className="me-label">Estado</span>
              <select
                className="me-select"
                value={subStatus}
                onChange={(e) => setSubStatus(e.target.value as SubscriptionStatus)}
              >
                <option value="activa">Activa</option>
                <option value="pausada">Pausada</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </label>
          </div>

          <label className="me-field">
            <span className="me-label">Notas opcionales</span>
            <textarea
              className="me-textarea"
              value={subNotes}
              onChange={(e) => setSubNotes(e.target.value)}
              placeholder="Método de pago, recordatorio de cancelación…"
            />
          </label>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTxTarget)}
        title="Eliminar movimiento"
        description={`¿Eliminar "${deleteTxTarget?.description ?? ""}"?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteTxTarget) await deleteTransaction(deleteTxTarget.id);
          setDeleteTxTarget(null);
        }}
        onCancel={() => setDeleteTxTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteSubTarget)}
        title="Eliminar suscripción"
        description={`¿Eliminar la suscripción "${deleteSubTarget?.name ?? ""}"?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          if (deleteSubTarget) await deleteSubscription(deleteSubTarget.id);
          setDeleteSubTarget(null);
        }}
        onCancel={() => setDeleteSubTarget(null)}
      />
    </div>
  );
}
