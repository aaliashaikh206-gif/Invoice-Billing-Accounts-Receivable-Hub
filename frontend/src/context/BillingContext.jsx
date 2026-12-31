import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../utils/authStorage';

const BillingContext = createContext(null);
const json = (method, body) => ({ method, ...(body !== undefined ? { body } : {}) });

export function BillingProvider({ children, session }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const busy = useRef(false);
  const mounted = useRef(true);

  async function refresh() {
    const data = await api('/billing/state');
    if (mounted.current) setState(data);
  }

  useEffect(() => {
    mounted.current = true;
    refresh().catch((e) => { if (mounted.current) setError(e.message); })
      .finally(() => { if (mounted.current) setLoading(false); });
    return () => { mounted.current = false; };
  }, []);

  async function mutate(path, method, body) {
    if (busy.current) return null;
    busy.current = true;
    setError('');
    try {
      const result = await api(path, json(method, body));
      try { await refresh(); } catch (e) {
        if (mounted.current) setError('Saved, but refresh failed: ' + e.message + '. Reload data before trying again.');
      }
      return result ?? true;
    } catch (e) {
      if (mounted.current) setError(e.message);
      return null;
    } finally {
      busy.current = false;
    }
  }

  if (!state) return (
    <div className="min-h-screen grid place-items-center bg-[#FAF7F2] p-6">
      <div className="rounded-xl bg-white border border-[#E6E0D4] p-6 max-w-md text-center">
        <p>{loading ? 'Loading billing workspace…' : error || 'Unable to load workspace.'}</p>
        {!loading && <button className="mt-4 text-[#9A5B00] underline" onClick={() => {
          setLoading(true); setError(''); refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
        }}>Retry</button>}
      </div>
    </div>
  );

  const actions = {
    addInvoice: body => mutate('/invoices', 'POST', body),
    updateInvoiceStatus: (id, status) => mutate(`/invoices/${id}/status`, 'PATCH', { status }),
    deleteInvoice: id => mutate(`/invoices/${id}`, 'DELETE'),
    recordPayment: body => mutate(session.role === 'user' ? '/payment-claims' : '/payments', 'POST', body),
    reviewPayment: (id, action) => mutate(`/payments/${id}/${action}`, 'POST'),
    addCreditNote: body => mutate('/credit-notes', 'POST', body),
    applyCreditNote: id => mutate(`/credit-notes/${id}/apply`, 'POST'),
    addReminder: body => mutate('/reminders', 'POST', body),
    updateReminderStatus: (id, status) => mutate(`/reminders/${id}/status`, 'PATCH', { status }),
    addClient: body => mutate('/clients', 'POST', body),
    updateClient: (id, body) => mutate(`/clients/${id}`, 'PUT', body),
    updateSettings: ({id, currency, ...body}) => mutate('/settings', 'PUT', body),
  };

  return (
    <BillingContext.Provider value={{ ...state, ...actions }}>
      {error && <div role="alert" className="fixed z-[100] top-3 right-3 left-3 sm:left-auto sm:max-w-md rounded-xl bg-red-50 border border-red-300 p-4 shadow-lg text-red-800 text-sm">
        {error} <button className="ml-3 underline" onClick={() => setError('')}>Dismiss</button>
      </div>}
      {children}
    </BillingContext.Provider>
  );
}

export function useBilling() {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used inside BillingProvider');
  return ctx;
}
