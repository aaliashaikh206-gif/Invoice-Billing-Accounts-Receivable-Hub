import React, { useMemo } from 'react';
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
import { DollarSign, Clock, AlertTriangle, CalendarClock } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency } from '../../utils/formatters';
import MetricCard from '../../components/common/MetricCard';

export default function ReportsPage() {
  const { invoices, payments, clients, metrics } = useBilling();

  const monthlyTrends = useMemo(() => {
    const months = [
      { key: '2026-08', label: 'Aug' },
      { key: '2026-09', label: 'Sep' },
      { key: '2026-10', label: 'Oct' },
      { key: '2026-11', label: 'Nov' },
      { key: '2026-12', label: 'Dec' },
    ];
    return months.map((m) => ({
      month: m.label,
      Collected: Math.round(
        payments
          .filter((p) => p.paymentDate?.startsWith(m.key))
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
      { name: 'Net Revenue', value: Math.round(netSubtotal), color: '#E39600' },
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

      {/* Top 4 Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Total Cash Collected"
          value={formatCurrency(metrics.totalReceived)}
          subtitle="All settled payments"
          icon={DollarSign}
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
          value={`${metrics.avgDSO} Days`}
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
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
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
          <h2 className="text-base font-bold text-[#1e293b] mb-1">Revenue Breakdown</h2>
          <p className="text-xs text-[#64748b] mb-3">Net revenue vs. GST / tax component</p>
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
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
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
