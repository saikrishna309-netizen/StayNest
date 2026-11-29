import type { Metadata } from 'next';
import { Suspense } from 'react';
import './globals.css';
import { AdminAuthProvider } from '@/context/AdminAuthContext';
import { AdminShell } from '@/components/AdminShell';

export const metadata: Metadata = {
  title: 'StayNest Super Admin Portal',
  description: 'Enterprise platform control center for StayNest PG, Hostel & Rental PMS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-50 text-slate-900">
        <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
          <AdminAuthProvider>
            <AdminShell>{children}</AdminShell>
          </AdminAuthProvider>
        </Suspense>
      </body>
    </html>
  );
}
