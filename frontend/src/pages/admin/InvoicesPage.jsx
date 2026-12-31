import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  Download,
  Printer,
  Trash2,
  X,
  Send,
  ArrowUpDown,
} from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { calculateInvoiceTotals, formatCurrency, formatDate } from '../../utils/formatters';
import { downloadInvoicePDF } from '../../utils/pdfExport';
import StatusBadge from '../../components/common/StatusBadge';

const STATUS_TABS = ['All', 'Draft', 'Sent', 'Partially Paid', 'Paid', 'Overdue'];

export default function InvoicesPage({ allowDelete = true }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { invoices, clients, settings, addInvoice, updateInvoiceStatus, deleteInvoice } =
    useBilling();

  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowCreate(true);
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  // Create Invoice Form State
  const [form, setForm] = useState({
    clientId: clients[0]?.id || '',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    discountType: 'percent',
    discountValue: 0,
    taxRate: settings.defaultTaxRate ?? 18,
    notes: 'Net 15 days. Thank you for your business.',
    items: [{ name: '', quantity: 1, unitPrice: 0 }],
  });

  const liveTotals = useMemo(
    () => calculateInvoiceTotals(form.items, form.discountType, form.discountValue, form.taxRate),
    [form.items, form.discountType, form.discountValue, form.taxRate]
  );

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === form.clientId),
    [clients, form.clientId]
  );

  const filteredInvoices = useMemo(() => {
    return invoices
      .filter((inv) => {
        if (statusFilter !== 'All' && inv.computedStatus !== statusFilter) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortAsc
          ? new Date(a.issueDate) - new Date(b.issueDate)
          : new Date(b.issueDate) - new Date(a.issueDate)
      );
  }, [invoices, statusFilter, search, sortAsc]);

  const handleItemChange = (idx, field, value) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, items: next };
    });
  };

  const addItemRow = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, { name: '', quantity: 1, unitPrice: 0 }],
    }));
  };

  const removeItemRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((_, i) => i !== idx) : prev.items,
    }));
  };

  const handleCreateSubmit = async (status) => {
    const validItems = form.items.filter((it) => it.name.trim() && Number(it.quantity) > 0);
    if (!form.clientId || validItems.length === 0) return;

    if (!await addInvoice({
      clientId: form.clientId,
      issueDate: form.issueDate,
      dueDate: form.dueDate,
      items: validItems.map((it) => ({
        name: it.name.trim(),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice) || 0,
      })),
      discountType: form.discountType,
      discountValue: Number(form.discountValue) || 0,
      taxRate: Number(form.taxRate) || 0,
      status,
      notes: form.notes,
    })) return;

    setShowCreate(false);
    setForm({
      clientId: clients[0]?.id || '',
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      discountType: 'percent',
      discountValue: 0,
      taxRate: settings.defaultTaxRate ?? 18,
      notes: 'Net 15 days. Thank you for your business.',
      items: [{ name: '', quantity: 1, unitPrice: 0 }],
    });
  };

  const previewClient = useMemo(
    () => clients.find((c) => c.id === previewInvoice?.clientId),
    [clients, previewInvoice]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Invoice Management</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Create itemized GST invoices, track status, and export PDFs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Generate Invoice
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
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

        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice # or client..."
              className="w-full rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] pl-9 pr-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortAsc((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] text-xs font-medium text-[#1e293b] hover:bg-amber-50 cursor-pointer"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Date
          </button>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Invoice #</th>
                <th className="px-5 py-3.5 font-semibold">Client</th>
                <th className="px-5 py-3.5 font-semibold">Issue Date</th>
                <th className="px-5 py-3.5 font-semibold">Due Date</th>
                <th className="px-5 py-3.5 font-semibold text-right">Total</th>
                <th className="px-5 py-3.5 font-semibold text-right">Balance</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5 font-semibold text-[#1e293b]">{inv.invoiceNumber}</td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#1e293b]">{inv.clientName}</p>
                    <p className="text-[11px] text-[#64748b]">{inv.clientContact}</p>
                  </td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.issueDate)}</td>
                  <td className="px-5 py-3.5 text-[#64748b]">{formatDate(inv.dueDate)}</td>
                  <td className="px-5 py-3.5 text-right font-semibold text-[#1e293b] tabular-nums">
                    {formatCurrency(inv.total)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-[#9A5B00] tabular-nums">
                    {formatCurrency(inv.balance)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={inv.computedStatus} />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      {inv.computedStatus === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => updateInvoiceStatus(inv.id, 'Sent')}
                          title="Mark as Sent"
                          className="p-1.5 rounded-lg text-[#9A5B00] hover:bg-amber-50 cursor-pointer"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      )}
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
                        onClick={() =>
                          downloadInvoicePDF(
                            inv,
                            clients.find((c) => c.id === inv.clientId),
                            settings
                          )
                        }
                        title="Download PDF"
                        className="p-1.5 rounded-lg text-[#64748b] hover:text-[#9A5B00] hover:bg-amber-50 cursor-pointer"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      {allowDelete && inv.computedStatus === "Draft" && (
                        <button
                          type="button"
                          onClick={() => { if (window.confirm("Delete this draft invoice?")) deleteInvoice(inv.id); }}
                          title="Delete Invoice"
                          className="p-1.5 rounded-lg text-[#64748b] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[#64748b]">
                    No invoices match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <div>
                <h2 className="text-lg font-bold text-[#1e293b]">Generate New Invoice</h2>
                <p className="text-xs text-[#64748b]">
                  Unique invoice number will be assigned automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {/* Client & Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Client</label>
                  <select
                    value={form.clientId}
                    onChange={(e) => setForm((p) => ({ ...p, clientId: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] px-3 py-2 text-sm text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={form.issueDate}
                    onChange={(e) => setForm((p) => ({ ...p, issueDate: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] px-3 py-2 text-sm text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Due Date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((p) => ({ ...p, dueDate: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] px-3 py-2 text-sm text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                  />
                </div>
              </div>

              {selectedClient && (
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] px-4 py-2.5 text-xs text-[#64748b]">
                  <strong className="text-[#1e293b]">Billing Address:</strong>{' '}
                  {selectedClient.billingAddress} &bull; {selectedClient.email}
                </div>
              )}

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#1e293b]">
                    Products &amp; Services
                  </label>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
                  >
                    + Add Line Item
                  </button>
                </div>
                <div className="space-y-2">
                  {form.items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Item or service description"
                        value={item.name}
                        onChange={(e) => handleItemChange(idx, 'name', e.target.value)}
                        className="col-span-5 rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                      />
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        className="col-span-2 rounded-lg border border-[#E6E0D4] px-2.5 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Unit Price"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                        className="col-span-2 rounded-lg border border-[#E6E0D4] px-2.5 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                      />
                      <div className="col-span-2 text-right text-xs font-semibold text-[#1e293b] tabular-nums">
                        {formatCurrency((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0))}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="col-span-1 flex justify-center text-[#64748b] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Discount, Tax & Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-[#E6E0D4]">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-[#1e293b] mb-1">
                        Discount Type
                      </label>
                      <select
                        value={form.discountType}
                        onChange={(e) => setForm((p) => ({ ...p, discountType: e.target.value }))}
                        className="w-full rounded-lg border border-[#E6E0D4] px-2.5 py-2 text-xs text-[#1e293b]"
                      >
                        <option value="percent">Percent (%)</option>
                        <option value="flat">Flat (₹)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1e293b] mb-1">
                        Discount Value
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={form.discountValue}
                        onChange={(e) => setForm((p) => ({ ...p, discountValue: e.target.value }))}
                        className="w-full rounded-lg border border-[#E6E0D4] px-2.5 py-2 text-xs text-[#1e293b]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1e293b] mb-1">
                      GST / Tax Rate (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={form.taxRate}
                      onChange={(e) => setForm((p) => ({ ...p, taxRate: e.target.value }))}
                      className="w-full rounded-lg border border-[#E6E0D4] px-2.5 py-2 text-xs text-[#1e293b]"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-4 space-y-2 text-xs">
                  <div className="flex justify-between text-[#64748b]">
                    <span>Subtotal</span>
                    <span className="font-semibold text-[#1e293b]">
                      {formatCurrency(liveTotals.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#64748b]">
                    <span>Discount</span>
                    <span className="font-semibold text-[#1e293b]">
                      -{formatCurrency(liveTotals.discountAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#64748b]">
                    <span>GST / Tax ({form.taxRate}%)</span>
                    <span className="font-semibold text-[#1e293b]">
                      {formatCurrency(liveTotals.taxAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#E6E0D4] text-sm font-bold text-[#1e293b]">
                    <span>Final Invoice Amount</span>
                    <span className="text-[#9A5B00]">{formatCurrency(liveTotals.total)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E6E0D4] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleCreateSubmit('Draft')}
                className="rounded-xl border border-[#E6E0D4] bg-[#FAF7F2] hover:bg-amber-50 px-4 py-2 text-xs font-semibold text-[#1e293b] cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => handleCreateSubmit('Sent')}
                className="rounded-xl bg-[#d98200] hover:bg-[#b45309] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Create &amp; Issue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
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
                  onClick={() => downloadInvoicePDF(previewInvoice, previewClient, settings)}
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
                  Print Invoice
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
                  <p className="text-sm font-bold text-[#1e293b] mt-1">
                    {previewClient?.company || previewInvoice.clientName}
                  </p>
                  <p className="text-[#64748b]">{previewClient?.billingAddress}</p>
                  <p className="text-[#64748b]">{previewClient?.email}</p>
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
