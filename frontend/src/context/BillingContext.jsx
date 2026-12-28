import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_CLIENTS,
  INITIAL_CREDIT_NOTES,
  INITIAL_INVOICES,
  INITIAL_PAYMENTS,
  INITIAL_REMINDERS,
  INITIAL_SETTINGS,
} from '../data/billingSeed';
import { calculateInvoiceTotals, getAgingBucket, getDaysOverdue } from '../utils/formatters';

const STORAGE_KEY = 'qwertynova_billing_v1';

const BillingContext = createContext(null);

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.invoices) && Array.isArray(parsed.clients)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to seed data
  }
  return {
    clients: INITIAL_CLIENTS,
    invoices: INITIAL_INVOICES,
    payments: INITIAL_PAYMENTS,
    creditNotes: INITIAL_CREDIT_NOTES,
    reminders: INITIAL_REMINDERS,
    settings: INITIAL_SETTINGS,
  };
}

export function BillingProvider({ children }) {
  const [state, setState] = useState(loadInitialState);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const enrichedInvoices = useMemo(() => {
    const clientMap = Object.fromEntries(state.clients.map((c) => [c.id, c]));
    return state.invoices.map((inv) => {
      const totals = calculateInvoiceTotals(
        inv.items,
        inv.discountType,
        inv.discountValue,
        inv.taxRate
      );
      const paidAmount = state.payments
        .filter((p) => p.invoiceId === inv.id)
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      const appliedCredit = state.creditNotes
        .filter((cn) => cn.invoiceId === inv.id && cn.status === 'Applied')
        .reduce((sum, cn) => sum + (Number(cn.amount) || 0), 0);

      const balance = Math.max(0, Number((totals.total - paidAmount - appliedCredit).toFixed(2)));
      const daysOverdue = getDaysOverdue(inv.dueDate);

      let computedStatus = inv.status;
      if (inv.status !== 'Draft') {
        if (balance <= 0.01) {
          computedStatus = 'Paid';
        } else if (paidAmount > 0 || appliedCredit > 0) {
          computedStatus = daysOverdue > 0 ? 'Overdue' : 'Partially Paid';
        } else if (daysOverdue > 0) {
          computedStatus = 'Overdue';
        } else {
          computedStatus = 'Sent';
        }
      }

      const client = clientMap[inv.clientId];
      const agingBucket = inv.status === 'Draft' ? 'Draft' : getAgingBucket(inv.dueDate, balance);

      return {
        ...inv,
        ...totals,
        paidAmount: Number(paidAmount.toFixed(2)),
        appliedCredit: Number(appliedCredit.toFixed(2)),
        balance,
        daysOverdue,
        agingBucket,
        computedStatus,
        clientName: client?.company || 'Unknown Client',
        clientContact: client?.name || '',
      };
    });
  }, [state.invoices, state.payments, state.creditNotes, state.clients]);

  const enrichedClients = useMemo(() => {
    return state.clients.map((client) => {
      const clientInvoices = enrichedInvoices.filter(
        (inv) => inv.clientId === client.id && inv.computedStatus !== 'Draft'
      );
      const totalInvoiced = clientInvoices.reduce((s, inv) => s + inv.total, 0);
      const totalPaid = clientInvoices.reduce((s, inv) => s + inv.paidAmount, 0);
      const totalCredits = clientInvoices.reduce((s, inv) => s + inv.appliedCredit, 0);
      const outstanding = clientInvoices.reduce((s, inv) => s + inv.balance, 0);

      return {
        ...client,
        invoiceCount: clientInvoices.length,
        totalInvoiced: Number(totalInvoiced.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        totalCredits: Number(totalCredits.toFixed(2)),
        outstanding: Number(outstanding.toFixed(2)),
      };
    });
  }, [state.clients, enrichedInvoices]);

  const metrics = useMemo(() => {
    const activeInvoices = enrichedInvoices.filter((i) => i.computedStatus !== 'Draft');
    const totalInvoiced = activeInvoices.reduce((s, i) => s + i.total, 0);
    const totalReceived = activeInvoices.reduce((s, i) => s + i.paidAmount, 0);
    const totalOutstanding = activeInvoices.reduce((s, i) => s + i.balance, 0);
    const overdueInvoices = activeInvoices.filter((i) => i.computedStatus === 'Overdue' || (i.balance > 0 && i.daysOverdue > 0));
    const overdueAmount = overdueInvoices.reduce((s, i) => s + i.balance, 0);
    const totalRevenue = totalInvoiced;
    const avgDSO = totalInvoiced > 0 ? Math.round((totalOutstanding / totalInvoiced) * 90) : 0;

    return {
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalInvoiced: Number(totalInvoiced.toFixed(2)),
      totalReceived: Number(totalReceived.toFixed(2)),
      totalOutstanding: Number(totalOutstanding.toFixed(2)),
      overdueCount: overdueInvoices.length,
      overdueAmount: Number(overdueAmount.toFixed(2)),
      avgDSO,
    };
  }, [enrichedInvoices]);

  // Actions
  const addInvoice = (invoiceData) => {
    const nextNum = state.invoices.length + 421;
    const invoiceNumber =
      invoiceData.invoiceNumber || `${state.settings.invoicePrefix}${String(nextNum).padStart(4, '0')}`;
    const newInv = {
      ...invoiceData,
      id: `inv-${Date.now()}`,
      invoiceNumber,
    };
    setState((prev) => ({ ...prev, invoices: [newInv, ...prev.invoices] }));
    return newInv;
  };

  const updateInvoiceStatus = (id, status) => {
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => (inv.id === id ? { ...inv, status } : inv)),
    }));
  };

  const deleteInvoice = (id) => {
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.filter((inv) => inv.id !== id),
      payments: prev.payments.filter((p) => p.invoiceId !== id),
      creditNotes: prev.creditNotes.filter((cn) => cn.invoiceId !== id),
      reminders: prev.reminders.filter((r) => r.invoiceId !== id),
    }));
  };

  const recordPayment = ({ invoiceId, amount, paymentDate, method, reference, notes }) => {
    const newPayment = {
      id: `pay-${Date.now()}`,
      invoiceId,
      amount: Number(amount),
      paymentDate,
      method,
      reference: reference || `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
      notes: notes || '',
    };
    setState((prev) => ({ ...prev, payments: [newPayment, ...prev.payments] }));
    return newPayment;
  };

  const addCreditNote = ({ invoiceId, date, amount, reason, status }) => {
    const nextNum = state.creditNotes.length + 13;
    const newCn = {
      id: `cn-${Date.now()}`,
      creditNoteNumber: `CN-2026-${String(nextNum).padStart(3, '0')}`,
      invoiceId,
      date,
      amount: Number(amount),
      reason,
      status: status || 'Issued',
    };
    setState((prev) => ({ ...prev, creditNotes: [newCn, ...prev.creditNotes] }));
    return newCn;
  };

  const applyCreditNote = (id) => {
    setState((prev) => ({
      ...prev,
      creditNotes: prev.creditNotes.map((cn) => (cn.id === id ? { ...cn, status: 'Applied' } : cn)),
    }));
  };

  const addReminder = ({ invoiceId, reminderDate, channel, note }) => {
    const newRem = {
      id: `rem-${Date.now()}`,
      invoiceId,
      reminderDate,
      channel: channel || 'Email',
      note: note || '',
      status: 'Pending',
    };
    setState((prev) => ({ ...prev, reminders: [newRem, ...prev.reminders] }));
    return newRem;
  };

  const updateReminderStatus = (id, status) => {
    setState((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
  };

  const addClient = (clientData) => {
    const newClient = {
      ...clientData,
      id: `cli-${Date.now()}`,
    };
    setState((prev) => ({ ...prev, clients: [newClient, ...prev.clients] }));
    return newClient;
  };

  const updateClient = (id, clientData) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === id ? { ...c, ...clientData } : c)),
    }));
  };

  const updateSettings = (newSettings) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...newSettings } }));
  };

  const resetDemoData = () => {
    const fresh = {
      clients: INITIAL_CLIENTS,
      invoices: INITIAL_INVOICES,
      payments: INITIAL_PAYMENTS,
      creditNotes: INITIAL_CREDIT_NOTES,
      reminders: INITIAL_REMINDERS,
      settings: INITIAL_SETTINGS,
    };
    setState(fresh);
  };

  return (
    <BillingContext.Provider
      value={{
        clients: enrichedClients,
        invoices: enrichedInvoices,
        payments: state.payments,
        creditNotes: state.creditNotes,
        reminders: state.reminders,
        settings: state.settings,
        metrics,
        addInvoice,
        updateInvoiceStatus,
        deleteInvoice,
        recordPayment,
        addCreditNote,
        applyCreditNote,
        addReminder,
        updateReminderStatus,
        addClient,
        updateClient,
        updateSettings,
        resetDemoData,
      }}
    >
      {children}
    </BillingContext.Provider>
  );
}

export function useBilling() {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used inside BillingProvider');
  return ctx;
}
