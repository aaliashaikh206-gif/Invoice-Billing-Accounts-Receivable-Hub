import React, { useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

export default function PortalCreditNotesPage() {
  const { activeClient } = useOutletContext();
  const { invoices, creditNotes } = useBilling();

  const clientCreditNotes = useMemo(() => {
    const clientInvs = invoices.filter((i) => i.clientId === activeClient?.id);
    const invMap = Object.fromEntries(clientInvs.map((i) => [i.id, i.invoiceNumber]));
    return creditNotes
      .filter((cn) => invMap[cn.invoiceId])
      .map((cn) => ({
        ...cn,
        invoiceNumber: invMap[cn.invoiceId],
      }));
  }, [invoices, creditNotes, activeClient]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1e293b]">My Credit Notes</h1>
        <p className="text-sm text-[#64748b] mt-0.5">
          View credit adjustments issued and applied to your invoices.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Credit Note #</th>
                <th className="px-5 py-3.5 font-semibold">Date</th>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Reason</th>
                <th className="px-5 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {clientCreditNotes.map((cn) => (
                <tr key={cn.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-[#1e293b]">
                    {cn.creditNoteNumber}
                  </td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(cn.date)}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#9A5B00]">{cn.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{cn.reason}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-[#1e293b] tabular-nums">
                    {formatCurrency(cn.amount)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={cn.status} />
                  </td>
                </tr>
              ))}
              {clientCreditNotes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No credit notes have been issued to your account.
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
