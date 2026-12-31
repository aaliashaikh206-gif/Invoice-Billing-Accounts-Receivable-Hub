import React, { useMemo, useState } from 'react';
import { Plus, X, CheckCircle } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

export default function CreditNotesPage() {
  const { invoices, creditNotes, addCreditNote, applyCreditNote } = useBilling();
  const [showModal, setShowModal] = useState(false);

  const eligibleInvoices = useMemo(
    () => invoices.filter((i) => i.computedStatus !== 'Draft'),
    [invoices]
  );

  const [form, setForm] = useState({
    invoiceId: eligibleInvoices[0]?.id || '',
    date: new Date().toISOString().slice(0, 10),
    amount: 500,
    reason: 'Billing rate adjustment',
    status: 'Issued',
  });

  const enrichedNotes = useMemo(() => {
    const invMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    return creditNotes.map((cn) => ({
      ...cn,
      invoiceNumber: invMap[cn.invoiceId]?.invoiceNumber || '—',
      clientName: invMap[cn.invoiceId]?.clientName || 'Client',
    }));
  }, [creditNotes, invoices]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.invoiceId || Number(form.amount) <= 0 || !form.reason.trim()) return;
    if (!await addCreditNote(form)) return;
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Credit Notes</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Issue and apply credit adjustments against client invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Generate Credit Note
        </button>
      </div>

      {/* Credit Notes Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Credit Note #</th>
                <th className="px-5 py-3.5 font-semibold">Date</th>
                <th className="px-5 py-3.5 font-semibold">Associated Invoice</th>
                <th className="px-5 py-3.5 font-semibold">Client</th>
                <th className="px-5 py-3.5 font-semibold">Reason</th>
                <th className="px-5 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {enrichedNotes.map((cn) => (
                <tr key={cn.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-[#1e293b]">
                    {cn.creditNoteNumber}
                  </td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(cn.date)}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#9A5B00]">{cn.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#1e293b]">{cn.clientName}</td>
                  <td className="px-5 py-3.5 text-[#64748b] max-w-xs truncate">{cn.reason}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-[#1e293b] tabular-nums">
                    {formatCurrency(cn.amount)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={cn.status} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {cn.status === 'Issued' ? (
                      <button
                        type="button"
                        onClick={() => applyCreditNote(cn.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F2] border border-[#E6E0D4] hover:bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#9A5B00] cursor-pointer"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        Apply
                      </button>
                    ) : (
                      <span className="text-xs text-[#64748b]">Applied</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generate Credit Note Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <h2 className="text-base font-bold text-[#1e293b]">Generate Credit Note</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">
                  Associated Invoice
                </label>
                <select
                  value={form.invoiceId}
                  onChange={(e) => setForm((p) => ({ ...p, invoiceId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                >
                  {eligibleInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.clientName} ({formatCurrency(inv.total)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">
                    Credit Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">
                  Reason for Credit
                </label>
                <textarea
                  rows={2}
                  value={form.reason}
                  onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">Initial Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                >
                  <option value="Issued">Issued (Keep Open)</option>
                  <option value="Applied">Applied (Deduct from Invoice Balance)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#d98200] hover:bg-[#b45309] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Create Credit Note
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
