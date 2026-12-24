import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/client.js';

const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const UNAVAILABLE = /Saving is temporarily unavailable/;

describe('API client writes during an outage', () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows one clear message after a 503 and sends the write only once', async () => {
    fetchMock.mockResolvedValue(reply(503, { error: 'Service temporarily unavailable' }));
    await expect(api.addComment('t', 'p1', 'hi')).rejects.toMatchObject({
      message: expect.stringMatching(UNAVAILABLE),
      status: 503,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the same message after a 500 from the database', async () => {
    fetchMock.mockResolvedValue(reply(500, { error: 'Internal error' }));
    await expect(api.addComment('t', 'p1', 'hi')).rejects.toThrow(UNAVAILABLE);
  });

  it('shows the same message after a network cut', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.addComment('t', 'p1', 'hi')).rejects.toMatchObject({
      message: expect.stringMatching(UNAVAILABLE),
      status: 0,
    });
  });

  it('keeps the server message when the write is refused (400)', async () => {
    fetchMock.mockResolvedValue(reply(400, { error: 'Text is required' }));
    await expect(api.addComment('t', 'p1', '')).rejects.toMatchObject({
      message: 'Text is required',
      status: 400,
    });
  });

  it('gives a write 15 seconds before giving up', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, { signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        }),
    );
    let outcome = 'pending';
    const call = api.addComment('t', 'p1', 'hi').catch((err) => {
      outcome = err.message;
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(outcome).toBe('pending');
    await vi.advanceTimersByTimeAsync(11000);
    await call;
    expect(outcome).toMatch(UNAVAILABLE);
  });
});
