package api

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"github.com/jschlachter/terminus/internal/db"
)

// EventInput is the editable part of an event.
type EventInput struct {
	Title       string `json:"title" yaml:"title" pattern:"\\S" patternDescription:"non-blank" doc:"Event title." example:"Sprint Planning"`
	Date        string `json:"date" yaml:"date" format:"date" doc:"Day of the event in US Central (America/Chicago), as YYYY-MM-DD." example:"2026-07-16"`
	StartTime   string `json:"startTime" yaml:"startTime" pattern:"^([01][0-9]|2[0-3]):[0-5][0-9]$" patternDescription:"24-hour HH:MM" doc:"Start time in US Central (America/Chicago), as 24-hour HH:MM." example:"10:00"`
	EndTime     string `json:"endTime" yaml:"endTime" pattern:"^([01][0-9]|2[0-3]):[0-5][0-9]$" patternDescription:"24-hour HH:MM" doc:"End time in US Central (America/Chicago), as 24-hour HH:MM. Must be after the start time." example:"11:00"`
	Location    string `json:"location,omitempty" yaml:"location" doc:"Where the event takes place." example:"Conference Room A"`
	Category    string `json:"category,omitempty" yaml:"category" enum:"meeting,workshop,social,deadline" doc:"Kind of event." example:"meeting"`
	Description string `json:"description,omitempty" yaml:"description" doc:"Short summary shown on calendar cards." example:"Kick off the next two-week sprint."`
	Body        string `json:"body,omitempty" yaml:"-" doc:"Event details in Markdown." example:"## Agenda\n\n- Review the backlog"`
}

// EventUpdate replaces an event, unless it has changed since UpdatedAt.
type EventUpdate struct {
	EventInput
	UpdatedAt time.Time `json:"updatedAt" doc:"The updatedAt value of the version being edited. The update is refused if the event has changed since." example:"2026-07-01T14:30:00Z"`
}

// Event is a stored event.
type Event struct {
	ID int64 `json:"id" doc:"Event ID." example:"1"`
	EventInput
	CreatedAt time.Time `json:"createdAt" doc:"When the event was created." example:"2026-07-01T14:30:00Z"`
	UpdatedAt time.Time `json:"updatedAt" doc:"When the event was last changed." example:"2026-07-01T14:30:00Z"`
}

// Params trims the input and converts it to its stored form.
func (in EventInput) Params() (db.CreateEventParams, error) {
	startsAt, err := parseCentral(in.Date, in.StartTime)
	if err != nil {
		return db.CreateEventParams{}, &huma.ErrorDetail{Message: "invalid date or start time", Location: "body.startTime", Value: in.StartTime}
	}
	endsAt, err := parseCentral(in.Date, in.EndTime)
	if err != nil {
		return db.CreateEventParams{}, &huma.ErrorDetail{Message: "invalid date or end time", Location: "body.endTime", Value: in.EndTime}
	}
	if !endsAt.After(startsAt) {
		return db.CreateEventParams{}, &huma.ErrorDetail{Message: "end time must be after the start time", Location: "body.endTime", Value: in.EndTime}
	}
	return db.CreateEventParams{
		Title:       strings.TrimSpace(in.Title),
		StartsAt:    startsAt,
		EndsAt:      endsAt,
		Location:    strings.TrimSpace(in.Location),
		Category:    in.Category,
		Description: strings.TrimSpace(in.Description),
		Body:        strings.TrimSpace(in.Body),
	}, nil
}

func eventFromRow(row db.Event) Event {
	start, end := row.StartsAt.In(central), row.EndsAt.In(central)
	return Event{
		ID: row.ID,
		EventInput: EventInput{
			Title:       row.Title,
			Date:        start.Format(time.DateOnly),
			StartTime:   start.Format(clockLayout),
			EndTime:     end.Format(clockLayout),
			Location:    row.Location,
			Category:    row.Category,
			Description: row.Description,
			Body:        row.Body,
		},
		CreatedAt: row.CreatedAt,
		UpdatedAt: row.UpdatedAt,
	}
}

