import { useState } from 'react';
import { type Event, type EventInput, isConflict, useSaveEvent } from '../api';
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
  const save = useSaveEvent(event?.id);
  const errors = fieldErrors(save.error);
  const accent = event ? 'amber' : 'indigo';
  const { ring } = accents[accent];

  const onSubmit = (data: FormData, allowLeaving: () => void) => {
    const input: EventInput = {
      title: optional(data, 'title') ?? '',
      date: optional(data, 'date') ?? '',
      startTime: optional(data, 'startTime') ?? '',
      endTime: optional(data, 'endTime') ?? '',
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <InputField name="date" label="Date" type="date" required ring={ring} error={errors.date} defaultValue={event?.date ?? today()} />
        <InputField name="startTime" label="Start time" type="time" required ring={ring} error={errors.startTime} defaultValue={event?.startTime} />
        <InputField name="endTime" label="End time" type="time" required ring={ring} error={errors.endTime} defaultValue={event?.endTime} />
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
