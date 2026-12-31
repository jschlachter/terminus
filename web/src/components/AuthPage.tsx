import type { ReactNode } from 'react';
import { PageTitle } from './page';

/** The frame of the pages for people who aren't signed in, which have no header. */
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-page text-ink">
      <PageTitle>{title}</PageTitle>
      <div className="max-w-lg mx-auto px-4 py-10 md:py-16">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-ink">Terminus</p>
        <h1 className="mb-8 text-4xl font-bold tracking-tight text-ink-strong">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export const authLinkClass = 'text-indigo-ink font-medium hover:underline';
