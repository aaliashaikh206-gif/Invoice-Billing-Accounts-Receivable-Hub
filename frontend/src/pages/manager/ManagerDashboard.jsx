import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarClock,
  Bell,
  Plus,
  CreditCard,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

export default function ManagerDashboard() {
  const navigate = useNavigate();
  const { invoices, payments, reminders, metrics } = useBilling();

  const pendingRemindersCount = useMemo(
    () => reminders.filter((r) => r.status === 'Pending').length,
    [reminders]
  );

  const monthlySeries = useMemo(() => {
    const months = Array.from({ length: 5 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (4 - i));
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en', { month: 'short' }) };
    });
    return months.map((m) => ({
      month: m.label,
      Invoiced: Math.round(
        invoices
          .filter((i) => i.issueDate?.startsWith(m.key) && i.computedStatus !== 'Draft')
          .reduce((s, i) => s + i.total, 0)
      ),
      Collected: Math.round(
        payments
          .filter((p) => p.status === "Confirmed" && p.paymentDate?.startsWith(m.key))
          .reduce((s, p) => s + (Number(p.amount) || 0), 0)
      ),
    }));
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

  const priorityQueue = useMemo(() => {
    return invoices
      .filter((i) => i.computedStatus !== 'Paid' && i.computedStatus !== 'Draft')
      .sort((a, b) => b.daysOverdue - a.daysOverdue)
      .slice(0, 6);
  }, [invoices]);

  return (
    <div className="space-y-6">
      {/* Manager Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/85">
            Finance &amp; AR Operations
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            Collections &amp; Receivables Workspace
          </h1>
          <p className="text-sm text-white/90 mt-1">
            Track open invoices, record client settlements, and manage overdue payment follow-ups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/manager/invoices?new=1')}
            className="inline-flex items-center gap-2 rounded-xl bg-white text-[#9A5B00] hover:bg-amber-50 px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Invoice
          </button>
          <button
            type="button"
            onClick={() => navigate('/manager/payments')}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/30 px-4 py-2.5 text-sm font-semibold transition cursor-pointer"
          >
            <CreditCard className="h-4 w-4" />
            Record Payment
          </button>
        </div>
      </div>

      {/* Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <MetricCard
          title="Total Invoiced"
          value={formatCurrency(metrics.totalInvoiced)}
          subtitle="Active issued invoices"
          icon={FileText}
          tone="stone"
        />
        <MetricCard
          title="Cash Collected"
          value={formatCurrency(metrics.totalReceived)}
          subtitle="Settled payments"
          icon={CheckCircle2}
          tone="emerald"
        />
        <MetricCard
          title="Outstanding Receivables"
          value={formatCurrency(metrics.totalOutstanding)}
          subtitle="Open balance to collect"
          icon={Clock}
          tone="amber"
        />
        <MetricCard
          title="Overdue Exposure"
          value={formatCurrency(metrics.overdueAmount)}
          subtitle={`${metrics.overdueCount} overdue invoices`}
          icon={AlertTriangle}
          tone="red"
        />
        <MetricCard
          title="Pending Reminders"
          value={`${pendingRemindersCount}`}
          subtitle="Scheduled follow-ups"
          icon={Bell}
          tone="amber"
        />
        <MetricCard
          title="Average DSO"
          value={metrics.avgDSO == null ? "N/A" : `${metrics.avgDSO} Days`}
          subtitle="Collection cycle speed"
          icon={CalendarClock}
          tone="stone"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#1e293b]">Invoiced vs. Collected</h2>
              <p className="text-xs text-[#64748b]">Monthly billing &amp; collection performance</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(val) => formatCurrency(val)}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #E6E0D4', fontSize: '12px' }}
                />
                <Bar dataKey="Invoiced" fill="#E39600" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="Collected" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col">
          <h2 className="text-base font-bold text-[#1e293b]">Invoice Status Mix</h2>
          <p className="text-xs text-[#64748b]">Current portfolio breakdown</p>
          <div className="h-48 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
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
          <div className="space-y-1.5 mt-auto pt-2 border-t border-[#E6E0D4]">
            {statusBreakdown.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 text-[#1e293b] font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-semibold text-[#64748b]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Priority AR Collection Queue */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[#1e293b]">Priority Collection Queue</h2>
            <p className="text-xs text-[#64748b]">Open &amp; overdue invoices sorted by urgency</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/manager/reminders')}
            className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
          >
            Go to Reminders
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-y border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Client</th>
                <th className="px-4 py-3 font-semibold">Due Date</th>
                <th className="px-4 py-3 font-semibold">Aging</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Pending Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {priorityQueue.map((inv) => (
                <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-4 py-3 font-semibold text-[#9A5B00]">{inv.invoiceNumber}</td>
                  <td className="px-4 py-3 font-medium text-[#1e293b]">{inv.clientName}</td>
                  <td className="px-4 py-3 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.agingBucket} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.computedStatus} />
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
