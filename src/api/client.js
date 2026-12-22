const API_URL = import.meta.env.VITE_API_URL ?? '';

const RETRYABLE = new Set([502, 503, 504]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Only reads and login are safe to replay; other writes are sent once.
  const safe = method === 'GET' || path === '/auth/login';
  const attempts = safe ? 4 : 1;
  let lastErr;

  for (let i = 0; i < attempts; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch(`${API_URL}/api${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const last = i === attempts - 1;
      if (safe && !last && (RETRYABLE.has(res.status) || (method === 'GET' && res.status === 500))) {
        await sleep(500);
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `Request failed (${res.status})`);
        err.status = res.status;
        throw err;
      }
      return data;
    } catch (err) {
      if (err.name === 'AbortError' || err instanceof TypeError) {
        lastErr = err;
        if (i < attempts - 1) {
          await sleep(500);
          continue;
        }
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  me: (token) => request('/auth/me', { token }),
  updateProfile: (token, payload) => request('/auth/me', { method: 'PUT', body: payload, token }),
  providers: () => request('/auth/providers'),
  googleUrl: () => `${API_URL}/api/auth/google`,
  microsoftUrl: () => `${API_URL}/api/auth/microsoft`,

  listProblems: (token, params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return request(`/problems${qs ? `?${qs}` : ''}`, { token });
  },
  getProblem: (token, id) => request(`/problems/${id}`, { token }),
  createProblem: (token, payload) => request('/problems', { method: 'POST', body: payload, token }),
  updateProblem: (token, id, payload) => request(`/problems/${id}`, { method: 'PUT', body: payload, token }),
  publishProblem: (token, id) => request(`/problems/${id}/publish`, { method: 'POST', token }),
  deleteProblem: (token, id) => request(`/problems/${id}`, { method: 'DELETE', token }),
  updateSolution: (token, id, payload) => request(`/problems/${id}/solution`, { method: 'PUT', body: payload, token }),
  deleteSolution: (token, id) => request(`/problems/${id}/solution`, { method: 'DELETE', token }),
  addValidation: (token, id, comment) =>
    request(`/problems/${id}/validations`, { method: 'POST', body: { comment }, token }),
  removeValidation: (token, id, validationId) =>
    request(`/problems/${id}/validations/${validationId}`, { method: 'DELETE', token }),
  archiveProblem: (token, id, reason) => request(`/problems/${id}/archive`, { method: 'POST', body: { reason }, token }),
  unarchiveProblem: (token, id) => request(`/problems/${id}/unarchive`, { method: 'POST', token }),
  addComment: (token, id, text, parentId) =>
    request(`/problems/${id}/comments`, { method: 'POST', body: { text, parentId }, token }),
  removeComment: (token, id, commentId) => request(`/problems/${id}/comments/${commentId}`, { method: 'DELETE', token }),

  company: (token) => request('/company/me', { token }),

  listNotifications: (token) => request('/notifications', { token }),
  markNotificationRead: (token, id) => request(`/notifications/${id}/read`, { method: 'PATCH', token }),
  markAllNotificationsRead: (token) => request('/notifications/read-all', { method: 'PATCH', token }),
};

// CD automation smoke test.

// CD automation smoke test 222.
