import { useNavigate, useSearchParams } from 'react-router';
import { EventForm } from '../components/EventForm';
import { Icon } from '../components/Icon';
import { BackLink, PageTitle } from '../components/page';
import { isDate } from '../dates';

export function NewEventPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // The week the calendar was showing, to go back to.
  const week = params.get('week') ?? '';
  const calendar = isDate(week) ? `/calendar?date=${week}` : '/calendar';
  return (
    <>
      <PageTitle>New event</PageTitle>
      <div className="flex mb-8"><BackLink to={calendar}>Back to calendar</BackLink></div>
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-indigo-ink">
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Event
          </span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-ink-strong">Create an Event</h1>
        <p className="mt-2 text-sm text-ink-muted">Fill in the event details and optional markdown content below.</p>
      </div>
      <EventForm onSaved={event => navigate(`/calendar?date=${event.date}`)} onCancel={() => navigate(calendar)} />
    </>
  );
}
