'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from './api';
import type { UserPublic } from '@hookrelay/shared';

interface AuthContextType {
  user: UserPublic | null;
  accessToken: string | null;
  csrfToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const { user } = await authApi.me();
      setUser(user);
      setAccessToken(token);

      const { csrfToken: newCsrfToken } = await authApi.csrf();
      setCsrfToken(newCsrfToken);
    } catch {
      localStorage.removeItem('accessToken');
      setUser(null);
      setAccessToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (email: string, password: string) => {
    const { user, accessToken, csrfToken } = await authApi.login(email, password);
    localStorage.setItem('accessToken', accessToken);
    setUser(user);
    setAccessToken(accessToken);
    setCsrfToken(csrfToken);
  };

  const register = async (email: string, password: string) => {
    const { user, accessToken, csrfToken } = await authApi.register(email, password);
    localStorage.setItem('accessToken', accessToken);
    setUser(user);
    setAccessToken(accessToken);
    setCsrfToken(csrfToken);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } finally {
      localStorage.removeItem('accessToken');
      setUser(null);
      setAccessToken(null);
      setCsrfToken(null);
    }
  };

  const refreshToken = async () => {
    try {
      const { accessToken: newToken, csrfToken: newCsrfToken } = await authApi.refresh();
      localStorage.setItem('accessToken', newToken);
      setAccessToken(newToken);
      setCsrfToken(newCsrfToken);
    } catch {
      await logout();
      throw new Error('Session expired');
    }
  };

  return (
    <AuthContext.Provider value={{ user, accessToken, csrfToken, loading, login, register, logout, refreshToken }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}