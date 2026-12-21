import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('fixbook_token'));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    let timer;

    // Only a rejected token ends the session; outages keep it and retry.
    const attempt = (n) => {
      api
        .me(token)
        .then(({ user }) => {
          if (cancelled) return;
          setUser(user);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          if (err.status === 401 || err.status === 403) {
            setToken(null);
            localStorage.removeItem('fixbook_token');
            setLoading(false);
          } else if (n < 10) {
            timer = setTimeout(() => attempt(n + 1), 3000);
          } else {
            setLoading(false);
          }
        });
    };

    attempt(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [token]);

  function login(newToken, newUser) {
    localStorage.setItem('fixbook_token', newToken);
    setToken(newToken);
    if (newUser) setUser(newUser);
  }

  function logout() {
    localStorage.removeItem('fixbook_token');
    setToken(null);
    setUser(null);
  }

  function updateUser(updatedUser) {
    setUser(updatedUser);
  }

  return (
    <AuthContext.Provider value={{ token, user, loading, login, logout, updateUser }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
