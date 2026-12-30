import React, { useState, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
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
import { clearSession } from './utils/authStorage';

function getHomeRoute(session) {
  if (!session) return '/login';
  if (session.role === 'admin') return '/admin/dashboard';
  if (session.role === 'manager') return '/manager/dashboard';
  return '/portal/dashboard';
}

function RequireRole({ session, allowedRole, children }) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== allowedRole) return <Navigate to={getHomeRoute(session)} replace />;
  return children;
}

export default function App() {
  const [session, setSession] = useState(null);
  useEffect(() => {
    const expired = () => setSession(null);
    window.addEventListener("billing-session-expired", expired);
    return () => window.removeEventListener("billing-session-expired", expired);
  }, []);

  const handleSignOut = async () => {
    try { await clearSession(); } catch { window.alert("Could not contact the server to revoke the session. Signed out locally."); }
    finally { setSession(null); }
  };

  const homeRoute = getHomeRoute(session);

  const routes = (
        <Routes>
          {/* Auth Routes */}
          <Route
            path="/login"
            element={
              session ? (
                <Navigate to={homeRoute} replace />
              ) : (
                <LoginPage onAuthSuccess={(newSession) => setSession(newSession)} />
              )
            }
          />
          <Route
            path="/signup"
            element={
              session ? (
                <Navigate to={homeRoute} replace />
              ) : (
                <SignupPage onAuthSuccess={(newSession) => setSession(newSession)} />
              )
            }
          />

          {/* Admin Panel Routes */}
          <Route
            path="/admin"
            element={
              <RequireRole session={session} allowedRole="admin">
                <AdminLayout session={session} onSignOut={handleSignOut} />
              </RequireRole>
            }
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

          {/* Manager Panel Routes */}
          <Route
            path="/manager"
            element={
              <RequireRole session={session} allowedRole="manager">
                <ManagerLayout session={session} onSignOut={handleSignOut} />
              </RequireRole>
            }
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

          {/* Client / User Portal Routes */}
          <Route
            path="/portal"
            element={
              <RequireRole session={session} allowedRole="user">
                <PortalLayout session={session} onSignOut={handleSignOut} />
              </RequireRole>
            }
          >
            <Route index element={<Navigate to="/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboard />} />
            <Route path="invoices" element={<PortalInvoicesPage />} />
            <Route path="payments" element={<PortalPaymentsPage />} />
            <Route path="credit-notes" element={<PortalCreditNotesPage />} />
            <Route path="ledger" element={<PortalLedgerPage />} />
          </Route>

          <Route path="*" element={<Navigate to={homeRoute} replace />} />
        </Routes>
  );
  return <BrowserRouter>{session ? <BillingProvider key={session.id} session={session}>{routes}</BillingProvider> : routes}</BrowserRouter>;
}
