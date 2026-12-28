import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Clock,
  CreditCard,
  FileMinus2,
  Bell,
  Users,
  BarChart3,
  Settings,
  Search,
  LogOut,
  Menu,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { formatCurrency } from '../../utils/formatters';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/invoices', label: 'Invoice Management', icon: FileText },
  { to: '/admin/receivables', label: 'Accounts Receivable', icon: Clock },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/credit-notes', label: 'Credit Notes', icon: FileMinus2 },
  { to: '/admin/reminders', label: 'Payment Reminders', icon: Bell },
  { to: '/admin/clients', label: 'Clients & Ledger', icon: Users },
  { to: '/admin/reports', label: 'Financial Reports', icon: BarChart3 },
  { to: '/admin/settings', label: 'Team & Settings', icon: Settings },
];

export default function AdminLayout({ session, onSignOut }) {
  const navigate = useNavigate();
  const { invoices, clients } = useBilling();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showNotif, setShowNotif] = useState(false);

  const overdueList = useMemo(
    () => invoices.filter((inv) => inv.computedStatus === 'Overdue'),
    [invoices]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matchedInvoices = invoices
      .filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.clientName.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((i) => ({
        id: i.id,
        label: `${i.invoiceNumber} — ${i.clientName}`,
        meta: formatCurrency(i.balance),
        to: '/admin/invoices',
      }));
    const matchedClients = clients
      .filter((c) => c.company.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
      .slice(0, 3)
      .map((c) => ({
        id: c.id,
        label: `${c.company} (${c.name})`,
        meta: 'Client',
        to: '/admin/clients',
      }));
    return [...matchedInvoices, ...matchedClients];
  }, [searchQuery, invoices, clients]);

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#F5B700] via-[#E39600] to-[#C87600] text-white">
      {/* Top-Left Brand Header (Same position on every page) */}
      <div className="px-5 py-5 flex items-center justify-between border-b border-white/20">
        <div className="flex items-center gap-3">
          <img
            src="/Qwerty%20Nova.jpeg"
            alt="Qwerty Nova logo"
            className="w-10 h-10 rounded-xl object-cover shadow-md ring-1 ring-white/40 bg-white shrink-0"
          />
          <div className="min-w-0">
            <span className="text-base font-bold tracking-tight text-white block leading-none truncate">
              Qwerty Nova
            </span>
            <span className="text-[11px] text-white/85 mt-1 block truncate">
              Admin Panel &bull; AR Hub
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-white/90 hover:bg-white/15 cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all ${
                isActive
                  ? 'bg-white text-[#9A5B00] font-semibold shadow-md'
                  : 'text-white/95 hover:bg-white/15 font-medium'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Sidebar Bottom User Strip */}
      <div className="p-4 border-t border-white/20">
        <div className="flex items-center gap-3 rounded-xl bg-white/15 px-3 py-2.5">
          <div className="h-8 w-8 rounded-lg bg-white text-[#9A5B00] font-bold text-xs flex items-center justify-center shrink-0 shadow-sm">
            {(session?.fullName || 'Admin')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {session?.fullName || 'Admin User'}
            </p>
            <p className="text-[11px] text-white/80 truncate">{session?.email}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF7F2] text-[#1e293b]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen shadow-sm">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* TopBar */}
        <header className="sticky top-0 z-30 bg-[#FFFEFC]/95 backdrop-blur border-b border-[#E6E0D4] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 flex-1 max-w-md relative">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#F7F4EC] border border-[#E6E0D4] text-[#1e293b] hover:bg-amber-50 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoices, clients..."
                className="w-full rounded-xl bg-[#F3EFE6] border border-[#E6E0D4] pl-9 pr-3 py-2 text-xs sm:text-sm text-[#1e293b] placeholder:text-[#64748b] focus:outline-none focus:bg-white focus:border-[#d98200] transition"
              />

              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-[#E6E0D4] shadow-lg overflow-hidden z-40">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        navigate(res.to);
                        setSearchQuery('');
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between hover:bg-amber-50/70 border-b border-[#E6E0D4]/50 last:border-b-0 cursor-pointer"
                    >
                      <span className="font-medium text-[#1e293b] truncate">{res.label}</span>
                      <span className="text-[#9A5B00] font-semibold ml-2 shrink-0">{res.meta}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotif((prev) => !prev)}
                className="relative p-2 rounded-xl bg-[#F7F4EC] border border-[#E6E0D4] text-[#1e293b] hover:bg-amber-50 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {overdueList.length > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {overdueList.length}
                  </span>
                )}
              </button>

              {showNotif && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-[#E6E0D4] shadow-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E6E0D4]">
                    <span className="text-xs font-semibold text-[#1e293b]">Overdue Alerts</span>
                    <span className="text-[11px] font-medium text-red-600">
                      {overdueList.length} overdue
                    </span>
                  </div>
                  {overdueList.length === 0 ? (
                    <p className="text-xs text-[#64748b] py-2">All invoices are up to date.</p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {overdueList.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            setShowNotif(false);
                            navigate('/admin/receivables');
                          }}
                          className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg hover:bg-amber-50/70 transition cursor-pointer"
                        >
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#1e293b] truncate">
                              {inv.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-[#64748b] truncate">
                              {inv.clientName} &bull; {formatCurrency(inv.balance)}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Role Pill */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F7F4EC] border border-[#E6E0D4] text-xs font-semibold text-[#9A5B00]">
              <span>Admin</span>
            </div>

            {/* Sign Out */}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F7F4EC] border border-[#E6E0D4] text-xs font-medium text-[#1e293b] hover:bg-amber-50 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5 text-[#64748b]" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Consistent AppShell Footer on Every Page */}
        <footer className="border-t border-[#E6E0D4] px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between text-xs text-[#64748b] print:hidden">
          <span>Invoice, Billing &amp; Accounts Receivable Hub</span>
          <div className="flex items-center gap-2 font-semibold text-[#1e293b]">
            <img
              src="/Qwerty%20Nova.jpeg"
              alt="Qwerty Nova"
              className="w-4 h-4 rounded object-cover"
            />
            <span>Qwerty Nova</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
