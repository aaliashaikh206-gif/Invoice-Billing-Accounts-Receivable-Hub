import React, { useState } from 'react';
import { Save, RotateCcw, CheckCircle2, Shield } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';

const TEAM_ROLES = [
  { name: 'Arjun Mehta', email: 'admin@qwertynova.io', role: 'Admin Panel', access: 'Full System & Billing' },
  { name: 'Priya Nair', email: 'manager@qwertynova.io', role: 'Manager Panel', access: 'AR, Payments & Reports' },
  { name: 'Rohan Kapoor', email: 'client@acmecorp.com', role: 'Client Portal', access: 'Self-Service Invoices & Pay' },
];

export default function SettingsPage() {
  const { settings, updateSettings, resetDemoData } = useBilling();
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(false);

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1e293b]">Team &amp; System Settings</h1>
        <p className="text-sm text-[#64748b] mt-0.5">
          Configure company billing details, default GST rates, and workspace roles.
        </p>
      </div>

      {/* Company Settings Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-[#E6E0D4] p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)] space-y-5"
      >
        <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3">
          <h2 className="text-base font-bold text-[#1e293b]">Organization &amp; Tax Defaults</h2>
          {saved && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              Settings saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1e293b] mb-1">Company Name</label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
              className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-sm text-[#1e293b]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1e293b] mb-1">GSTIN / Tax ID</label>
            <input
              type="text"
              value={form.taxId}
              onChange={(e) => setForm((p) => ({ ...p, taxId: e.target.value }))}
              className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-sm text-[#1e293b]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#1e293b] mb-1">
              Registered Billing Address
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-sm text-[#1e293b]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1e293b] mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={form.invoicePrefix}
              onChange={(e) => setForm((p) => ({ ...p, invoicePrefix: e.target.value }))}
              className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-sm text-[#1e293b]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1e293b] mb-1">
              Default GST Rate (%)
            </label>
            <input
              type="number"
              min="0"
              value={form.defaultTaxRate}
              onChange={(e) => setForm((p) => ({ ...p, defaultTaxRate: Number(e.target.value) }))}
              className="w-full rounded-lg border border-[#E6E0D4] px-3 py-2 text-sm text-[#1e293b]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E6E0D4]">
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E0D4] bg-[#FAF7F2] hover:bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#1e293b] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Sample Data
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Changes
          </button>
        </div>
      </form>

      {/* Role Directory */}
      <div className="bg-white rounded-2xl border border-[#E6E0D4] p-6 shadow-[0_1px_3px_0_rgba(120,53,15,0.06)]">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-4 w-4 text-[#d98200]" />
          <h2 className="text-base font-bold text-[#1e293b]">Workspace Role Directory</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF7F2] border-b border-[#E6E0D4] text-[#64748b] text-xs">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Assigned Panel</th>
                <th className="px-4 py-3 font-semibold">Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]/60">
              {TEAM_ROLES.map((u) => (
                <tr key={u.email} className="hover:bg-amber-50/40">
                  <td className="px-4 py-3 font-semibold text-[#1e293b]">{u.name}</td>
                  <td className="px-4 py-3 text-[#64748b]">{u.email}</td>
                  <td className="px-4 py-3 font-semibold text-[#9A5B00]">{u.role}</td>
                  <td className="px-4 py-3 text-[#64748b]">{u.access}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
