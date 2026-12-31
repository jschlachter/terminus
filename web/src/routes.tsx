import type { RouteObject } from 'react-router';
import { Layout } from './components/Layout';
import { Nothing, PageTitle } from './components/page';
import { CalendarPage } from './pages/CalendarPage';
import { EventPage } from './pages/EventPage';
import { IssueListPage } from './pages/IssueListPage';
import { IssuePage } from './pages/IssuePage';
import { LoginPage } from './pages/LoginPage';
import { NewEventPage } from './pages/NewEventPage';
import { NewIssuePage } from './pages/NewIssuePage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { SignOutPage } from './pages/SignOutPage';
import { StartPage } from './pages/StartPage';
import { TodayPage } from './pages/TodayPage';

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/sign-out', element: <SignOutPage /> },
  {
    element: <Layout />,
    children: [
      { path: '/', element: <StartPage /> },
      { path: '/today', element: <TodayPage /> },
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/events/new', element: <NewEventPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/issues', element: <IssueListPage /> },
      { path: '/issues/new', element: <NewIssuePage /> },
      { path: '/issues/:id', element: <IssuePage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '*', element: <><PageTitle>Page not found</PageTitle><Nothing>Page not found.</Nothing></> },
    ],
  },
];
