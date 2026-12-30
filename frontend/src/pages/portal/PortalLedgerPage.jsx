import React, { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

export default function PortalLedgerPage() {
  const { activeClient } = useOutletContext();
  const { invoices, payments, creditNotes, reminders } = useBilling();

  const ledgerEntries = useMemo(() => {
    if (!activeClient) return [];
    const clientInvs = invoices.filter(
      (i) => i.clientId === activeClient.id && i.computedStatus !== 'Draft'
    );
    const invIds = new Set(clientInvs.map((i) => i.id));
    const invNumMap = Object.fromEntries(clientInvs.map((i) => [i.id, i.invoiceNumber]));

    const rows = [];
    clientInvs.forEach((inv) => {
      rows.push({
        id: `led-${inv.id}`,
        date: inv.issueDate,
        type: 'Invoice',
        reference: inv.invoiceNumber,
        status: inv.computedStatus,
        debit: inv.total,
        credit: 0,
      });
    });

    payments
      .filter(p => p.status === "Confirmed")
      .filter((p) => invIds.has(p.invoiceId))
      .forEach((p) => {
        rows.push({
          id: `led-${p.id}`,
          date: p.paymentDate,
          type: 'Payment',
          reference: `${p.reference} (${invNumMap[p.invoiceId]})`,
          status: 'Paid',
          debit: 0,
          credit: Number(p.amount) || 0,
        });
      });

    creditNotes
      .filter((cn) => invIds.has(cn.invoiceId))
      .forEach((cn) => {
        rows.push({
          id: `led-${cn.id}`,
          date: cn.appliedDate || cn.date,
          type: 'Credit Note',
          reference: `${cn.creditNoteNumber} (${invNumMap[cn.invoiceId]})`,
          status: cn.status,
          debit: 0,
          credit: cn.status === 'Applied' ? Number(cn.amount) || 0 : 0,
        });
      });

    rows.sort((a, b) => new Date(a.date) - new Date(b.date));
    let running = 0;
    return rows.map((r) => {
      running = Number((running + r.debit - r.credit).toFixed(2));
      return { ...r, runningBalance: Math.max(0, running) };
    });
  }, [activeClient, invoices, payments, creditNotes]);

  const clientReminders = useMemo(() => {
    const clientInvs = invoices.filter((i) => i.clientId === activeClient?.id);
    const invMap = Object.fromEntries(clientInvs.map((i) => [i.id, i]));
    return reminders
      .filter((r) => invMap[r.invoiceId])
      .map((r) => ({
        ...r,
        invoiceNumber: invMap[r.invoiceId].invoiceNumber,
        balance: invMap[r.invoiceId].balance,
      }));
  }, [invoices, reminders, activeClient]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1e293b]">Account Ledger &amp; Reminders</h1>
        <p className="text-sm text-[#64748b] mt-0.5">
          Chronological statement of account and active payment notices.
        </p>
      </div>

      {/* Statement Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E0D4] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1e293b]">Statement of Account</h2>
          <span className="text-xs font-semibold text-[#9A5B00]">
            Pending Balance: {formatCurrency(activeClient?.outstanding || 0)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Type</th>
                <th className="px-5 py-3 font-semibold">Reference</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold text-right">Billed (+)</th>
                <th className="px-5 py-3 font-semibold text-right">Settled (-)</th>
                <th className="px-5 py-3 font-semibold text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {ledgerEntries.map((row) => (
                <tr key={row.id} className="hover:bg-amber-50/40">
                  <td className="px-5 py-3 text-[#64748b]">{formatDate(row.date)}</td>
                  <td className="px-5 py-3 font-semibold text-[#1e293b]">{row.type}</td>
                  <td className="px-5 py-3 text-[#64748b]">{row.reference}</td>
                  <td className="px-5 py-3">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="px-5 py-3 text-right text-[#1e293b] tabular-nums">
                    {row.debit > 0 ? formatCurrency(row.debit) : '—'}
                  </td>
                  <td className="px-5 py-3 text-right text-emerald-600 font-medium tabular-nums">
                    {row.credit > 0 ? formatCurrency(row.credit) : '—'}
                  </td>
                  <td className="px-5 py-3 text-right font-bold text-[#9A5B00] tabular-nums">
                    {formatCurrency(row.runningBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Due Notices */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <div className="flex items-center gap-2 mb-3">
          <Bell className="h-4 w-4 text-[#d98200]" />
          <h2 className="text-sm font-bold text-[#1e293b]">Payment Reminders &amp; Due Notices</h2>
        </div>
        <div className="space-y-2.5">
          {clientReminders.map((r) => (
            <div
              key={r.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] px-4 py-3 text-xs"
            >
              <div>
                <p className="font-semibold text-[#1e293b]">
                  {r.invoiceNumber} &bull; Scheduled {formatDate(r.reminderDate)}
                </p>
                <p className="text-[#64748b] mt-0.5">{r.note}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-[#9A5B00] tabular-nums">
                  {formatCurrency(r.balance)}
                </span>
                <StatusBadge status={r.status} />
              </div>
            </div>
          ))}
          {clientReminders.length === 0 && (
            <p className="text-xs text-[#64748b]">No payment reminders on your account.</p>
          )}
        </div>
      </div>
    </div>
  );
}
