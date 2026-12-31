import { useState } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { Icon, type IconName } from './Icon';
import { MessageProvider, MessageRegion } from './Message';
import { MyNameButton } from './MyName';
import { emptyDraft, QuickAdd } from './QuickAdd';
import { UserMenu } from './UserMenu';

export interface LayoutContext {
  clearDraft: () => void;
}

export function Layout() {
  const { pathname } = useLocation();
  const [draft, setDraft] = useState(emptyDraft);
  return (
    <MessageProvider>
      <header className="sticky top-0 z-50 border-b border-line bg-page/90 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-10 flex items-center justify-end gap-2 border-b border-line">
          <MyNameButton />
          <UserMenu />
        </div>
        <nav>
          <div className="max-w-3xl mx-auto px-4 md:px-6 flex items-center gap-0.5 sm:gap-1 h-12">
            <NavTab to="/" icon="clock" label="Today" active={pathname === '/'} />
            <NavTab to="/calendar" icon="calendar" label="Calendar" active={pathname === '/calendar' || pathname.startsWith('/events')} />
            <NavTab to="/issues" icon="alert" label="Issues" active={pathname.startsWith('/issues')} />
            <QuickAdd draft={draft} onChange={setDraft} />
          </div>
        </nav>
      </header>
      <MessageRegion className="fixed z-40 bottom-4 inset-x-4 max-w-lg mx-auto shadow-2xl" />
      <div className="min-h-screen bg-page text-ink">
        <div className="max-w-3xl mx-auto px-4 py-10 md:px-6">
          <Outlet context={{ clearDraft: () => setDraft(emptyDraft) } satisfies LayoutContext} />
        </div>
      </div>
      <ScrollRestoration />
    </MessageProvider>
  );
}

function NavTab({ to, icon, label, active }: { to: string; icon: IconName; label: string; active: boolean }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${active ? 'bg-raised text-ink-strong' : 'text-ink-muted hover:text-ink-strong hover:bg-raised/60'}`}
    >
      {/* Phones have no room for the icons. */}
      <span className="hidden sm:inline"><Icon name={icon} /></span>
      {label}
    </Link>
  );
}
