import React, { useMemo, useState } from 'react';
import { Plus, Search, X, CheckCircle2 } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

const METHODS = ['All', 'Bank Transfer', 'ACH', 'Credit Card', 'UPI', 'Cheque'];

export default function PaymentsPage() {
  const { invoices, payments, recordPayment, reviewPayment } = useBilling();
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [showModal, setShowModal] = useState(false);

  const openInvoices = useMemo(
    () => invoices.filter((i) => i.computedStatus !== 'Draft' && i.balance > 0),
    [invoices]
  );

  const [form, setForm] = useState({
    invoiceId: openInvoices[0]?.id || '',
    paymentType: 'full',
    amount: openInvoices[0]?.balance || 0,
    paymentDate: new Date().toISOString().slice(0, 10),
    method: 'Bank Transfer',
    reference: '',
  });

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === form.invoiceId),
    [invoices, form.invoiceId]
  );

  const handleInvoiceSelect = (id) => {
    const inv = invoices.find((i) => i.id === id);
    setForm((p) => ({
      ...p,
      invoiceId: id,
      paymentType: 'full',
      amount: inv ? inv.balance : 0,
    }));
  };

  const handleTypeChange = (type) => {
    setForm((p) => ({
      ...p,
      paymentType: type,
      amount: type === 'full' && selectedInvoice ? selectedInvoice.balance : p.amount,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.invoiceId || Number(form.amount) <= 0 || !form.reference.trim()) { window.alert("Enter an invoice, positive amount and payment reference."); return; }
    if (!await recordPayment({
      invoiceId: form.invoiceId,
      amount: Number(form.amount),
      paymentDate: form.paymentDate,
      method: form.method,
      reference: form.reference,
    })) return;
    setShowModal(false);
  };

  const enrichedPayments = useMemo(() => {
    const invMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    return payments
      .map((p) => {
        const inv = invMap[p.invoiceId];
        return {
          ...p,
          invoiceNumber: inv?.invoiceNumber || '—',
          clientName: inv?.clientName || 'Client',
          invoiceStatus: inv?.computedStatus || 'Paid',
          remainingBalance: inv?.balance ?? 0,
        };
      })
      .filter((p) => {
        if (methodFilter !== 'All' && p.method !== methodFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          p.invoiceNumber.toLowerCase().includes(q) ||
          p.clientName.toLowerCase().includes(q) ||
          (p.reference || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));
  }, [payments, invoices, methodFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Payment Management</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Record full or partial settlements and inspect transaction history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (openInvoices[0]) handleInvoiceSelect(openInvoices[0].id);
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Record Payment
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {METHODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                methodFilter === m
                  ? 'bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white shadow-sm'
                  : 'bg-[#FAF7F2] text-[#64748b] hover:bg-amber-50 hover:text-[#1e293b]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice, client, ref..."
            className="w-full rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] pl-9 pr-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
          />
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Reference</th>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Client</th>
                <th className="px-5 py-3.5 font-semibold">Payment Date</th>
                <th className="px-5 py-3.5 font-semibold">Method</th>
                <th className="px-5 py-3.5 font-semibold text-right">Amount</th>
                <th className="px-5 py-3.5 font-semibold text-right">Remaining Balance</th>
                <th className="px-5 py-3.5 font-semibold">Payment status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {enrichedPayments.map((p) => (
                <tr key={p.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-medium text-[#1e293b]">{p.reference}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#9A5B00]">{p.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#1e293b]">{p.clientName}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(p.paymentDate)}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{p.method}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald-600 tabular-nums">
                    {formatCurrency(p.amount)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-medium text-[#1e293b] tabular-nums">
                    {formatCurrency(p.remainingBalance)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={p.status} />
                    {p.status === 'Pending' && <div className="mt-2 flex gap-2">
                      <button className="text-emerald-700 underline" onClick={() => { if (window.confirm('Confirm funds have been received externally?')) reviewPayment(p.id, 'confirm'); }}>Confirm</button>
                      <button className="text-red-700 underline" onClick={() => reviewPayment(p.id, 'reject')}>Reject</button>
                    </div>}
                  </td>
                </tr>
              ))}
              {enrichedPayments.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No payment transactions match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <h2 className="text-base font-bold text-[#1e293b]">Record Client Payment</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {openInvoices.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <p className="text-sm font-semibold text-[#1e293b]">All issued invoices are paid!</p>
                <p className="text-xs text-[#64748b]">There are no open balances to record.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">
                    Select Open Invoice
                  </label>
                  <select
                    value={form.invoiceId}
                    onChange={(e) => handleInvoiceSelect(e.target.value)}
                    className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] px-3 py-2 text-xs text-[#1e293b]"
                  >
                    {openInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.clientName} (Due: {formatCurrency(inv.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedInvoice && (
                  <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#64748b]">Remaining Outstanding Balance</span>
                    <span className="font-bold text-[#9A5B00]">
                      {formatCurrency(selectedInvoice.balance)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTypeChange('full')}
                    className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      form.paymentType === 'full'
                        ? 'bg-gradient-to-r from-[#F5B700] to-[#C87600] text-white border-transparent'
                        : 'bg-[#FAF7F2] text-[#1e293b] border-[#E6E0D4]'
                    }`}
                  >
                    Full Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTypeChange('partial')}
                    className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      form.paymentType === 'partial'
                        ? 'bg-gradient-to-r from-[#F5B700] to-[#C87600] text-white border-transparent'
                        : 'bg-[#FAF7F2] text-[#1e293b] border-[#E6E0D4]'
                    }`}
                  >
                    Partial Payment
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={selectedInvoice?.balance}
                      value={form.amount}
                      onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">
                      Payment Date
                    </label>
                    <input
                      type="date"
                      value={form.paymentDate}
                      onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">Method</label>
                    <select
                      value={form.method}
                      onChange={(e) => setForm((p) => ({ ...p, method: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                    >
                      {METHODS.filter((m) => m !== 'All').map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">
                      Reference ID
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Bank transaction reference"
                      value={form.reference}
                      onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#d98200] hover:bg-[#b45309] py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Confirm Payment
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
