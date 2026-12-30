// Authentication is server-side. The opaque bearer token stays in memory.
const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
let token = null;

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
  };
  const response = await fetch(base + path, {
    method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 && token) {
      token = null;
      window.dispatchEvent(new Event('billing-session-expired'));
    }
    const message = Array.isArray(payload.detail)
      ? payload.detail.map((err) => `${err.loc?.slice(1).join('.') || 'Input'}: ${err.msg}`).join('; ')
      : payload.detail || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return response.status === 204 ? null : response.json();
}

export async function authenticateUser(email, password) {
  try {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    token = data.access_token;
    return { ok: true, session: data.session };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

export async function clearSession() {
  try {
    if (token) await api('/auth/logout', { method: 'POST' });
  } finally {
    token = null;
  }
}
