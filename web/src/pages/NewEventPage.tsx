import { useNavigate } from 'react-router';
import { EventForm } from '../components/EventForm';
import { Icon } from '../components/Icon';
import { BackLink } from '../components/page';

export function NewEventPage() {
  const navigate = useNavigate();
  return (
    <>
      <div className="flex mb-8"><BackLink to="/">Back to calendar</BackLink></div>
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-indigo-400">
            <Icon name="plus" className="w-3.5 h-3.5" />
            New Event
          </span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-white">Create an Event</h1>
        <p className="mt-2 text-sm text-gray-500">Fill in the event details and optional markdown content below.</p>
      </div>
      <EventForm onSaved={event => navigate(`/?date=${event.date}`)} onCancel={() => navigate('/')} />
    </>
  );
}
