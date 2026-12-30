import React, { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Search, Eye, Download, Printer, CreditCard, X } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { downloadInvoicePDF } from '../../utils/pdfExport';
import StatusBadge from '../../components/common/StatusBadge';

const STATUS_TABS = ['All', 'Sent', 'Partially Paid', 'Paid', 'Overdue'];

export default function PortalInvoicesPage() {
  const navigate = useNavigate();
  const { activeClient } = useOutletContext();
  const { invoices, settings } = useBilling();

  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const clientInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (inv.clientId !== activeClient?.id || inv.computedStatus === 'Draft') return false;
      if (statusFilter !== 'All' && inv.computedStatus !== statusFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return inv.invoiceNumber.toLowerCase().includes(q);
    });
  }, [invoices, activeClient, statusFilter, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1e293b]">My Invoices</h1>
        <p className="text-sm text-[#64748b] mt-0.5">
          View, download PDF, print, or pay your issued invoices.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                statusFilter === tab
                  ? 'bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white shadow-sm'
                  : 'bg-[#FAF7F2] text-[#64748b] hover:bg-amber-50 hover:text-[#1e293b]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #..."
            className="w-full rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] pl-9 pr-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Issue Date</th>
                <th className="px-5 py-3.5 font-semibold">Due Date</th>
                <th className="px-5 py-3.5 font-semibold text-right">Total</th>
                <th className="px-5 py-3.5 font-semibold text-right">Balance Due</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {clientInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-[#1e293b]">{inv.invoiceNumber}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.issueDate)}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.total)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-bold text-[#9A5B00] tabular-nums">
                    {formatCurrency(inv.balance)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={inv.computedStatus} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(inv)}
                        title="Preview & Print"
                        className="p-1.5 rounded-lg text-[#64748b] hover:text-[#1e293b] hover:bg-amber-50 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadInvoicePDF(inv, activeClient, settings)}
                        title="Download PDF"
                        className="p-1.5 rounded-lg text-[#64748b] hover:text-[#9A5B00] hover:bg-amber-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      {inv.balance > 0 && (
                        <button
                          type="button"
                          onClick={() => navigate(`/portal/payments?invoice=${inv.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#d98200] hover:bg-[#b45309] text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Claim payment
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {clientInvoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No invoices match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4] print:hidden">
              <h2 className="text-base font-bold text-[#1e293b]">
                Invoice Preview — {previewInvoice.invoiceNumber}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePDF(previewInvoice, activeClient, settings)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#d98200] hover:bg-[#b45309] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E0D4] bg-[#FAF7F2] hover:bg-amber-50 text-[#1e293b] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 text-xs">
              <div className="flex justify-between items-start border-b border-[#E6E0D4] pb-6">
                <div className="flex items-center gap-3">
                  <img
                    src="/Qwerty%20Nova.jpeg"
                    alt="Qwerty Nova"
                    className="w-11 h-11 rounded-xl object-cover ring-1 ring-[#E6E0D4]"
                  />
                  <div>
                    <h3 className="text-lg font-bold text-[#1e293b]">{settings.companyName}</h3>
                    <p className="text-[#64748b]">{settings.address}</p>
                    <p className="text-[#64748b]">{settings.taxId}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-[#9A5B00]">INVOICE</p>
                  <p className="font-semibold text-[#1e293b] mt-1">{previewInvoice.invoiceNumber}</p>
                  <p className="text-[#64748b]">Issued: {formatDate(previewInvoice.issueDate)}</p>
                  <p className="text-[#64748b]">Due: {formatDate(previewInvoice.dueDate)}</p>
                </div>
              </div>

              <div className="flex justify-between items-start">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[#64748b]">Bill To</p>
                  <p className="text-sm font-bold text-[#1e293b] mt-1">{activeClient?.company}</p>
                  <p className="text-[#64748b]">{activeClient?.billingAddress}</p>
                  <p className="text-[#64748b]">{activeClient?.email}</p>
                </div>
                <StatusBadge status={previewInvoice.computedStatus} />
              </div>

              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF7F2] border-y border-[#E6E0D4] text-[#64748b]">
                    <th className="py-2.5 px-3 font-semibold">Item</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Unit Price</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4]">
                  {previewInvoice.items.map((item, i) => (
                    <tr key={i}>
                      <td className="py-2.5 px-3 font-medium text-[#1e293b]">{item.name}</td>
                      <td className="py-2.5 px-3 text-right text-[#64748b]">{item.quantity}</td>
                      <td className="py-2.5 px-3 text-right text-[#64748b]">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#1e293b]">
                        {formatCurrency(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-60 space-y-1.5">
                  <div className="flex justify-between text-[#64748b]">
                    <span>Subtotal</span>
                    <span>{formatCurrency(previewInvoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748b]">
                    <span>Discount</span>
                    <span>-{formatCurrency(previewInvoice.discountAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748b]">
                    <span>GST ({previewInvoice.taxRate}%)</span>
                    <span>{formatCurrency(previewInvoice.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-[#1e293b] pt-2 border-t border-[#E6E0D4]">
                    <span>Total</span>
                    <span>{formatCurrency(previewInvoice.total)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#9A5B00]">
                    <span>Balance Due</span>
                    <span>{formatCurrency(previewInvoice.balance)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
