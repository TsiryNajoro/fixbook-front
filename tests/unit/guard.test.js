import { describe, expect, it, vi } from 'vitest';
import { makeGuard } from '../../src/utils/guard.js';

describe('makeGuard', () => {
  it('clears the message and runs the action with its arguments', async () => {
    const report = vi.fn();
    const action = vi.fn().mockResolvedValue();
    await makeGuard(report)(action)('a', 'b');
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('');
    expect(action).toHaveBeenCalledWith('a', 'b');
  });

  it('reports the error message instead of throwing', async () => {
    const report = vi.fn();
    const action = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(makeGuard(report)(action)()).resolves.toBeUndefined();
    expect(report).toHaveBeenLastCalledWith('boom');
  });
});
