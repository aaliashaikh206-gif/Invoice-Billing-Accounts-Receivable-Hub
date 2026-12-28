import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

const BUCKETS = [
  { key: 'Current', label: 'Current (Not Due)', color: '#059669' },
  { key: '1-30 Days', label: '1–30 Days Overdue', color: '#f5b700' },
  { key: '31-60 Days', label: '31–60 Days Overdue', color: '#d98200' },
  { key: '60+ Days', label: '60+ Days Overdue', color: '#dc2626' },
];

export default function ReceivablesPage() {
  const { invoices } = useBilling();
  const [selectedBucket, setSelectedBucket] = useState('All');

  const openInvoices = useMemo(
    () => invoices.filter((i) => i.computedStatus !== 'Draft' && i.balance > 0),
    [invoices]
  );

  const bucketStats = useMemo(() => {
    return BUCKETS.map((b) => {
      const items = openInvoices.filter((i) => i.agingBucket === b.key);
      const amount = items.reduce((s, i) => s + i.balance, 0);
      return {
        ...b,
        count: items.length,
        amount: Number(amount.toFixed(2)),
      };
    });
  }, [openInvoices]);

  const visibleInvoices = useMemo(() => {
    if (selectedBucket === 'All') return openInvoices;
    return openInvoices.filter((i) => i.agingBucket === selectedBucket);
  }, [openInvoices, selectedBucket]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Accounts Receivable Tracker</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Monitor unpaid balances across 4 standard aging categories.
          </p>
        </div>
        {selectedBucket !== 'All' && (
          <button
            type="button"
            onClick={() => setSelectedBucket('All')}
            className="self-start rounded-xl border border-[#E6E0D4] bg-white hover:bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#9A5B00] cursor-pointer"
          >
            Show All Buckets
          </button>
        )}
      </div>

      {/* 4 Aging Category Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {bucketStats.map((b) => {
          const active = selectedBucket === b.key;
          return (
            <button
              key={b.key}
              type="button"
              onClick={() => setSelectedBucket(active ? 'All' : b.key)}
              className={`text-left rounded-2xl border p-5 transition-all cursor-pointer ${
                active
                  ? 'bg-gradient-to-br from-[#F5B700] via-[#E39600] to-[#C87600] text-white border-transparent shadow-md'
                  : 'bg-white text-[#1e293b] border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] hover:bg-amber-50/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-semibold ${active ? 'text-white/90' : 'text-[#64748b]'}`}>
                  {b.label}
                </span>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: active ? '#ffffff' : b.color }}
                />
              </div>
              <p className="text-2xl font-bold mt-2 tabular-nums">{formatCurrency(b.amount)}</p>
              <p className={`text-xs mt-1 ${active ? 'text-white/85' : 'text-[#64748b]'}`}>
                {b.count} open {b.count === 1 ? 'invoice' : 'invoices'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Aging Bar Chart */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <h2 className="text-base font-bold text-[#1e293b] mb-4">Receivables Aging Distribution</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bucketStats} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6E0D4" vertical={false} />
              <XAxis dataKey="key" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
              <Bar dataKey="amount" radius={[8, 8, 0, 0]} maxBarSize={64}>
                {bucketStats.map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Receivables Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Client</th>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Invoice Date</th>
                <th className="px-5 py-3.5 font-semibold">Due Date</th>
                <th className="px-5 py-3.5 font-semibold">Aging Bucket</th>
                <th className="px-5 py-3.5 font-semibold text-right">Pending Amount</th>
                <th className="px-5 py-3.5 font-semibold">Payment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {visibleInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-medium text-[#1e293b]">{inv.clientName}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#9A5B00]">{inv.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.issueDate)}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={inv.agingBucket} />
                  </td>
                  <td className="px-5 py-3.5 text-right font-bold text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.balance)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={inv.computedStatus} />
                  </td>
                </tr>
              ))}
              {visibleInvoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No open receivables in this aging category.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
