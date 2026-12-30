import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL ?? '';
const CHECK_EVERY_MS = 5000;
const CHECK_TIMEOUT_MS = 4000;

// Calm, permanent notice shown only while the database cannot accept writes.
export default function ServiceNotice() {
  const [degraded, setDegraded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      if (document.visibilityState === 'hidden') return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
      try {
        const res = await fetch(`${API_URL}/api/health/db`, { signal: controller.signal });
        if (!res.ok) {
          if (!cancelled) setDegraded(true);
          return;
        }
        const data = await res.json();
        if (!cancelled) setDegraded(data.writable === false);
      } catch {
        // Network hiccup on the user's side: keep the current state.
      } finally {
        clearTimeout(timer);
      }
    }

    check();
    const id = setInterval(check, CHECK_EVERY_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (!degraded) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-50 border-b border-stone-300 bg-stone-100 px-4 py-2 text-center text-sm text-stone-700"
    >
      Some features are temporarily unavailable. This is expected to be brief.
    </div>
  );
}
