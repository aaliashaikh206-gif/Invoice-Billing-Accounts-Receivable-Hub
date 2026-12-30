import React, { useState } from 'react';
import { Save, RotateCcw, CheckCircle2, Shield } from 'lucide-react';
import { api } from "../../utils/authStorage";
import { useBilling } from '../../context/BillingContext';

export default function SettingsPage() {
  const { settings, updateSettings, clients } = useBilling();
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(false);
  const [account, setAccount] = useState({fullName:'',email:'',company:'',role:'manager',password:'',clientId:''});
  const [accountMessage, setAccountMessage] = useState('');
  const [creating, setCreating] = useState(false);
  const createAccount = async e => {
    e.preventDefault(); setCreating(true); setAccountMessage('');
    try {
      const {clientId, ...body} = account;
      await api('/auth/users', {method:'POST', body:{...body, ...(account.role === 'user' ? {clientId} : {})}});
      setAccountMessage('Account created. Share login details securely with the intended user.');
      setAccount({fullName:'',email:'',company:'',role:'manager',password:'',clientId:''});
    } catch(err) {setAccountMessage(err.message);}
    finally {setCreating(false);}
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!await updateSettings(form)) return;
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
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#d98200] hover:bg-[#b45309] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Changes
          </button>
        </div>
      </form>

      <form onSubmit={createAccount} className="bg-white rounded-2xl border border-[#E6E0D4] p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1e293b]">Create workspace account</h2>
        <p className="text-xs text-[#64748b]">Admins can provision managers or client accounts. Client accounts must be linked to an existing client.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[['fullName','Full name','text'],['email','Email','email'],['company','Company','text'],['password','Temporary password (12+ characters)','password']].map(([key,label,type]) => (
            <label key={key} className="text-xs font-medium">{label}
              <input required={key !== 'company'} minLength={key === 'password' ? 12 : undefined} type={type} value={account[key]} onChange={e=>setAccount(p=>({...p,[key]:e.target.value}))} className="block w-full rounded-lg border border-[#E6E0D4] px-3 py-2 mt-1" />
            </label>
          ))}
          <label className="text-xs font-medium">Role
            <select value={account.role} onChange={e=>setAccount(p=>({...p,role:e.target.value,clientId:''}))} className="block w-full rounded-lg border border-[#E6E0D4] px-3 py-2 mt-1">
              <option value="manager">Manager</option><option value="user">Client</option><option value="admin">Admin</option>
            </select>
          </label>
          {account.role === 'user' && <label className="text-xs font-medium">Linked client
            <select required value={account.clientId} onChange={e=>setAccount(p=>({...p,clientId:e.target.value}))} className="block w-full rounded-lg border border-[#E6E0D4] px-3 py-2 mt-1">
              <option value="">Select a client</option>
              {clients.map(c=><option key={c.id} value={c.id}>{c.company} — {c.name}</option>)}
            </select>
          </label>}
        </div>
        <button type="submit" disabled={creating} className="rounded-xl bg-[#d98200] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{creating?'Creating…':'Create account'}</button>
        {accountMessage && <p role="status" className="text-sm">{accountMessage}</p>}
      </form>
    </div>
  );
}
