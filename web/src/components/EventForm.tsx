import { useState } from 'react';
import { type Event, type EventInput, isConflict, useMe, useSaveEvent } from '../api';
import { today } from '../dates';
import { accents, BodyField, Divider, fieldErrors, FormCard, InputField, optional, SelectField, TextAreaField } from './fields';
import { ConflictAlert } from './page';

const categories = { '': '— None —', meeting: 'Meeting', workshop: 'Workshop', social: 'Social', deadline: 'Deadline' };

/** Creates an event, or edits the one given. */
export function EventForm({ event: latest, onSaved, onCancel }: {
  event?: Event;
  onSaved: (event: Event) => void;
  onCancel: () => void;
}) {
  // The prop refreshes in the background. Keep the version that editing began
  // from, so that saving over someone else's change is refused.
  const [event] = useState(latest);
  // Kept too, so that changing the account's zone in another tab doesn't move the event.
  const me = useMe();
  const [timeZone] = useState(event?.timeZone ?? me.timeZone);
  const [date, setDate] = useState(event?.date ?? today(timeZone));
  /** Unset while the end date follows the date. */
  const [ownEndDate, setOwnEndDate] = useState(event?.endDate === event?.date ? undefined : event?.endDate);
  const endDate = ownEndDate ?? date;
  const save = useSaveEvent(event?.id);
  const errors = fieldErrors(save.error);
  const accent = event ? 'amber' : 'indigo';
  const { ring } = accents[accent];

  const onSubmit = (data: FormData, allowLeaving: () => void) => {
    const input: EventInput = {
      title: optional(data, 'title') ?? '',
      date,
      startTime: optional(data, 'startTime') ?? '',
      endDate,
      endTime: optional(data, 'endTime') ?? '',
      timeZone,
      location: optional(data, 'location'),
      category: optional(data, 'category'),
      description: optional(data, 'description'),
      body: optional(data, 'body'),
    };
    save.mutate(event ? { ...input, updatedAt: event.updatedAt } : input, {
      onSuccess: saved => {
        allowLeaving();
        onSaved(saved);
      },
    });
  };

  const conflict = isConflict(save.error);

  return (
    <FormCard
      accent={accent}
      editing={event && 'Editing Event'}
      submitLabel={event ? 'Save Changes' : save.isPending ? 'Creating…' : 'Create Event'}
      pending={save.isPending}
      error={conflict ? null : save.error}
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      {conflict && <ConflictAlert kind="event" href={`/events/${event?.id}`} />}
      <InputField name="title" label="Title" required ring={ring} error={errors.title} defaultValue={event?.title} placeholder="e.g. Sprint Planning — Sprint 43" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="date" label="Date" type="date" required ring={ring} error={errors.date} value={date} onChange={e => setDate(e.target.value)} />
        <InputField name="startTime" label="Start time" type="time" required ring={ring} error={errors.startTime} defaultValue={event?.startTime} />
        <InputField name="endDate" label="End date" type="date" required ring={ring} error={errors.endDate} value={endDate} onChange={e => setOwnEndDate(e.target.value === date ? undefined : e.target.value)} />
        <InputField name="endTime" label="End time" type="time" required ring={ring} error={errors.endTime} defaultValue={event?.endTime} />
        <p className="sm:col-span-2 text-sm text-ink-muted">Times are in the {timeZone} time zone.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InputField name="location" label="Location" ring={ring} error={errors.location} defaultValue={event?.location} placeholder="e.g. Conference Room A / Zoom" />
        <SelectField name="category" label="Category" ring={ring} error={errors.category} defaultValue={event?.category} options={categories} />
      </div>
      <TextAreaField name="description" label="Short description" hint="shown in calendar cards" ring={ring} error={errors.description} rows={3} defaultValue={event?.description} placeholder="Brief one-or-two sentence summary of the event…" />
      <Divider />
      <BodyField
        label="Event details"
        ring={ring}
        error={errors.body}
        defaultValue={event?.body}
        placeholder={'## Agenda\n\n- 09:00 — Welcome & intros\n- 09:15 — Topic one\n- 10:00 — Q&A\n\n## Notes\n\nAdd any pre-read links, context, or follow-up actions here.'}
      />
    </FormCard>
  );
}
