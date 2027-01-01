import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useNavigate, useParams } from 'react-router';
import { type Event, eventQuery, isMissing, useDelete, useMarkSeen } from '../api';
import { DeleteDialog } from '../components/DeleteDialog';
import { EventForm } from '../components/EventForm';
import { Markdown } from '../components/Markdown';
import { ActionButton, BackLink, LoadStatus, MetaItem, PageTitle, useBack } from '../components/page';
import { formatLongDate } from '../dates';
import { eventCategories, noEventCategory } from '../styles';

export function EventPage() {
  const { id = '' } = useParams();
  const back = useBack('/calendar', 'Back to calendar');
  const { data: event, error } = useQuery(eventQuery(id));
  if (isMissing(error)) return <Navigate to={back.to} replace />;
  if (!event) return <LoadStatus error={error} />;
  return <EventDetail key={event.id} event={event} />;
}

function EventDetail({ event }: { event: Event }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletion = useDelete('events', event.id);
  const back = useBack(`/calendar?date=${event.date}`, 'Back to calendar');

  const edit = (on: boolean) => {
    setEditing(on);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <PageTitle>{event.title}</PageTitle>
      <div className="flex items-center justify-between mb-8">
        <BackLink {...back} />
        <div className="flex items-center gap-2">
          {!editing && <ActionButton icon="edit" color="amber" onClick={() => edit(true)}>Edit</ActionButton>}
          <ActionButton icon="trash" color="red" onClick={() => setDeleting(true)}>Delete</ActionButton>
        </div>
      </div>

      {deleting && (
        <DeleteDialog
          kind="event"
          title={event.title}
          pending={deletion.isPending}
          error={deletion.error}
          onConfirm={() => deletion.mutate(undefined, {
            onSuccess: () => {
              flushSync(() => setEditing(false)); // An open edit form would warn about unsaved changes.
              navigate(back.to);
            },
          })}
          onClose={() => {
            setDeleting(false);
            deletion.reset();
          }}
        />
      )}

      {editing ? (
        <EventForm event={event} onSaved={() => edit(false)} onCancel={() => edit(false)} />
      ) : (
        <EventView event={event} />
      )}
    </>
  );
}

function EventView({ event }: { event: Event }) {
  useMarkSeen('events', event); // Not in EventDetail, as an open edit form doesn't show later changes.
  const style = event.category ? eventCategories[event.category] : noEventCategory;
  return (
    <>
      <div className="rounded-2xl border border-line bg-surface/50 overflow-hidden mb-10 shadow-xl">
        <div className={`h-1 w-full ${style.dot}`} />
        <div className="p-6 md:p-8">
          {event.category && (
            <span className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-semibold capitalize mb-4 ${style.badge}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
              {event.category}
            </span>
          )}
          <h1 className="text-3xl md:text-4xl font-bold text-ink-strong tracking-tight leading-tight mb-6">{event.title}</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <MetaItem icon="calendar" label="Date" accent={style.accent}>
              <div className="text-sm text-ink">
                {formatLongDate(event.date)}
                {event.endDate !== event.date && ` – ${formatLongDate(event.endDate)}`}
              </div>
            </MetaItem>
            <MetaItem icon="clock" label="Time" accent={style.accent}>
              <div className="text-sm text-ink tabular-nums">{event.startTime} – {event.endTime}</div>
              <div className="text-xs text-ink-muted">{event.timeZone}</div>
            </MetaItem>
            {event.location && (
              <MetaItem icon="location" label="Location" accent={style.accent}>
                <div className="text-sm text-ink">{event.location}</div>
              </MetaItem>
            )}
          </div>
          {event.description && (
            <p className="mt-6 pt-6 border-t border-line text-ink-muted leading-relaxed">{event.description}</p>
          )}
        </div>
      </div>
      {event.body && <Markdown body={event.body} linkClass="prose-a:text-indigo-ink" />}
    </>
  );
}
