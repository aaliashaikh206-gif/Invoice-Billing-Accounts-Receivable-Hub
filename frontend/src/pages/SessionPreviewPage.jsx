import React from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, LogOut, Shield, Building2, Mail } from 'lucide-react';
import { clearSession } from '../utils/authStorage';

export default function SessionPreviewPage({ session, onSignOut }) {
  const navigate = useNavigate();

  if (!session) {
    navigate('/login');
    return null;
  }

  const handleLogout = () => {
    clearSession();
    onSignOut?.();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col justify-between p-6 sm:px-10">
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6E0D4] shadow-[0_1px_3px_0_rgba(120,53,15,0.06),0_1px_2px_-1px_rgba(120,53,15,0.04)] p-7 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E6E0D4] pb-4">
            <div className="flex items-center gap-3">
              <img
                src="/Qwerty%20Nova.jpeg"
                alt="Qwerty Nova logo"
                className="w-10 h-10 rounded-xl object-cover shadow-md ring-1 ring-[#E6E0D4] bg-white"
              />
              <div>
                <span className="font-bold text-[#1e293b] block leading-none">Qwerty Nova</span>
                <span className="text-[11px] text-[#64748b] mt-0.5 block">
                  Invoice, Billing &amp; AR Hub
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Authenticated
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#1e293b]">Welcome, {session.fullName}</h1>
            <p className="text-sm text-[#64748b]">
              Your session is active and ready to route into your assigned panel.
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-4 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-[#1e293b]">
              <Mail className="h-4 w-4 text-[#64748b]" />
              <span>{session.email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-[#1e293b]">
              <Building2 className="h-4 w-4 text-[#64748b]" />
              <span>{session.company}</span>
            </div>
            <div className="flex items-center gap-2.5 text-[#1e293b]">
              <Shield className="h-4 w-4 text-[#d98200]" />
              <span>
                Assigned Access:{' '}
                <strong className="font-semibold text-[#9A5B00]">{session.roleLabel}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#d98200] hover:bg-[#b45309] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out &amp; Return to Login
          </button>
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
    </div>
  );
}
