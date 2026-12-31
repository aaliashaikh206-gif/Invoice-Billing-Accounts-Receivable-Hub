import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IndianRupee,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarClock,
  Plus,
  CreditCard,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import MetricCard from '../../components/common/MetricCard';
import StatusBadge from '../../components/common/StatusBadge';

const STATUS_COLORS = {
  Paid: '#059669',
  'Partially Paid': '#d98200',
  Sent: '#f5b700',
  Overdue: '#dc2626',
  Draft: '#94a3b8',
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { invoices, payments, metrics } = useBilling();

  const monthlySeries = useMemo(() => {
    const months = Array.from({ length: 5 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (4 - i));
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en', { month: 'short' }) };
    });
    return months.map((m) => {
      const invoiced = invoices
        .filter((i) => i.issueDate?.startsWith(m.key) && i.computedStatus !== 'Draft')
        .reduce((s, i) => s + i.total, 0);
      const collected = payments
        .filter((p) => p.status === "Confirmed" && p.paymentDate?.startsWith(m.key))
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      return {
        month: m.label,
        Invoiced: Math.round(invoiced),
        Collected: Math.round(collected),
      };
    });
  }, [invoices, payments]);

  const statusBreakdown = useMemo(() => {
    const counts = {};
    invoices.forEach((inv) => {
      counts[inv.computedStatus] = (counts[inv.computedStatus] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: STATUS_COLORS[name] || '#d98200',
    }));
  }, [invoices]);

  const recentTransactions = useMemo(() => {
    const invMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    return payments.filter(p => p.status === "Confirmed")
      .sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate))
      .slice(0, 5)
      .map((p) => ({
        ...p,
        invoiceNumber: invMap[p.invoiceId]?.invoiceNumber || '—',
        clientName: invMap[p.invoiceId]?.clientName || 'Client',
      }));
  }, [payments, invoices]);

  const watchlist = useMemo(() => {
    return invoices
      .filter((i) => i.computedStatus !== 'Paid' && i.computedStatus !== 'Draft')
      .sort((a, b) => b.daysOverdue - a.daysOverdue)
      .slice(0, 5);
  }, [invoices]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/85">
            Financial Overview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            Accounts Receivable Command Center
          </h1>
          <p className="text-sm text-white/90 mt-1">
            Monitor billing, collections, overdue exposure, and Days Sales Outstanding in real time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/admin/invoices?new=1')}
            className="inline-flex items-center gap-2 rounded-xl bg-white text-[#9A5B00] hover:bg-amber-50 px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Invoice
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/payments')}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 px-4 py-2.5 text-sm font-semibold transition cursor-pointer"
          >
            <CreditCard className="h-4 w-4" />
            Record Payment
          </button>
        </div>
      </div>

      {/* 6 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <MetricCard
          title="Net Invoiced (incl. tax)"
          value={formatCurrency(metrics.totalRevenue)}
          subtitle="Gross invoices less applied credits"
          icon={IndianRupee}
          tone="amber"
        />
        <MetricCard
          title="Total Invoiced Amount"
          value={formatCurrency(metrics.totalInvoiced)}
          subtitle={`${invoices.filter((i) => i.computedStatus !== 'Draft').length} issued invoices`}
          icon={FileText}
          tone="stone"
        />
        <MetricCard
          title="Total Amount Received"
          value={formatCurrency(metrics.totalReceived)}
          subtitle="Collected cash to date"
          icon={CheckCircle2}
          tone="emerald"
        />
        <MetricCard
          title="Outstanding Payments"
          value={formatCurrency(metrics.totalOutstanding)}
          subtitle="Open receivables balance"
          icon={Clock}
          tone="amber"
        />
        <MetricCard
          title="Overdue Invoices"
          value={formatCurrency(metrics.overdueAmount)}
          subtitle={`${metrics.overdueCount} invoices past due`}
          icon={AlertTriangle}
          tone="red"
        />
        <MetricCard
          title="Average DSO"
          value={metrics.avgDSO == null ? "N/A" : `${metrics.avgDSO} Days`}
          subtitle="Days Sales Outstanding"
          icon={CalendarClock}
          tone="stone"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1e293b]">Monthly Invoices &amp; Collections</h2>
              <p className="text-xs text-[#64748b]">Invoiced vs. collected amounts over recent months</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#64748b]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E39600]" />
                Invoiced
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#64748b]">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Collected
              </span>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="invGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E39600" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#E39600" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E6E0D4',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Invoiced"
                  stroke="#E39600"
                  strokeWidth={2.5}
                  fill="url(#invGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="Collected"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#colGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Collection Overview */}
        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col">
          <div>
            <h2 className="text-base font-bold text-[#1e293b]">Payment Collection Overview</h2>
            <p className="text-xs text-[#64748b]">Invoice status distribution</p>
          </div>
          <div className="h-52 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={3}
                >
                  {statusBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E6E0D4', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-auto pt-2 border-t border-[#E6E0D4]">
            {statusBreakdown.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-[#1e293b] font-medium">{item.name}</span>
                </div>
                <span className="font-semibold text-[#64748b]">{item.value} invoices</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Tables: Recent Transactions + Upcoming & Overdue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Transactions */}
        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#1e293b]">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => navigate('/admin/payments')}
              className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
            >
              View all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E0D4] text-[#64748b]">
                  <th className="pb-2.5 font-semibold">Invoice</th>
                  <th className="pb-2.5 font-semibold">Client</th>
                  <th className="pb-2.5 font-semibold">Method</th>
                  <th className="pb-2.5 font-semibold">Date</th>
                  <th className="pb-2.5 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/60">
                {recentTransactions.map((t) => (
                  <tr key={t.id} className="hover:bg-amber-50/50 transition-colors">
                    <td className="py-3 font-semibold text-[#1e293b]">{t.invoiceNumber}</td>
                    <td className="py-3 text-[#64748b] truncate max-w-[140px]">{t.clientName}</td>
                    <td className="py-3 text-[#64748b]">{t.method}</td>
                    <td className="py-3 text-[#64748b]">{formatDate(t.paymentDate)}</td>
                    <td className="py-3 text-right font-semibold text-emerald-600 tabular-nums">
                      +{formatCurrency(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming and Overdue Payments */}
        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#1e293b]">Upcoming &amp; Overdue Payments</h2>
            <button
              type="button"
              onClick={() => navigate('/admin/receivables')}
              className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
            >
              Aging tracker
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E0D4] text-[#64748b]">
                  <th className="pb-2.5 font-semibold">Invoice</th>
                  <th className="pb-2.5 font-semibold">Client</th>
                  <th className="pb-2.5 font-semibold">Due Date</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/60">
                {watchlist.map((inv) => (
                  <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                    <td className="py-3 font-semibold text-[#1e293b]">{inv.invoiceNumber}</td>
                    <td className="py-3 text-[#64748b] truncate max-w-[140px]">{inv.clientName}</td>
                    <td className="py-3 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                    <td className="py-3">
                      <StatusBadge status={inv.computedStatus} />
                    </td>
                    <td className="py-3 text-right font-semibold text-[#1e293b] tabular-nums">
                      {formatCurrency(inv.balance)}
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
