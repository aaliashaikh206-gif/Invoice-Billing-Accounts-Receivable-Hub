import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import SessionPreviewPage from './pages/SessionPreviewPage';
import AdminLayout from './components/layout/AdminLayout';
import ManagerLayout from './components/layout/ManagerLayout';
import PortalLayout from './components/layout/PortalLayout';
import AdminDashboard from './pages/admin/AdminDashboard';
import ManagerDashboard from './pages/manager/ManagerDashboard';
import PortalDashboard from './pages/portal/PortalDashboard';
import PortalInvoicesPage from './pages/portal/PortalInvoicesPage';
import PortalPaymentsPage from './pages/portal/PortalPaymentsPage';
import PortalCreditNotesPage from './pages/portal/PortalCreditNotesPage';
import PortalLedgerPage from './pages/portal/PortalLedgerPage';
import InvoicesPage from './pages/admin/InvoicesPage';
import ReceivablesPage from './pages/admin/ReceivablesPage';
import PaymentsPage from './pages/admin/PaymentsPage';
import CreditNotesPage from './pages/admin/CreditNotesPage';
import RemindersPage from './pages/admin/RemindersPage';
import ClientsLedgerPage from './pages/admin/ClientsLedgerPage';
import ReportsPage from './pages/admin/ReportsPage';
import SettingsPage from './pages/admin/SettingsPage';
import { BillingProvider } from './context/BillingContext';
import { clearSession, getActiveSession } from './utils/authStorage';

export default function App() {
  const [session, setSession] = useState(() => getActiveSession());

  const testAdminSession = session?.role === 'admin'
    ? session
    : {
        id: 'usr-admin-test',
        fullName: 'Arjun Mehta',
        email: 'admin@qwertynova.io',
        company: 'Qwerty Nova',
        role: 'admin',
        roleLabel: 'Admin Panel',
      };

  const testManagerSession =
    session?.role === 'manager'
      ? session
      : {
          id: 'usr-mgr-test',
          fullName: 'Priya Nair',
          email: 'manager@qwertynova.io',
          company: 'Qwerty Nova',
          role: 'manager',
          roleLabel: 'Manager Panel',
        };

  const testClientSession =
    session?.role === 'user'
      ? session
      : {
          id: 'usr-client-test',
          fullName: 'Rohan Kapoor',
          email: 'client@acmecorp.com',
          company: 'Acme Manufacturing Pvt. Ltd.',
          role: 'user',
          roleLabel: 'Client Portal',
        };

  const handleSignOut = () => {
    clearSession();
    setSession(null);
    window.location.href = '/login';
  };

  const defaultRoute = session
    ? session.role === 'admin'
      ? '/admin/dashboard'
      : session.role === 'manager'
      ? '/manager/dashboard'
      : '/portal/dashboard'
    : '/login';

  return (
    <BillingProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={<LoginPage onAuthSuccess={(newSession) => setSession(newSession)} />}
          />
          <Route
            path="/signup"
            element={<SignupPage onAuthSuccess={(newSession) => setSession(newSession)} />}
          />
          <Route
            path="/session"
            element={<SessionPreviewPage session={session} onSignOut={handleSignOut} />}
          />

          {/* Admin Panel Routes (direct access enabled for testing) */}
          <Route
            path="/admin"
            element={<AdminLayout session={testAdminSession} onSignOut={handleSignOut} />}
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="receivables" element={<ReceivablesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="credit-notes" element={<CreditNotesPage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="clients" element={<ClientsLedgerPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* Manager Panel Routes (direct access enabled for testing) */}
          <Route
            path="/manager"
            element={<ManagerLayout session={testManagerSession} onSignOut={handleSignOut} />}
          >
            <Route index element={<Navigate to="/manager/dashboard" replace />} />
            <Route path="dashboard" element={<ManagerDashboard />} />
            <Route path="invoices" element={<InvoicesPage allowDelete={false} />} />
            <Route path="receivables" element={<ReceivablesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="credit-notes" element={<CreditNotesPage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="clients" element={<ClientsLedgerPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>

          {/* Client / User Portal Routes (direct access enabled for testing) */}
          <Route
            path="/portal"
            element={<PortalLayout session={testClientSession} onSignOut={handleSignOut} />}
          >
            <Route index element={<Navigate to="/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboard />} />
            <Route path="invoices" element={<PortalInvoicesPage />} />
            <Route path="payments" element={<PortalPaymentsPage />} />
            <Route path="credit-notes" element={<PortalCreditNotesPage />} />
            <Route path="ledger" element={<PortalLedgerPage />} />
          </Route>
          <Route path="/client" element={<Navigate to="/portal/dashboard" replace />} />

          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
        </Routes>
      </BrowserRouter>
    </BillingProvider>
  );
}
