import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProblemDetail from '../../src/pages/ProblemDetail.jsx';

vi.mock('../../src/context/AuthContext.jsx', () => ({
  useAuth: () => ({ token: 'fake-token', user: { id: 'u1', name: 'Me', department: 'Engineering' } }),
}));

const reply = (status, body = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const baseProblem = {
  _id: 'p1',
  title: 'Disk full on node',
  description: 'The node ran out of disk space.',
  category: 'Infrastructure',
  application: 'api',
  environment: 'prod',
  logs: 'no space left on device',
  tags: ['disk'],
  status: 'open',
  isDraft: false,
  author: { _id: 'u2', name: 'Alice', department: 'Ops' },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  comments: [],
  solution: null,
};

const withSolution = {
  ...baseProblem,
  solution: {
    description: 'Clean the old images.',
    troubleshootingSteps: ['Run the cleanup job'],
    author: { _id: 'u3', name: 'Bob', department: 'Ops' },
    validations: [],
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  },
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/problems/p1']}>
      <Routes>
        <Route path="/problems/:id" element={<ProblemDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('entry page when saving is unavailable', () => {
  let fetchMock;

  // Reads work, every write fails like it does when MongoDB has lost its majority.
  function serve(problem) {
    fetchMock.mockImplementation((_url, options = {}) =>
      Promise.resolve(
        (options.method ?? 'GET') === 'GET'
          ? reply(200, { problem })
          : reply(503, { error: 'Service temporarily unavailable' }),
      ),
    );
  }

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a centered pop-up, keeps the entry on screen, and closes on OK', async () => {
    serve(baseProblem);
    renderPage();
    const box = await screen.findByPlaceholderText('Add a comment…');
    await userEvent.type(box, 'Hello{enter}');

    expect(await screen.findByText(/Saving is temporarily unavailable/)).toBeTruthy();
    expect(screen.getAllByText('Disk full on node').length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText(/Saving is temporarily unavailable/)).toBeNull();
  });

  it('shows the same pop-up when a validation cannot be saved', async () => {
    serve(withSolution);
    renderPage();
    const box = await screen.findByPlaceholderText('Optional comment…');
    await userEvent.type(box, 'Looks good{enter}');

    expect(await screen.findByText(/Saving is temporarily unavailable/)).toBeTruthy();
    expect(screen.getAllByText('Disk full on node').length).toBeGreaterThan(0);
  });
});
