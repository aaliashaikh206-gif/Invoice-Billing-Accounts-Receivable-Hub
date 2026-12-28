import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { CreditCard, CheckCircle2, X } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

const PAYMENT_METHODS = ['Bank Transfer', 'Credit Card', 'ACH', 'UPI'];

export default function PortalPaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeClient } = useOutletContext();
  const { invoices, payments, recordPayment } = useBilling();

  const [showModal, setShowModal] = useState(false);

  const clientInvoices = useMemo(
    () =>
      invoices.filter(
        (i) => i.clientId === activeClient?.id && i.computedStatus !== 'Draft'
      ),
    [invoices, activeClient]
  );

  const openInvoices = useMemo(
    () => clientInvoices.filter((i) => i.balance > 0),
    [clientInvoices]
  );

  const [form, setForm] = useState({
    invoiceId: openInvoices[0]?.id || '',
    paymentType: 'full',
    amount: openInvoices[0]?.balance || 0,
    method: 'Bank Transfer',
  });

  useEffect(() => {
    const invParam = searchParams.get('invoice');
    if (invParam && openInvoices.some((i) => i.id === invParam)) {
      const target = openInvoices.find((i) => i.id === invParam);
      setForm({
        invoiceId: target.id,
        paymentType: 'full',
        amount: target.balance,
        method: 'Bank Transfer',
      });
      setShowModal(true);
      setSearchParams({});
    }
  }, [searchParams, openInvoices, setSearchParams]);

  const selectedInvoice = useMemo(
    () => openInvoices.find((i) => i.id === form.invoiceId) || openInvoices[0],
    [openInvoices, form.invoiceId]
  );

  const clientPayments = useMemo(() => {
    const invMap = Object.fromEntries(clientInvoices.map((i) => [i.id, i]));
    return payments
      .filter((p) => invMap[p.invoiceId])
      .map((p) => ({
        ...p,
        invoiceNumber: invMap[p.invoiceId].invoiceNumber,
        invoiceStatus: invMap[p.invoiceId].computedStatus,
        remainingBalance: invMap[p.invoiceId].balance,
      }))
      .sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));
  }, [payments, clientInvoices]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedInvoice || Number(form.amount) <= 0) return;
    recordPayment({
      invoiceId: selectedInvoice.id,
      amount: Math.min(Number(form.amount), selectedInvoice.balance),
      paymentDate: new Date().toISOString().slice(0, 10),
      method: form.method,
    });
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Pay &amp; Payment History</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Settle open invoices and review your payment receipts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (openInvoices[0]) {
              setForm({
                invoiceId: openInvoices[0].id,
                paymentType: 'full',
                amount: openInvoices[0].balance,
                method: 'Bank Transfer',
              });
            }
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <CreditCard className="h-4 w-4" />
          Pay Open Invoice
        </button>
      </div>

      {/* Payment History Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Receipt Ref</th>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Payment Date</th>
                <th className="px-5 py-3.5 font-semibold">Method</th>
                <th className="px-5 py-3.5 font-semibold text-right">Amount Paid</th>
                <th className="px-5 py-3.5 font-semibold text-right">Remaining</th>
                <th className="px-5 py-3.5 font-semibold">Invoice Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {clientPayments.map((p) => (
                <tr key={p.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-medium text-[#1e293b]">{p.reference}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#9A5B00]">{p.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(p.paymentDate)}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{p.method}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald-600 tabular-nums">
                    {formatCurrency(p.amount)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-medium text-[#1e293b] tabular-nums">
                    {formatCurrency(p.remainingBalance)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={p.invoiceStatus} />
                  </td>
                </tr>
              ))}
              {clientPayments.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No payments recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pay Invoice Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <h2 className="text-base font-bold text-[#1e293b]">Pay Open Invoice</h2>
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
                <p className="text-sm font-semibold text-[#1e293b]">No open balance due!</p>
                <p className="text-xs text-[#64748b]">All your issued invoices are fully paid.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">
                    Select Invoice
                  </label>
                  <select
                    value={selectedInvoice?.id || ''}
                    onChange={(e) => {
                      const inv = openInvoices.find((i) => i.id === e.target.value);
                      setForm((p) => ({
                        ...p,
                        invoiceId: e.target.value,
                        paymentType: 'full',
                        amount: inv ? inv.balance : 0,
                      }));
                    }}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  >
                    {openInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — Balance: {formatCurrency(inv.balance)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        paymentType: 'full',
                        amount: selectedInvoice?.balance || 0,
                      }))
                    }
                    className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      form.paymentType === 'full'
                        ? 'bg-gradient-to-r from-[#F5B700] to-[#C87600] text-white border-transparent'
                        : 'bg-[#FAF7F2] text-[#1e293b] border-[#E6E0D4]'
                    }`}
                  >
                    Full Balance
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, paymentType: 'partial' }))}
                    className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      form.paymentType === 'partial'
                        ? 'bg-gradient-to-r from-[#F5B700] to-[#C87600] text-white border-transparent'
                        : 'bg-[#FAF7F2] text-[#1e293b] border-[#E6E0D4]'
                    }`}
                  >
                    Partial Amount
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">
                      Amount ($)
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
                      Payment Method
                    </label>
                    <select
                      value={form.method}
                      onChange={(e) => setForm((p) => ({ ...p, method: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#d98200] hover:bg-[#b45309] py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Submit Payment ({formatCurrency(form.amount)})
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
