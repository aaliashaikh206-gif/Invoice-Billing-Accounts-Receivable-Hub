import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Building2,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Briefcase,
} from 'lucide-react';
import AuthLayout from '../components/auth/AuthLayout';
import { registerUser } from '../utils/authStorage';

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin — Business Owner / Full Control' },
  { value: 'manager', label: 'Manager — Finance & AR Operations' },
  { value: 'user', label: 'Client — Customer Billing Portal' },
];

function getPasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['', 'bg-red-600', 'bg-amber-500', 'bg-[#d98200]', 'bg-emerald-600'];
  return { score, label: labels[score], color: colors[score] };
}

export default function SignupPage({ onAuthSuccess }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    company: '',
    role: 'admin',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(form.password), [form.password]);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!form.fullName.trim() || !form.email.trim() || !form.company.trim()) {
      setError('Please fill in your full name, work email, and company name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid work email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!form.acceptTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const result = registerUser(form);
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
      heading="Create your account"
      subheading="Set up your organization profile to manage invoices and receivables."
    >
      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 px-3.5 py-3 text-xs text-red-600"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        {/* Full Name */}
        <div>
          <label htmlFor="signup-name" className="block text-xs font-medium text-[#1e293b] mb-1">
            Full Name
          </label>
          <div className="relative">
            <User className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              value={form.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              placeholder="Arjun Mehta"
              className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3.5 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
            />
          </div>
        </div>

        {/* Work Email */}
        <div>
          <label htmlFor="signup-email" className="block text-xs font-medium text-[#1e293b] mb-1">
            Work Email
          </label>
          <div className="relative">
            <Mail className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="arjun@qwertynova.io"
              className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3.5 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
            />
          </div>
        </div>

        {/* Company & Role */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="signup-company" className="block text-xs font-medium text-[#1e293b] mb-1">
              Company Name
            </label>
            <div className="relative">
              <Building2 className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-company"
                type="text"
                autoComplete="organization"
                value={form.company}
                onChange={(e) => updateField('company', e.target.value)}
                placeholder="Qwerty Nova"
                className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3.5 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
              />
            </div>
          </div>

          <div>
            <label htmlFor="signup-role" className="block text-xs font-medium text-[#1e293b] mb-1">
              Account Role
            </label>
            <div className="relative">
              <Briefcase className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="signup-role"
                value={form.role}
                onChange={(e) => updateField('role', e.target.value)}
                className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3 py-2.5 text-sm text-[#1e293b] focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label.split(' — ')[0]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Password + Strength Meter */}
        <div>
          <label htmlFor="signup-password" className="block text-xs font-medium text-[#1e293b] mb-1">
            Password
          </label>
          <div className="relative">
            <Lock className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              placeholder="Minimum 8 characters"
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

          {form.password && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 grid grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className={`h-1 rounded-full transition-colors ${
                      strength.score >= level ? strength.color : 'bg-[#E6E0D4]'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-medium text-[#64748b] w-12 text-right">
                {strength.label}
              </span>
            </div>
          )}
        </div>

        {/* Confirm Password */}
        <div>
          <label
            htmlFor="signup-confirm-password"
            className="block text-xs font-medium text-[#1e293b] mb-1"
          >
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="h-4 w-4 text-[#64748b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="signup-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => updateField('confirmPassword', e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-lg border border-[#E6E0D4] bg-[#FFFEFC] pl-10 pr-3.5 py-2.5 text-sm text-[#1e293b] placeholder:text-slate-400 focus:outline-none focus:border-[#d98200] focus:ring-2 focus:ring-[#f5b700]/20 transition"
            />
          </div>
        </div>

        {/* Terms */}
        <label className="flex items-start gap-2.5 pt-1 text-xs text-[#64748b] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={form.acceptTerms}
            onChange={(e) => updateField('acceptTerms', e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#E6E0D4] accent-[#d98200]"
          />
          <span>
            I agree to the{' '}
            <span className="font-medium text-[#1e293b] underline underline-offset-2">
              Terms of Service
            </span>{' '}
            and{' '}
            <span className="font-medium text-[#1e293b] underline underline-offset-2">
              Privacy Policy
            </span>
            .
          </span>
        </label>

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#d98200] hover:bg-[#b45309] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
        >
          {isSubmitting ? 'Creating workspace...' : 'Create Account'}
          {!isSubmitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      {/* Switch to Login */}
      <p className="mt-6 text-center text-xs text-[#64748b]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#9A5B00] hover:text-[#b45309]">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
