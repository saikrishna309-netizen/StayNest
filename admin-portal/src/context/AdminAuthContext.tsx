'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { adminApi, getAdminToken, setAdminToken } from '@/lib/api';

export interface AdminUserDto {
  id: string;
  email: string;
  fullName: string;
  role: string;
  permissionsJson: string;
  active: boolean;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

interface AdminAuthContextType {
  admin: AdminUserDto | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ requiresTwoFactor?: boolean; email?: string }>;
  verify2fa: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUserDto | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = async () => {
    const token = getAdminToken();
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const me = await adminApi<AdminUserDto>('/auth/me');
      setAdmin(me);
    } catch {
      setAdminToken(null);
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await adminApi<{
      accessToken?: string;
      admin?: AdminUserDto;
      requiresTwoFactor?: boolean;
      email?: string;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.requiresTwoFactor) {
      return { requiresTwoFactor: true, email: res.email };
    }
    if (res.accessToken && res.admin) {
      setAdminToken(res.accessToken);
      setAdmin(res.admin);
    }
    return {};
  };

  const verify2fa = async (email: string, code: string) => {
    const res = await adminApi<{ accessToken: string; admin: AdminUserDto }>('/auth/verify-2fa', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    setAdminToken(res.accessToken);
    setAdmin(res.admin);
  };

  const logout = async () => {
    try {
      await adminApi('/auth/logout', { method: 'POST' });
    } catch {}
    setAdminToken(null);
    setAdmin(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  };

  return (
    <AdminAuthContext.Provider value={{ admin, loading, login, verify2fa, logout, refreshMe }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
