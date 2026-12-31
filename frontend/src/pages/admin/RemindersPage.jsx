import React, { useMemo, useState } from 'react';
import { Plus, Copy, Check, X, Send, CheckCircle2, Sparkles, Loader2, RotateCcw } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { api } from '../../utils/authStorage';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../../components/common/StatusBadge';

export default function RemindersPage() {
  const { invoices, reminders, settings, addReminder, updateReminderStatus } = useBilling();
  const [tab, setTab] = useState('All');
  const [selectedReminderId, setSelectedReminderId] = useState(reminders[0]?.id || null);
  const [copied, setCopied] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [aiDrafts, setAiDrafts] = useState({});
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');

  const openInvoices = useMemo(
    () => invoices.filter((i) => i.computedStatus !== 'Draft' && i.balance > 0),
    [invoices]
  );

  const [form, setForm] = useState({
    invoiceId: openInvoices[0]?.id || '',
    reminderDate: new Date().toISOString().slice(0, 10),
    channel: 'Email',
    note: 'Friendly reminder regarding upcoming/overdue invoice balance.',
  });

  const enrichedReminders = useMemo(() => {
    const invMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    return reminders.map((r) => {
      const inv = invMap[r.invoiceId];
      const isOverdue = (inv?.daysOverdue || 0) > 0 && (inv?.balance || 0) > 0;
      return {
        ...r,
        invoiceNumber: inv?.invoiceNumber || '—',
        clientName: inv?.clientName || 'Client',
        clientContact: inv?.clientContact || 'Accounts Team',
        dueDate: inv?.dueDate || '',
        balance: inv?.balance ?? 0,
        category: isOverdue ? 'Overdue' : 'Upcoming',
      };
    });
  }, [reminders, invoices]);

  const filtered = useMemo(() => {
    if (tab === 'All') return enrichedReminders;
    return enrichedReminders.filter((r) => r.category === tab);
  }, [enrichedReminders, tab]);

  const activePreview = useMemo(
    () => enrichedReminders.find((r) => r.id === selectedReminderId) || filtered[0],
    [enrichedReminders, selectedReminderId, filtered]
  );

  const previewText = activePreview
    ? `Dear ${activePreview.clientContact},\n\nThis is a reminder from ${settings.companyName} regarding invoice ${activePreview.invoiceNumber} (Due: ${formatDate(activePreview.dueDate)}) with an outstanding balance of ${formatCurrency(activePreview.balance)}.\n\nPlease let us know once the payment is scheduled or share the remittance reference.\n\nBest regards,\nAccounts Receivable Team\n${settings.companyName}`
    : '';

  const activeDraft = activePreview ? aiDrafts[activePreview.id] : null;
  const copyText = activeDraft
    ? `Subject: ${activeDraft.subject}\n\n${activeDraft.message}`
    : previewText;

  const handleCopy = () => {
    if (!copyText) return;
    navigator.clipboard?.writeText(copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDraftWithAi = async () => {
    if (!activePreview || drafting) return;
    const targetId = activePreview.id;
    setDrafting(true);
    setDraftError('');
    try {
      const draft = await api('/ai/reminder-draft', {
        method: 'POST',
        body: { invoiceId: activePreview.invoiceId },
      });
      setAiDrafts((prev) => ({
        ...prev,
        [targetId]: { subject: draft.subject, message: draft.message },
      }));
    } catch (err) {
      setDraftError(
        aiDrafts[targetId]
          ? `${err.message}. Keeping the previous draft.`
          : `${err.message}. Showing the standard template as a fallback.`
      );
    } finally {
      setDrafting(false);
    }
  };

  const updateActiveDraft = (field, value) => {
    if (!activePreview) return;
    const targetId = activePreview.id;
    setAiDrafts((prev) => ({
      ...prev,
      [targetId]: { ...prev[targetId], [field]: value },
    }));
  };

  const clearActiveDraft = () => {
    if (!activePreview) return;
    const targetId = activePreview.id;
    setAiDrafts((prev) => {
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setDraftError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.invoiceId) return;
    const created = await addReminder(form);
    if (!created) return;
    setSelectedReminderId(created.id);
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e293b]">Payment Reminders</h1>
          <p className="text-sm text-[#64748b] mt-0.5">
            Track upcoming and overdue payment follow-ups with message previews.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Reminder Log
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        {['All', 'Upcoming', 'Overdue'].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              tab === t
                ? 'bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white shadow-sm'
                : 'bg-white border border-[#E6E0D4] text-[#64748b] hover:bg-amber-50'
            }`}
          >
            {t} Reminders
          </button>
        ))}
      </div>

      {/* Split Layout: Reminder Logs + Message Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
                <tr>
                  <th className="px-4 py-3 font-semibold">Client</th>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Reminder Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/60">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => {
                      setSelectedReminderId(r.id);
                      setDraftError('');
                    }}
                    className={`cursor-pointer transition-colors ${
                      activePreview?.id === r.id ? 'bg-amber-50/80' : 'hover:bg-amber-50/40'
                    }`}
                  >
                    <td className="px-4 py-3.5 font-medium text-[#1e293b]">{r.clientName}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#9A5B00]">{r.invoiceNumber}</td>
                    <td className="px-4 py-3.5 text-[#64748b]">{formatDate(r.reminderDate)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1.5">
                        {r.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => updateReminderStatus(r.id, 'Sent')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F2] border border-[#E6E0D4] hover:bg-amber-50 px-2 py-1 text-[11px] font-semibold text-[#9A5B00] cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                            Mark externally sent
                          </button>
                        )}
                        {r.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => updateReminderStatus(r.id, 'Completed')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Message Preview */}
        <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] pb-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#1e293b]">Reminder Message Preview</h2>
              <p className="text-[11px] text-[#64748b]">
                {activePreview ? `${activePreview.invoiceNumber} • ${activePreview.category}` : 'Select a log'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDraftWithAi}
                disabled={!activePreview || drafting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#d98200] hover:bg-[#b45309] disabled:opacity-60 disabled:cursor-not-allowed px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {drafting ? 'Drafting...' : 'Draft with AI'}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!copyText}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF7F2] border border-[#E6E0D4] hover:bg-amber-50 disabled:opacity-60 px-2.5 py-1.5 text-xs font-semibold text-[#1e293b] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {draftError && (
            <div
              role="alert"
              className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[11px] text-red-700"
            >
              {draftError}
            </div>
          )}

          {activeDraft ? (
            <div className="flex-1 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#9A5B00]">
                <span>AI draft — review and edit before sending externally.</span>
                <button
                  type="button"
                  onClick={clearActiveDraft}
                  className="inline-flex items-center gap-1 underline hover:text-[#b45309] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Use template
                </button>
              </div>
              <div>
                <label htmlFor="ai-draft-subject" className="block text-[11px] font-semibold text-[#64748b] mb-1">
                  Subject
                </label>
                <input
                  id="ai-draft-subject"
                  type="text"
                  value={activeDraft.subject}
                  onChange={(e) => updateActiveDraft('subject', e.target.value)}
                  className="w-full rounded-lg border border-[#E6E0D4] bg-[#FAF7F2] px-3 py-2 text-xs text-[#1e293b] focus:outline-none focus:border-[#d98200]"
                />
              </div>
              <div className="flex-1 flex flex-col">
                <label htmlFor="ai-draft-message" className="block text-[11px] font-semibold text-[#64748b] mb-1">
                  Message
                </label>
                <textarea
                  id="ai-draft-message"
                  rows={10}
                  value={activeDraft.message}
                  onChange={(e) => updateActiveDraft('message', e.target.value)}
                  className="flex-1 w-full rounded-xl border border-[#E6E0D4] bg-[#FAF7F2] p-3 text-xs text-[#1e293b] leading-relaxed focus:outline-none focus:border-[#d98200]"
                />
              </div>
            </div>
          ) : (
            <pre className="flex-1 whitespace-pre-wrap font-sans text-xs text-[#1e293b] bg-[#FAF7F2] border border-[#E6E0D4] rounded-xl p-4 leading-relaxed">
              {previewText || 'Select a reminder row to preview the message.'}
            </pre>
          )}
        </div>
      </div>

      {/* Create Reminder Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E0D4]">
              <h2 className="text-base font-bold text-[#1e293b]">Create Reminder Log</h2>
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
                <label className="block text-xs font-medium text-[#1e293b] mb-1">Invoice</label>
                <select
                  value={form.invoiceId}
                  onChange={(e) => setForm((p) => ({ ...p, invoiceId: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                >
                  {openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.clientName} ({formatCurrency(inv.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">
                    Reminder Date
                  </label>
                  <input
                    type="date"
                    value={form.reminderDate}
                    onChange={(e) => setForm((p) => ({ ...p, reminderDate: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1e293b] mb-1">Channel</label>
                  <select
                    value={form.channel}
                    onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value }))}
                    className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                  >
                    <option value="Email">Email</option>
                    <option value="Phone Call">Phone Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1e293b] mb-1">Note</label>
                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
                  className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-xs text-[#1e293b]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#d98200] hover:bg-[#b45309] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Save Reminder Log
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
