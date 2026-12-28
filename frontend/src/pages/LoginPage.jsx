import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../components/auth/AuthLayout';
import { authenticateUser, DEMO_ACCOUNTS } from '../utils/authStorage';

export default function LoginPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [forgotNotice, setForgotNotice] = useState('');

  const handleQuickFill = (account) => {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
    setForgotNotice('');
  };

  const handleForgotPassword = () => {
    setError('');
    if (!email.trim()) {
      setForgotNotice('Enter your work email above, then click Forgot password to receive a reset link.');
      return;
    }
    setForgotNotice(`Password reset instructions have been queued for ${email.trim()}.`);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    setForgotNotice('');

    if (!email.trim() || !password) {
      setError('Please enter both your work email and password.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const result = authenticateUser(email, password);
      setIsSubmitting(false);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      onAuthSuccess?.(result.session);
      navigate(
        result.session.role === 'admin'
          ? '/admin/dashboard'
          : result.session.role === 'manager'
          ? '/manager/dashboard'
          : '/portal/dashboard'
      );
    }, 250);
  };

  return (
    <AuthLayout
      heading="Sign in to your workspace"
      subheading="Access your billing, receivables, and client ledger."
    >
      {/* Demo Role Quick-Fill */}
      <div className="mb-6 rounded-xl bg-[#FAF7F2] border border-[#E6E0D4] p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
            Quick Demo Credentials
          </span>
          <span className="text-[11px] text-[#64748b]">1-click fill</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {DEMO_ACCOUNTS.map((acc) => {
            const isSelected = email === acc.email;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => handleQuickFill(acc)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#F5B700] via-[#E39600] to-[#C87600] text-white border-transparent shadow-sm'
                    : 'bg-white text-[#1e293b] border-[#E6E0D4] hover:bg-amber-50'
                }`}
              >
                {acc.role === 'admin' ? 'Admin' : acc.role === 'manager' ? 'Manager' : 'Client'}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-3.5 py-3 text-xs text-red-600"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {forgotNotice && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-lg bg-amber-50 border border-[#E6E0D4] px-3.5 py-3 text-xs text-[#9A5B00]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#d98200]" />
          <span>{forgotNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Work Email */}
        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-[#1e293b] mb-1.5">
            Work Email
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@qwertynova.io"
              className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3.5 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-[#1e293b]">
              Password
            </label>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-xs font-semibold text-[#9A5B00] hover:text-[#b45309] cursor-pointer"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-10 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#1e293b] cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Remember device */}
        <div className="flex items-center justify-between pt-0.5">
          <label className="inline-flex items-center gap-2 text-xs text-[#64748b] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-[#E6E0D4] accent-[#d98200]"
            />
            Keep me signed in on this device
          </label>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#d98200] hover:bg-[#b45309] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
          {!isSubmitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      {/* Switch to Signup */}
      <p className="mt-6 text-center text-xs text-[#64748b]">
        Don&apos;t have a workspace account?{' '}
        <Link to="/signup" className="font-semibold text-[#9A5B00] hover:text-[#b45309]">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
