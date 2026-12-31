import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { IndianRupee, Clock, AlertTriangle, CalendarClock, Sparkles, Loader2 } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { api } from '../../utils/authStorage';
import { formatCurrency } from '../../utils/formatters';
import MetricCard from '../../components/common/MetricCard';

function currentMonthValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function ReportsPage() {
  const { invoices, payments, creditNotes, clients, metrics } = useBilling();
  const maxMonth = useMemo(() => currentMonthValue(), []);
  const [selectedMonth, setSelectedMonth] = useState(maxMonth);
  const [monthMetrics, setMonthMetrics] = useState(null);
  const [loadingMonth, setLoadingMonth] = useState(true);
  const [monthError, setMonthError] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [generatingSummary, setGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoadingMonth(true);
    setMonthError('');
    api(`/ai/collections-summary?month=${encodeURIComponent(selectedMonth)}`)
      .then((data) => {
        if (!cancelled) setMonthMetrics(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setMonthMetrics(null);
          setMonthError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMonth(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMonth, invoices, payments, creditNotes]);

  const handleMonthChange = (e) => {
    setSelectedMonth(e.target.value);
    setAiSummary('');
    setSummaryError('');
  };

  const handleGenerateSummary = async () => {
    if (!selectedMonth || !monthMetrics || generatingSummary) return;
    const requestedMonth = selectedMonth;
    setGeneratingSummary(true);
    setSummaryError('');
    try {
      const result = await api('/ai/collections-summary', {
        method: 'POST',
        body: { month: requestedMonth },
      });
      if (requestedMonth === selectedMonth) {
        setMonthMetrics(result.metrics);
        setAiSummary(result.summary);
      }
    } catch (err) {
      setSummaryError(`${err.message}. Showing the calculated metrics above.`);
    } finally {
      setGeneratingSummary(false);
    }
  };

  const monthlyTrends = useMemo(() => {
    const months = Array.from({ length: 5 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (4 - i));
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en', { month: 'short' }) };
    });
    return months.map((m) => ({
      month: m.label,
      Collected: Math.round(
        payments
          .filter((p) => p.status === "Confirmed" && p.paymentDate?.startsWith(m.key))
          .reduce((s, p) => s + (Number(p.amount) || 0), 0)
      ),
      Billed: Math.round(
        invoices
          .filter((i) => i.issueDate?.startsWith(m.key) && i.computedStatus !== 'Draft')
          .reduce((s, i) => s + i.total, 0)
      ),
    }));
  }, [invoices, payments]);

  const revenueBreakdown = useMemo(() => {
    const active = invoices.filter((i) => i.computedStatus !== 'Draft');
    const netSubtotal = active.reduce((s, i) => s + (i.subtotal - i.discountAmount), 0);
    const totalTax = active.reduce((s, i) => s + i.taxAmount, 0);
    return [
      { name: 'Net Billed Before Tax', value: Math.round(netSubtotal), color: '#E39600' },
      { name: 'GST / Tax', value: Math.round(totalTax), color: '#059669' },
    ];
  }, [invoices]);

  const clientOutstanding = useMemo(() => {
    return [...clients]
      .filter((c) => c.outstanding > 0)
      .sort((a, b) => b.outstanding - a.outstanding);
  }, [clients]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1e293b]">Financial Reports &amp; Analytics</h1>
        <p className="text-sm text-[#64748b] mt-0.5">
          Collection trends, revenue composition, client exposure, and DSO performance.
        </p>
      </div>

      {/* Monthly Collections Summary */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1e293b]">Monthly Collections Summary</h2>
            <p className="text-xs text-[#64748b] mt-0.5">
              Pick a month to view calculated totals and optionally generate a plain-English summary.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="collections-month" className="sr-only">
              Select Month
            </label>
            <input
              id="collections-month"
              type="month"
              value={selectedMonth}
              max={maxMonth}
              onChange={handleMonthChange}
              className="rounded-lg border border-[#E6E0D4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1e293b] focus:outline-none focus:border-[#d98200]"
            />
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={loadingMonth || !monthMetrics || generatingSummary}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#d98200] hover:bg-[#b45309] disabled:opacity-60 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {generatingSummary ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {generatingSummary ? 'Summarizing...' : 'Generate AI Summary'}
            </button>
          </div>
        </div>

        {monthError && (
          <div role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            Unable to load monthly metrics: {monthError}
          </div>
        )}

        {loadingMonth && !monthMetrics && (
          <p className="text-xs text-[#64748b]">Loading metrics for {selectedMonth}…</p>
        )}

        {monthMetrics && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
              <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3.5">
                <p className="text-[11px] font-medium text-[#64748b]">Amount Invoiced</p>
                <p className="text-lg font-bold text-[#1e293b] mt-0.5 tabular-nums">
                  {formatCurrency(monthMetrics.amountInvoiced)}
                </p>
                <p className="text-[11px] text-[#64748b] mt-0.5">
                  {monthMetrics.invoiceCount} issued in {monthMetrics.monthLabel}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3.5">
                <p className="text-[11px] font-medium text-[#64748b]">Cash Collected in Month</p>
                <p className="text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">
                  {formatCurrency(monthMetrics.amountCollected)}
                </p>
                <p className="text-[11px] text-[#64748b] mt-0.5">
                  {monthMetrics.paymentCount} confirmed payments
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3.5">
                <p className="text-[11px] font-medium text-[#64748b]">Outstanding</p>
                <p className="text-lg font-bold text-[#9A5B00] mt-0.5 tabular-nums">
                  {formatCurrency(monthMetrics.outstanding)}
                </p>
                <p className="text-[11px] text-[#64748b] mt-0.5">
                  {monthMetrics.monthLabel} invoices, as of today
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3.5">
                <p className="text-[11px] font-medium text-[#64748b]">Overdue</p>
                <p className="text-lg font-bold text-red-600 mt-0.5 tabular-nums">
                  {formatCurrency(monthMetrics.overdue)}
                </p>
                <p className="text-[11px] text-[#64748b] mt-0.5">
                  {monthMetrics.overdueCount} overdue, as of today
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-[#E6E0D4] p-3.5">
                <p className="text-[11px] font-semibold text-[#9A5B00]">Collection Rate</p>
                <p className="text-lg font-bold text-[#9A5B00] mt-0.5 tabular-nums">
                  {monthMetrics.collectionRate == null ? 'N/A' : `${monthMetrics.collectionRate}%`}
                </p>
                <p className="text-[11px] text-[#64748b] mt-0.5">
                  Paid to date on {monthMetrics.monthLabel} invoices ({formatCurrency(monthMetrics.collectedOnMonthInvoices)})
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#64748b]">
              Outstanding, overdue, and collection rate cover invoices issued in {monthMetrics.monthLabel}, as of today. Cash Collected in Month shows confirmed payments received during {monthMetrics.monthLabel}.
              {monthMetrics.creditsApplied > 0 && (
                <> Credits applied in {monthMetrics.monthLabel}: {formatCurrency(monthMetrics.creditsApplied)}.</>
              )}
            </p>
          </>
        )}

        {summaryError && (
          <div role="alert" className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {summaryError}
          </div>
        )}

        {aiSummary && (
          <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-4">
            <p className="text-[11px] font-semibold text-[#9A5B00] mb-1">
              AI Summary — {monthMetrics?.monthLabel || selectedMonth}
            </p>
            <p className="text-xs text-[#1e293b] leading-relaxed">{aiSummary}</p>
          </div>
        )}
      </div>

      {/* Top 4 Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Total Cash Collected"
          value={formatCurrency(metrics.totalReceived)}
          subtitle="All settled payments"
          icon={IndianRupee}
          tone="emerald"
        />
        <MetricCard
          title="Outstanding Receivables"
          value={formatCurrency(metrics.totalOutstanding)}
          subtitle="Pending collection"
          icon={Clock}
          tone="amber"
        />
        <MetricCard
          title="Overdue Receivables"
          value={formatCurrency(metrics.overdueAmount)}
          subtitle={`${metrics.overdueCount} overdue invoices`}
          icon={AlertTriangle}
          tone="red"
        />
        <MetricCard
          title="Days Sales Outstanding (DSO)"
          value={metrics.avgDSO == null ? "N/A" : `${metrics.avgDSO} Days`}
          subtitle="90-day receivables cycle"
          icon={CalendarClock}
          tone="stone"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
          <h2 className="text-base font-bold text-[#1e293b] mb-4">Monthly Collection Trends</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrends} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(val) => formatCurrency(val)}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #E6E0D4', fontSize: '12px' }}
                />
                <Line type="monotone" dataKey="Billed" stroke="#E39600" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="Collected" stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col">
          <h2 className="text-base font-bold text-[#1e293b] mb-1">Invoice Breakdown</h2>
          <p className="text-xs text-[#64748b] mb-3">Billed subtotal vs. tax, before credits</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={revenueBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {revenueBreakdown.map((e) => (
                    <Cell key={e.name} fill={e.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val) => formatCurrency(val)}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #E6E0D4', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-auto pt-3 border-t border-[#E6E0D4] text-xs">
            {revenueBreakdown.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-medium text-[#1e293b]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-semibold text-[#1e293b]">{formatCurrency(item.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Client-wise Outstanding Balance */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <h2 className="text-base font-bold text-[#1e293b] mb-4">
          Client-Wise Outstanding Balance
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={clientOutstanding} layout="vertical" margin={{ left: 10, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <YAxis
                  type="category"
                  dataKey="company"
                  width={150}
                  tick={{ fontSize: 11, fill: '#1e293b' }}
                />
                <Tooltip
                  formatter={(val) => formatCurrency(val)}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #E6E0D4', fontSize: '12px' }}
                />
                <Bar dataKey="outstanding" fill="#d98200" radius={[0, 6, 6, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E0D4] text-[#64748b]">
                  <th className="pb-2.5 font-semibold">Client</th>
                  <th className="pb-2.5 font-semibold text-right">Invoiced</th>
                  <th className="pb-2.5 font-semibold text-right">Paid</th>
                  <th className="pb-2.5 font-semibold text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/60">
                {clientOutstanding.map((c) => (
                  <tr key={c.id} className="hover:bg-amber-50/40">
                    <td className="py-2.5 font-medium text-[#1e293b]">{c.company}</td>
                    <td className="py-2.5 text-right text-[#64748b] tabular-nums">
                      {formatCurrency(c.totalInvoiced)}
                    </td>
                    <td className="py-2.5 text-right text-emerald-600 tabular-nums">
                      {formatCurrency(c.totalPaid)}
                    </td>
                    <td className="py-2.5 text-right font-bold text-[#9A5B00] tabular-nums">
                      {formatCurrency(c.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
