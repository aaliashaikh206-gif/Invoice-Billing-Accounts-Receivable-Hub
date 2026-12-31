import React from 'react';
import { ShieldCheck, CheckCircle2, Clock, ArrowUpRight } from 'lucide-react';

const SAMPLE_INVOICES = [
  { id: 'INV-2026-0412', client: 'Northstar Logistics', amount: '₹24,800.00', status: 'Paid', tone: 'emerald' },
  { id: 'INV-2026-0418', client: 'Apex Industrial Corp', amount: '₹18,450.00', status: 'Due in 4d', tone: 'amber' },
  { id: 'INV-2026-0409', client: 'Meridian Retail Group', amount: '₹9,200.00', status: 'Partial', tone: 'stone' },
];

export default function AuthLayout({ children, heading, subheading }) {
  return (
    <div className="min-h-screen flex bg-[#FAF7F2]">
      {/* Left Golden-Yellow Brand Panel */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-gradient-to-br from-[#F5B700] via-[#E39600] to-[#C87600] text-white flex-col justify-between p-10 xl:p-12 relative overflow-hidden border-r border-[#B45309]/20">
        {/* Subtle architectural grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.10]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        {/* Brand Header (Top-Left, consistent with AppShell Sidebar) */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/Qwerty%20Nova.jpeg"
            alt="Qwerty Nova logo"
            className="w-11 h-11 rounded-xl object-cover shadow-md ring-1 ring-white/40 bg-white"
          />
          <div>
            <span className="text-lg font-bold tracking-tight text-white block leading-none">
              Qwerty Nova
            </span>
            <span className="text-[11px] text-white/85 tracking-wide mt-1 block">
              Invoice, Billing &amp; AR Hub
            </span>
          </div>
        </div>

        {/* Center Value Prop + Crisp White Receivables Preview Card */}
        <div className="relative z-10 my-auto py-8 space-y-7 max-w-md">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/90">
              Enterprise Receivables Platform
            </p>
            <h1 className="text-3xl xl:text-[34px] font-bold tracking-tight text-white leading-tight">
              Control every invoice, payment, and aging balance in one place.
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">
              Built for finance teams and B2B clients to issue invoices with configurable tax, reconcile partial
              payments, and shorten Days Sales Outstanding.
            </p>
          </div>

          {/* Crisp White Surface Card */}
          <div className="rounded-2xl bg-white text-slate-800 border border-[#E6E0D4] p-5 shadow-[0_10px_25px_-5px_rgba(120,53,15,0.18),0_4px_10px_-4px_rgba(120,53,15,0.10)] space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-3.5">
              <div>
                <p className="text-xs text-[#64748b] font-medium">Illustrative collections (MTD)</p>
                <p className="text-2xl font-bold text-[#1e293b] tracking-tight mt-0.5 tabular-nums">
                  ₹1,48,250.00
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-600">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  94.2% Collected
                </span>
                <p className="text-xs text-[#64748b] mt-1">Avg. DSO: 18 days</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {SAMPLE_INVOICES.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-lg bg-[#FAF7F2] border border-[#E6E0D4] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#1e293b]">{inv.id}</p>
                    <p className="text-[#64748b] text-[11px]">{inv.client}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-[#1e293b] tabular-nums">{inv.amount}</span>
                    {inv.tone === 'emerald' && (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-600 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        {inv.status}
                      </span>
                    )}
                    {inv.tone === 'amber' && (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-600 border border-amber-200">
                        <Clock className="h-3 w-3" />
                        {inv.status}
                      </span>
                    )}
                    {inv.tone === 'stone' && (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-[#F3EFE6] text-[#9A5B00] border border-[#E6E0D4]">
                        {inv.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Trust Footer */}
        <div className="relative z-10 flex items-center justify-between text-xs text-white/90 border-t border-white/25 pt-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-white" />
            <span>256-bit TLS Encrypted &bull; Role-Based Access</span>
          </div>
          <span className="font-medium">v1.0</span>
        </div>
      </aside>

      {/* Right Cream Surface & White Form Card */}
      <main className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-14 bg-[#FAF7F2]">
        {/* Mobile Brand Header */}
        <div className="flex lg:hidden items-center gap-3">
          <img
            src="/Qwerty%20Nova.jpeg"
            alt="Qwerty Nova logo"
            className="w-10 h-10 rounded-xl object-cover shadow-md ring-1 ring-[#E6E0D4] bg-white"
          />
          <div>
            <span className="text-base font-bold text-[#1e293b] block leading-none">
              Qwerty Nova
            </span>
            <span className="text-[11px] text-[#64748b] mt-0.5 block">
              Invoice, Billing &amp; AR Hub
            </span>
          </div>
        </div>

        {/* Centered White Form Card */}
        <div className="w-full max-w-[440px] mx-auto my-auto py-8">
          <div className="bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06),0_1px_2px_-1px_rgba(120,53,15,0.04)] p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#1e293b]">{heading}</h2>
              <p className="text-sm text-[#64748b] mt-1.5">{subheading}</p>
            </div>

            {children}
          </div>
        </div>

        {/* Consistent Subtle Footer */}
        <footer className="border-t border-[#E6E0D4] pt-4 flex items-center justify-between text-xs text-[#64748b]">
          <span>Invoice, Billing &amp; Accounts Receivable Hub</span>
          <div className="flex items-center gap-2 font-medium text-[#1e293b]">
            <img
              src="/Qwerty%20Nova.jpeg"
              alt="Qwerty Nova"
              className="w-4 h-4 rounded object-cover"
            />
            <span>Qwerty Nova</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
