import React, { useMemo } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { FileText, CheckCircle2, Clock, AlertTriangle, CreditCard } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import MetricCard from '../../components/common/MetricCard';
import StatusBadge from '../../components/common/StatusBadge';

export default function PortalDashboard() {
  const navigate = useNavigate();
  const { activeClient } = useOutletContext();
  const { invoices } = useBilling();

  const clientInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.clientId === activeClient?.id && i.computedStatus !== 'Draft'
      ),
    [invoices, activeClient]
  );

  const overdueCount = useMemo(
    () => clientInvoices.filter((i) => i.computedStatus === 'Overdue').length,
    [clientInvoices]
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/85">
            Client Billing Portal
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            {activeClient?.company || 'Client Workspace'}
          </h1>
          <p className="text-sm text-white/90 mt-1">
            Review your invoices, download PDF statements, and submit external payment claims.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/portal/payments')}
          className="inline-flex items-center gap-2 rounded-xl bg-white text-[#9A5B00] hover:bg-amber-50 px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <CreditCard className="h-4 w-4" />
          Submit Payment Claim
        </button>
      </div>

      {/* 4 Client KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Total Billed"
          value={formatCurrency(activeClient?.totalInvoiced || 0)}
          subtitle={`${clientInvoices.length} issued invoices`}
          icon={FileText}
          tone="stone"
        />
        <MetricCard
          title="Total Paid"
          value={formatCurrency(activeClient?.totalPaid || 0)}
          subtitle="Payments settled"
          icon={CheckCircle2}
          tone="emerald"
        />
        <MetricCard
          title="Outstanding Balance"
          value={formatCurrency(activeClient?.outstanding || 0)}
          subtitle="Remaining balance due"
          icon={Clock}
          tone="amber"
        />
        <MetricCard
          title="Overdue Invoices"
          value={`${overdueCount}`}
          subtitle={overdueCount > 0 ? 'Action required' : 'All up to date'}
          icon={AlertTriangle}
          tone={overdueCount > 0 ? 'red' : 'emerald'}
        />
      </div>

      {/* Recent Invoices Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 sm:p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#1e293b]">Recent Invoices</h2>
          <button
            type="button"
            onClick={() => navigate('/portal/invoices')}
            className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
          >
            View all invoices
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-y border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Issue Date</th>
                <th className="px-4 py-3 font-semibold">Due Date</th>
                <th className="px-4 py-3 font-semibold text-right">Total</th>
                <th className="px-4 py-3 font-semibold text-right">Balance Due</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {clientInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-4 py-3 font-semibold text-[#9A5B00]">{inv.invoiceNumber}</td>
                  <td className="px-4 py-3 text-[#64748b]">{formatDate(inv.issueDate)}</td>
                  <td className="px-4 py-3 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                  <td className="px-4 py-3 text-right font-medium text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.total)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.balance)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.computedStatus} />
                  </td>
                </tr>
              ))}
              {clientInvoices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#64748b]">
                    No invoices have been issued to your account yet.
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
