'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, KeyRound, ArrowRight, ShieldCheck, Building2, Activity } from 'lucide-react';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { adminApi } from '@/lib/api';
import { AlertBanner } from '@/components/ui/Primitives';

export default function AdminLoginPage() {
  const { login, verify2fa } = useAdminAuth();
  const router = useRouter();
  const [mode, setMode] = useState<'login' | '2fa' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.requiresTwoFactor) {
        setMode('2fa');
        setInfo('Enter the 6-digit 2FA verification code.');
      } else {
        router.replace('/');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handle2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verify2fa(email, code);
      router.replace('/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '2FA verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await adminApi<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfo(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-gradient-to-br from-orange-50 via-amber-50 to-orange-100 relative overflow-hidden">
      {/* Ambient Light-Orange Glow Orbs */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-orange-300/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-[28rem] h-[28rem] rounded-full bg-amber-300/30 blur-3xl" />

      {/* LEFT HALF: Centered Big StayNest Logo & Title Only */}
      <div className="relative flex flex-col items-center justify-center p-8 lg:p-14 bg-gradient-to-br from-orange-500/15 via-amber-400/10 to-white/40 border-b lg:border-b-0 lg:border-r border-orange-200/70 backdrop-blur-md">
        <div className="flex flex-col items-center justify-center text-center max-w-md w-full">
          <div className="inline-flex items-center justify-center p-6 rounded-3xl bg-white/90 backdrop-blur-xl border border-orange-200/80 shadow-2xl mb-8">
            <img
              src="/logo.png"
              alt="StayNest Logo"
              className="w-52 h-52 sm:w-60 sm:h-60 object-contain rounded-2xl"
            />
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
            Owner Property Management Admin Portal
          </h1>
        </div>
      </div>

      {/* RIGHT HALF: Glassmorphism Login Card */}
      <div className="relative flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md rounded-3xl bg-white/75 backdrop-blur-2xl border border-white/90 shadow-2xl shadow-orange-900/10 p-8 sm:p-9">
          <div className="flex items-center gap-3 mb-6">
            <img
              src="/logo.png"
              alt="StayNest"
              className="w-11 h-11 rounded-xl object-contain bg-orange-50 p-1 border border-orange-200"
            />
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Admin Sign In</h2>
              <p className="text-xs text-slate-500">Authorized Platform Administrators Only</p>
            </div>
          </div>

          {error && <AlertBanner type="error" message={error} />}
          {info && <AlertBanner type="info" message={info} />}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-orange-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="superadmin@staynest.in"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-orange-200/80 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-orange-500 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-orange-200/80 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">Locks after 5 failed attempts</span>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                  className="font-semibold text-orange-700 hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-600/25 transition-all disabled:opacity-50"
              >
                <span>{loading ? 'Signing in...' : 'Sign In to Control Center'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === '2fa' && (
            <form onSubmit={handle2fa} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  6-Digit 2FA Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-orange-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-orange-200 text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 to-amber-600 text-white font-bold rounded-xl text-sm"
              >
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>
              <button type="button" onClick={() => setMode('login')} className="w-full text-xs text-slate-500 hover:text-slate-700">
                ← Back to Login
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Registered Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="superadmin@staynest.in"
                  className="w-full px-4 py-2.5 rounded-xl bg-white/80 border border-orange-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 bg-gradient-to-r from-orange-600 to-amber-600 text-white font-bold rounded-xl text-sm"
              >
                {loading ? 'Sending...' : 'Request Password Reset'}
              </button>
              <button type="button" onClick={() => setMode('login')} className="w-full text-xs text-slate-500 hover:text-slate-700">
                ← Back to Login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
