'use client';

/** Sign-in lives on the central accounts page; /login forwards there. */
import { Suspense } from 'react';
import { CentralRedirect } from '@/components/auth/CentralRedirect';

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl px-4 py-16 text-center"><p className="font-bold text-muted">…</p></main>}>
      <CentralRedirect />
    </Suspense>
  );
}
