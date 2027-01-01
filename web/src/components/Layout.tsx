import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { isSignedOut, meQuery, useMe } from '../api';
import { issuesPath, myIssuesPath } from '../me';
import { focusIssueSearch } from '../pages/IssueListPage';
import { setTheme } from '../theme';
import { CommandMenu } from './CommandMenu';
import { Icon, type IconName } from './Icon';
import { MessageProvider, MessageRegion } from './Message';
import { LoadStatus } from './page';
import { emptyDraft, QuickAdd } from './QuickAdd';
import { type Command, ShortcutsDialog, useShortcuts } from './Shortcuts';
import { UserMenu } from './UserMenu';

export interface LayoutContext {
  clearDraft: () => void;
}

/** The header and the current page, for people who are signed in. Others are sent to sign in. */
export function Layout() {
  const { data: me, error } = useQuery(meQuery);
  const { pathname, search, hash } = useLocation();
  // Once loaded, me stays when the session ends. Leaving the page then would lose what someone is typing.
  // The key starts over if someone else has signed in from another tab.
  if (me) return <App key={me.username} signedOut={isSignedOut(error)} />;
  if (isSignedOut(error)) {
    const page = pathname + search + hash;
    return <Navigate to={page === '/' ? '/login' : `/login?${new URLSearchParams({ next: page })}`} replace />;
  }
  return <div className="min-h-screen bg-page text-ink px-4 py-10"><LoadStatus error={error} /></div>;
}

function App({ signedOut }: { signedOut: boolean }) {
  const me = useMe();
  const { pathname, search } = useLocation();
  // The account's theme replaces this browser's copy when it loads or changes.
  useEffect(() => setTheme(me.theme), [me.theme]);
  const [draft, setDraft] = useState(emptyDraft);
  const newIssue = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<'commands' | 'shortcuts'>();
  useEffect(() => setDialog(undefined), [pathname]);

  const navigate = useNavigate();
  /** Opens a page. Like a link, it adds no history entry when the page is already open. */
  const visit = (path: string) => navigate(path, { replace: path === pathname + search });
  const commands: Command[] = [
    { name: 'New issue', key: 'c', run: () => newIssue.current!.click() },
    { name: 'New event', run: () => navigate('/events/new') },
    {
      name: 'Search issues',
      key: '/',
      run: () => {
        if (!focusIssueSearch()) navigate(issuesPath(me), { state: { search: true } });
      },
    },
    { name: 'Today', key: 't', run: () => visit('/today') },
    { name: 'Calendar', key: 'l', run: () => visit('/calendar') },
    { name: 'Issues', key: 'i', run: () => visit(issuesPath(me)) },
    { name: 'My issues', run: () => navigate(myIssuesPath(me)) },
    { name: 'Profile and preferences', run: () => navigate('/profile') },
    { name: 'Keyboard shortcuts', key: '?', run: () => setDialog('shortcuts') },
    { name: 'Sign out', run: () => navigate('/sign-out') },
  ];
  useShortcuts(commands, () => setDialog('commands'));

  return (
    <MessageProvider>
      <header className="sticky top-0 z-50 border-b border-line bg-page/90 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-10 flex items-center justify-end gap-2 border-b border-line">
          <UserMenu onCommandMenu={() => setDialog('commands')} onShortcuts={() => setDialog('shortcuts')} />
        </div>
        <nav>
          <div className="max-w-3xl mx-auto px-4 md:px-6 flex items-center gap-0.5 sm:gap-1 h-12">
            <NavTab to="/today" icon="clock" label="Today" active={pathname === '/today'} />
            <NavTab to="/calendar" icon="calendar" label="Calendar" active={pathname === '/calendar' || pathname.startsWith('/events')} />
            <NavTab to={issuesPath(me)} icon="alert" label="Issues" active={pathname.startsWith('/issues')} />
            <QuickAdd draft={draft} onChange={setDraft} buttonRef={newIssue} />
          </div>
        </nav>
        {signedOut && (
          <p role="alert" className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-ink">
            You’ve been signed out.{' '}
            <a href="/login" target="_blank" className="font-semibold underline">Sign in again</a>{' '}
            in a new tab, then come back to this one.
          </p>
        )}
      </header>
      <MessageRegion className="fixed z-40 bottom-4 inset-x-4 max-w-lg mx-auto shadow-2xl" />
      <div className="min-h-screen bg-page text-ink">
        <div className="max-w-3xl mx-auto px-4 py-10 md:px-6">
          <Outlet context={{ clearDraft: () => setDraft(emptyDraft) } satisfies LayoutContext} />
        </div>
      </div>
      <ScrollRestoration />
      {dialog === 'commands' && (
        <CommandMenu
          commands={commands}
          showKeys={me.singleKeyShortcuts}
          onRun={command => {
            flushSync(() => setDialog(undefined)); // Returns focus to the page before the command moves it.
            command.run();
          }}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === 'shortcuts' && <ShortcutsDialog commands={commands} onClose={() => setDialog(undefined)} />}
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
