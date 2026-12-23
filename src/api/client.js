const API_URL = import.meta.env.VITE_API_URL ?? '';

const RETRYABLE = new Set([502, 503, 504]);
const MAX_ATTEMPTS = 4;
const TIMEOUT_MS = 4000;
const RETRY_DELAY_MS = 500;
const WRITE_TIMEOUT_MS = 15000;
const WRITE_UNAVAILABLE = 'Saving is temporarily unavailable. Please try again in a moment.';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Only reads and sign-in are safe to replay; other writes are sent once.
const isReplayable = (method, path) => method === 'GET' || path === '/auth/login';

const isTransientFailure = (err) => err.name === 'AbortError' || err instanceof TypeError;

function buildOptions({ method, body, token }) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { method, headers, body: body ? JSON.stringify(body) : undefined };
}

async function fetchWithTimeout(url, options, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function send(path, { method = 'GET', body, token } = {}) {
  const options = buildOptions({ method, body, token });
  const attempts = isReplayable(method, path) ? MAX_ATTEMPTS : 1;
  const timeout = timeoutFor(method, path);

  for (let attempt = 1; ; attempt++) {
    const last = attempt >= attempts;
    let res;
    try {
      res = await fetchWithTimeout(`${API_URL}/api${path}`, options, timeout);
    } catch (err) {
      if (last || !isTransientFailure(err)) throw err;
      await sleep(RETRY_DELAY_MS);
      continue;
    }
    if (!last && RETRYABLE.has(res.status)) {
      await sleep(RETRY_DELAY_MS);
      continue;
    }
    return readResponse(res);
  }
}

const timeoutFor = (method, path) => (isReplayable(method, path) ? TIMEOUT_MS : WRITE_TIMEOUT_MS);
const isOutage = (err) => isTransientFailure(err) || err.status >= 500;

// A write that fails because the service is down gets one clear message on every page.
async function request(path, options = {}) {
  try {
    return await send(path, options);
  } catch (err) {
    if (isReplayable(options.method ?? 'GET', path) || !isOutage(err)) throw err;
    const unavailable = new Error(WRITE_UNAVAILABLE);
    unavailable.status = err.status ?? 0;
    throw unavailable;
  }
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
