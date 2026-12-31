import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ApiError } from './api';
import { Layout } from './components/Layout';
import { Nothing, PageTitle } from './components/page';
import './index.css';
import { CalendarPage } from './pages/CalendarPage';
import { EventPage } from './pages/EventPage';
import { IssueListPage } from './pages/IssueListPage';
import { IssuePage } from './pages/IssuePage';
import { NewEventPage } from './pages/NewEventPage';
import { NewIssuePage } from './pages/NewIssuePage';
import { TodayPage } from './pages/TodayPage';

const queryClient = new QueryClient({
  defaultOptions: {
    // An error response from the API won't change on a retry; a network error might.
    queries: { retry: (failures, error) => !(error instanceof ApiError) && failures < 3 },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <TodayPage /> },
      { path: '/calendar', element: <CalendarPage /> },
      { path: '/events/new', element: <NewEventPage /> },
      { path: '/events/:id', element: <EventPage /> },
      { path: '/issues', element: <IssueListPage /> },
      { path: '/issues/new', element: <NewIssuePage /> },
      { path: '/issues/:id', element: <IssuePage /> },
      { path: '*', element: <><PageTitle>Page not found</PageTitle><Nothing>Page not found.</Nothing></> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
