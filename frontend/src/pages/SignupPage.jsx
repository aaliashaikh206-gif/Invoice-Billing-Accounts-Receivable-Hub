import React from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout';

export default function SignupPage() {
  return <AuthLayout heading="Request workspace access" subheading="Accounts are created by your workspace administrator.">
    <p className="text-sm text-[#64748b] mb-5">Contact your administrator for a manager or client account. For a new local installation, the first administrator is created using the backend setup command.</p>
    <Link to="/login" className="block text-center rounded-lg bg-[#d98200] text-white font-semibold p-3">Back to sign in</Link>
  </AuthLayout>;
}