// EventID is exported because Huma ignores unexported embedded structs.
type EventID struct {
	ID int64 `path:"id" doc:"Event ID." example:"1"`
}

type eventOutput struct {
	Body Event
}

func registerEvents(api huma.API, q *db.Queries) {
	tags := []string{"Events"}

	huma.Register(api, huma.Operation{
		OperationID: "list-events",
		Method:      http.MethodGet,
		Path:        "/api/events",
		Summary:     "List events",
		Description: "Returns events ordered by start time. Use `from` and `to` to limit the result to a range of days in US Central.",
		Tags:        tags,
	}, func(ctx context.Context, in *struct {
		From string `query:"from" format:"date" doc:"First day to include, in US Central, as YYYY-MM-DD." example:"2026-07-13"`
		To   string `query:"to" format:"date" doc:"Last day to include, in US Central, as YYYY-MM-DD." example:"2026-07-17"`
	}) (*struct{ Body []Event }, error) {
		// Huma has already checked the format, so only "" fails to parse here.
		var params db.ListEventsParams
		if from, err := time.ParseInLocation(time.DateOnly, in.From, central); err == nil {
			params.From = &from
		}
		if to, err := time.ParseInLocation(time.DateOnly, in.To, central); err == nil {
			params.Before = new(to.AddDate(0, 0, 1))
		}
		rows, err := q.ListEvents(ctx, params)
		if err != nil {
			return nil, queryError(err, "event")
		}
		events := make([]Event, len(rows))
		for i, row := range rows {
			events[i] = eventFromRow(row)
		}
		return &struct{ Body []Event }{events}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID:   "create-event",
		Method:        http.MethodPost,
		Path:          "/api/events",
		Summary:       "Create an event",
		Description:   "Creates an event. The date and times are in US Central, and the event must end after it starts on the same day.",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, func(ctx context.Context, in *struct{ Body EventInput }) (*eventOutput, error) {
		params, err := in.Body.Params()
		if err != nil {
			return nil, invalid(err)
		}
		row, err := q.CreateEvent(ctx, params)
		if err != nil {
			return nil, queryError(err, "event")
		}
		return &eventOutput{eventFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "get-event",
		Method:      http.MethodGet,
		Path:        "/api/events/{id}",
		Summary:     "Get an event",
		Description: "Returns one event, including its Markdown body.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound},
	}, func(ctx context.Context, in *EventID) (*eventOutput, error) {
		row, err := q.GetEvent(ctx, in.ID)
		if err != nil {
			return nil, queryError(err, "event")
		}
		return &eventOutput{eventFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "update-event",
		Method:      http.MethodPut,
		Path:        "/api/events/{id}",
		Summary:     "Update an event",
		Description: "Replaces every editable field of an event. Optional fields that are left out are cleared. If the event has changed since the given updatedAt, the request is refused with 409 and nothing is saved.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound, http.StatusConflict},
	}, func(ctx context.Context, in *struct {
		EventID
		Body EventUpdate
	}) (*eventOutput, error) {
		p, err := in.Body.Params()
		if err != nil {
			return nil, invalid(err)
		}
		row, err := q.UpdateEvent(ctx, db.UpdateEventParams{
			ID:          in.ID,
			Title:       p.Title,
			StartsAt:    p.StartsAt,
			EndsAt:      p.EndsAt,
			Location:    p.Location,
			Category:    p.Category,
			Description: p.Description,
			Body:        p.Body,
			UpdatedAt:   in.Body.UpdatedAt,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			// Either the event has changed or it doesn't exist.
			if _, err = q.GetEvent(ctx, in.ID); err == nil {
				return nil, huma.Error409Conflict("the event has changed since it was loaded")
			}
		}
		if err != nil {
			return nil, queryError(err, "event")
		}
		return &eventOutput{eventFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "delete-event",
		Method:      http.MethodDelete,
		Path:        "/api/events/{id}",
		Summary:     "Delete an event",
		Description: "Permanently deletes an event.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound},
	}, func(ctx context.Context, in *EventID) (*struct{}, error) {
		n, err := q.DeleteEvent(ctx, in.ID)
		return nil, deleteError(n, err, "event")
	})
}
