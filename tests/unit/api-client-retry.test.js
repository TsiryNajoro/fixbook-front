import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client.js';

const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe('API client resilience', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  // A read that hits a dead pod (503) is replayed and the caller never sees the failure.
  it('retries a read after a 503 and returns the data', async () => {
    fetchMock.mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200, { problems: [] }));

    await expect(api.listProblems('fake-token')).resolves.toEqual({ problems: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // Sign-in is safe to replay, including after a network cut.
  it('retries sign-in after a network error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(reply(200, { token: 'fake-token' }));

    await expect(api.login({ email: 'dev@example.test', password: 'fake-password' })).resolves.toEqual({ token: 'fake-token' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  // Other writes are sent once so a retry can never create a duplicate.
  it('never replays a write', async () => {
    fetchMock.mockResolvedValue(reply(503));

    await expect(api.createProblem('fake-token', { title: 'Fake issue' })).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // The error carries the HTTP status so the session is only dropped on a real 401.
  it('exposes the HTTP status on errors without retrying a 401', async () => {
    fetchMock.mockResolvedValue(reply(401, { error: 'Invalid or expired token' }));

    await expect(api.me('fake-token')).rejects.toMatchObject({ status: 401, message: 'Invalid or expired token' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
