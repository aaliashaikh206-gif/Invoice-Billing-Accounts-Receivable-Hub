import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, BookOpen, X, Mail, Phone, MapPin, Sparkles, Loader2 } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { api } from '../../utils/authStorage';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

const RISK_STYLES = {
  High: 'bg-red-50 text-red-700 border-red-200',
  Medium: 'bg-amber-50 text-[#9A5B00] border-[#E6E0D4]',
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Insufficient History': 'bg-slate-100 text-slate-600 border-slate-200',
};

function RiskBadge({ risk }) {
  if (!risk) return <span className="text-xs text-[#64748b]">—</span>;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
        RISK_STYLES[risk.riskLevel] || RISK_STYLES['Insufficient History']
      }`}
    >
      {risk.label}
    </span>
  );
}

export default function ClientsLedgerPage() {
  const { clients, invoices, payments, creditNotes, addClient } = useBilling();
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [riskByClient, setRiskByClient] = useState({});
  const [riskError, setRiskError] = useState('');
  const [riskExplanations, setRiskExplanations] = useState({});
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/ai/clients/risk-flags')
      .then((rows) => {
        if (cancelled) return;
        const map = {};
        rows.forEach((row) => {
          map[row.clientId] = row;
        });
        setRiskByClient(map);
        setRiskError('');
      })
      .catch((err) => {
        if (!cancelled) setRiskError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [clients, invoices, payments, creditNotes]);

  const [form, setForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    billingAddress: '',
  });

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.company.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [clients, search]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId),
    [clients, selectedClientId]
  );

  const selectedRisk = selectedClient ? riskByClient[selectedClient.id] : null;
  const selectedExplanation = selectedClient ? riskExplanations[selectedClient.id] : '';

  const handleExplainRisk = async () => {
    if (!selectedClient || !selectedRisk?.sufficientHistory || explaining) return;
    const targetId = selectedClient.id;
    setExplaining(true);
    setExplainError('');
    try {
      const result = await api(`/ai/clients/${targetId}/risk-explanation`, { method: 'POST' });
      setRiskExplanations((prev) => ({ ...prev, [targetId]: result.explanation }));
      if (result.risk) {
        setRiskByClient((prev) => ({ ...prev, [targetId]: result.risk }));
      }
    } catch (err) {
      setExplainError(`${err.message}. Showing the calculated risk metrics below.`);
    } finally {
      setExplaining(false);
    }
  };

  const clientLedgerEntries = useMemo(() => {
    if (!selectedClient) return [];
    const clientInvs = invoices.filter((i) => i.clientId === selectedClient.id);
    const invIds = new Set(clientInvs.map((i) => i.id));
    const invNumMap = Object.fromEntries(clientInvs.map((i) => [i.id, i.invoiceNumber]));

    const entries = [];
    clientInvs.forEach((inv) => {
      if (inv.computedStatus === 'Draft') return;
      entries.push({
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
        entries.push({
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
        entries.push({
          id: `led-${cn.id}`,
          date: cn.appliedDate || cn.date,
          type: 'Credit Note',
          reference: `${cn.creditNoteNumber} (${invNumMap[cn.invoiceId]})`,
          status: cn.status,
          debit: 0,
          credit: cn.status === 'Applied' ? Number(cn.amount) || 0 : 0,
        });
      });

    entries.sort((a, b) => new Date(a.date) - new Date(b.date));
    let running = 0;
    return entries.map((e) => {
      running = Number((running + e.debit - e.credit).toFixed(2));
      return { ...e, runningBalance: Math.max(0, running) };
    });
  }, [selectedClient, invoices, payments, creditNotes]);

  const handleAddClient = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.company.trim() || !form.email.trim()) return;
    if (!await addClient(form)) return;
    setForm({ name: '', company: '', email: '', phone: '', billingAddress: '' });
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Clients &amp; Ledger</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Manage B2B accounts and inspect individual client financial ledgers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Client
        </button>
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-4 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client name, company, email..."
            className="w-full rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] pl-9 pr-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
          />
        </div>
        <span className="text-xs font-medium text-[#64748b] shrink-0">
          {filteredClients.length} clients
        </span>
      </div>

      {/* Client Directory Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Company &amp; Contact</th>
                <th className="px-5 py-3.5 font-semibold">Email &amp; Phone</th>
                <th className="px-5 py-3.5 font-semibold">Billing Address</th>
                <th className="px-5 py-3.5 font-semibold text-right">Total Invoiced</th>
                <th className="px-5 py-3.5 font-semibold text-right">Total Paid</th>
                <th className="px-5 py-3.5 font-semibold text-right">Outstanding</th>
                <th className="px-5 py-3.5 font-semibold">Risk</th>
                <th className="px-5 py-3.5 font-semibold text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {filteredClients.map((c) => (
                <tr key={c.id} className="hover:bg-amber-50/50 transition-colors">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#1e293b]">{c.company}</p>
                    <p className="text-[11px] text-[#64748b]">{c.name}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#64748b]">
                    <p>{c.email}</p>
                    <p>{c.phone}</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#64748b] max-w-[200px] truncate">
                    {c.billingAddress}
                  </td>
                  <td className="px-5 py-3.5 text-right font-medium text-[#1e293b] tabular-nums">
                    {formatCurrency(c.totalInvoiced)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-semibold text-emerald-600 tabular-nums">
                    {formatCurrency(c.totalPaid)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-bold text-[#9A5B00] tabular-nums">
                    {formatCurrency(c.outstanding)}
                  </td>
                  <td className="px-5 py-3.5">
                    <RiskBadge risk={riskByClient[c.id]} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClientId(c.id);
                        setExplainError('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF7F2] border border-[#E6E0D4] hover:bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#9A5B00] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      View Ledger
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Client Ledger Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <div>
                <h2 className="text-lg font-bold text-[#1e293b]">
                  Client Ledger — {selectedClient.company}
                </h2>
                <p className="text-xs text-[#64748b] flex flex-wrap items-center gap-3 mt-1">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3 w-3" /> {selectedClient.email}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {selectedClient.phone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {selectedClient.billingAddress}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientId(null)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3">
                  <p className="text-[11px] text-[#64748b]">Total Invoiced</p>
                  <p className="text-base font-bold text-[#1e293b] mt-0.5">
                    {formatCurrency(selectedClient.totalInvoiced)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3">
                  <p className="text-[11px] text-[#64748b]">Total Paid</p>
                  <p className="text-base font-bold text-emerald-600 mt-0.5">
                    {formatCurrency(selectedClient.totalPaid)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3">
                  <p className="text-[11px] text-[#64748b]">Credits Applied</p>
                  <p className="text-base font-bold text-[#1e293b] mt-0.5">
                    {formatCurrency(selectedClient.totalCredits)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 border border-[#E6E0D4] p-3">
                  <p className="text-[11px] text-[#9A5B00] font-semibold">Pending Balance</p>
                  <p className="text-base font-bold text-[#9A5B00] mt-0.5">
                    {formatCurrency(selectedClient.outstanding)}
                  </p>
                </div>
              </div>

              {/* Late-Payment Risk Panel */}
              <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-xs font-bold text-[#1e293b]">Late-Payment Risk</h3>
                    <RiskBadge risk={selectedRisk} />
                  </div>
                  <button
                    type="button"
                    onClick={handleExplainRisk}
                    disabled={!selectedRisk?.sufficientHistory || explaining}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#d98200] hover:bg-[#b45309] disabled:opacity-60 disabled:cursor-not-allowed px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {explaining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {explaining ? 'Explaining...' : 'Explain with AI'}
                  </button>
                </div>

                {riskError && !selectedRisk && (
                  <p className="text-xs text-red-700">Unable to load risk metrics: {riskError}</p>
                )}

                {selectedRisk && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <p className="text-[11px] text-[#64748b]">Avg Days Late</p>
                        <p className="font-semibold text-[#1e293b]">
                          {selectedRisk.averageDaysLate == null ? '—' : `${selectedRisk.averageDaysLate} days`}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#64748b]">Overdue Invoices</p>
                        <p className="font-semibold text-[#1e293b]">
                          {selectedRisk.overdueInvoiceCount}
                          {selectedRisk.maxDaysOverdue > 0 ? ` (max ${selectedRisk.maxDaysOverdue}d)` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#64748b]">Overdue Balance</p>
                        <p className="font-semibold text-[#9A5B00]">
                          {formatCurrency(selectedRisk.overdueBalance)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#64748b]">History Invoices</p>
                        <p className="font-semibold text-[#1e293b]">{selectedRisk.historyInvoiceCount}</p>
                      </div>
                    </div>

                    {!selectedRisk.sufficientHistory && (
                      <p className="text-[11px] text-[#64748b]">
                        Not enough payment history yet to rate this client. A rating appears after 2 settled or overdue invoices, or immediately if any invoice becomes overdue.
                      </p>
                    )}

                    {explainError && (
                      <div
                        role="alert"
                        className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700"
                      >
                        {explainError}
                      </div>
                    )}

                    {selectedExplanation && (
                      <p className="rounded-lg bg-white border border-[#E6E0D4] px-3 py-2.5 text-xs text-[#1e293b] leading-relaxed">
                        {selectedExplanation}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Chronological Ledger Table */}
              <div className="border border-[#E6E0D4] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Reference</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Billed (+)</th>
                      <th className="px-4 py-3 font-semibold text-right">Settled (-)</th>
                      <th className="px-4 py-3 font-semibold text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E0D4]/60">
                    {clientLedgerEntries.map((row) => (
                      <tr key={row.id} className="hover:bg-amber-50/40">
                        <td className="px-4 py-3 text-[#64748b]">{formatDate(row.date)}</td>
                        <td className="px-4 py-3 font-semibold text-[#1e293b]">{row.type}</td>
                        <td className="px-4 py-3 text-[#64748b]">{row.reference}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={row.status} />
                        </td>
                        <td className="px-4 py-3 text-right text-[#1e293b] tabular-nums">
                          {row.debit > 0 ? formatCurrency(row.debit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-600 font-medium tabular-nums">
                          {row.credit > 0 ? formatCurrency(row.credit) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#9A5B00] tabular-nums">
                          {formatCurrency(row.runningBalance)}
                        </td>
                      </tr>
                    ))}
                    {clientLedgerEntries.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-[#64748b]">
                          No ledger activity recorded for this client yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Client Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <h2 className="text-base font-bold text-[#1e293b]">Add New Client</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-[#64748b] hover:bg-amber-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddClient} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">
                  Company Name
                </label>
                <input
                  type="text"
                  required
                  value={form.company}
                  onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">
                  Billing Address
                </label>
                <textarea
                  rows={2}
                  value={form.billingAddress}
                  onChange={(e) => setForm((p) => ({ ...p, billingAddress: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#d98200] hover:bg-[#b45309] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Save Client
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
