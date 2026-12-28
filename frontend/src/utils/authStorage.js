const USERS_KEY = 'qwertynova_users';
const SESSION_KEY = 'qwertynova_session';

export const DEMO_ACCOUNTS = [
  {
    id: 'usr-admin-01',
    fullName: 'Arjun Mehta',
    email: 'admin@qwertynova.io',
    password: 'Password@123',
    company: 'Qwerty Nova',
    role: 'admin',
    roleLabel: 'Admin Panel',
  },
  {
    id: 'usr-mgr-01',
    fullName: 'Priya Nair',
    email: 'manager@qwertynova.io',
    password: 'Password@123',
    company: 'Qwerty Nova',
    role: 'manager',
    roleLabel: 'Manager Panel',
  },
  {
    id: 'usr-client-01',
    fullName: 'Rohan Kapoor',
    email: 'client@acmecorp.com',
    password: 'Password@123',
    company: 'Acme Manufacturing Pvt. Ltd.',
    role: 'user',
    roleLabel: 'Client Portal',
  },
];

function ensureSeededUsers() {
  const existing = localStorage.getItem(USERS_KEY);
  if (!existing) {
    localStorage.setItem(USERS_KEY, JSON.stringify(DEMO_ACCOUNTS));
    return DEMO_ACCOUNTS;
  }
  try {
    const parsed = JSON.parse(existing);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEMO_ACCOUNTS;
  } catch {
    localStorage.setItem(USERS_KEY, JSON.stringify(DEMO_ACCOUNTS));
    return DEMO_ACCOUNTS;
  }
}

export function getUsers() {
  return ensureSeededUsers();
}

export function authenticateUser(email, password) {
  const users = ensureSeededUsers();
  const normalized = email.trim().toLowerCase();
  const user = users.find((u) => u.email.toLowerCase() === normalized);

  if (!user) {
    return { ok: false, error: 'No account found with this work email.' };
  }
  if (user.password !== password) {
    return { ok: false, error: 'Incorrect password. Please try again.' };
  }

  const session = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    company: user.company,
    role: user.role,
    roleLabel: user.roleLabel,
    loggedInAt: new Date().toISOString(),
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, session };
}

export function registerUser({ fullName, email, company, role, password }) {
  const users = ensureSeededUsers();
  const normalized = email.trim().toLowerCase();

  if (users.some((u) => u.email.toLowerCase() === normalized)) {
    return { ok: false, error: 'An account with this work email already exists.' };
  }

  const roleLabels = {
    admin: 'Admin Panel',
    manager: 'Manager Panel',
    user: 'Client Portal',
  };

  const newUser = {
    id: `usr-${Date.now()}`,
    fullName: fullName.trim(),
    email: normalized,
    password,
    company: company.trim(),
    role,
    roleLabel: roleLabels[role] || 'Client Portal',
  };

  const updated = [...users, newUser];
  localStorage.setItem(USERS_KEY, JSON.stringify(updated));

  const session = {
    id: newUser.id,
    fullName: newUser.fullName,
    email: newUser.email,
    company: newUser.company,
    role: newUser.role,
    roleLabel: newUser.roleLabel,
    loggedInAt: new Date().toISOString(),
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return { ok: true, session };
}

export function getActiveSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}
