package api

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"github.com/jschlachter/terminus/internal/db"
)

// Unseen lists what someone else added or changed since the account last saw it.
type Unseen struct {
	Events []int64   `json:"events" doc:"IDs of the unseen events." example:"[3,8]"`
	Issues []int64   `json:"issues" doc:"IDs of the unseen issues." example:"[12]"`
	AsOf   time.Time `json:"asOf" doc:"When this list was made. Send it back to mark everything as seen." example:"2026-07-18T14:30:00Z"`
}

// SeenVersion is the version of an item that was shown.
type SeenVersion struct {
	UpdatedAt time.Time `json:"updatedAt" doc:"The updatedAt value of the version that was shown." example:"2026-07-18T14:30:00.123456Z"`
}

// SeenAll is the time up to which everything was seen.
type SeenAll struct {
	AsOf time.Time `json:"asOf" doc:"The asOf value of the list of unseen items that was shown." example:"2026-07-18T14:30:00.123456Z"`
}

func registerSeen(api huma.API, q *db.Queries) {
	tags := []string{"Unseen changes"}

	huma.Register(api, huma.Operation{
		OperationID: "list-unseen",
		Method:      http.MethodGet,
		Path:        "/api/unseen",
		Summary:     "List unseen items",
		Description: "Returns the IDs of events and issues that someone else added or changed since you last saw them. Your own changes count as seen.",
		Tags:        tags,
	}, func(ctx context.Context, _ *struct{}) (*struct{ Body Unseen }, error) {
		row, err := q.GetUnseen(ctx, currentSession(ctx).user.ID)
		if err != nil {
			return nil, queryError(err, "user")
		}
		return &struct{ Body Unseen }{Unseen{Events: row.Events, Issues: row.Issues, AsOf: row.AsOf}}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID:   "mark-event-seen",
		Method:        http.MethodPut,
		Path:          "/api/events/{id}/seen",
		Summary:       "Mark an event as seen",
		Description:   "Records which version of the event you saw. If it has changed since, it stays unseen.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
		Errors:        []int{http.StatusNotFound},
	}, func(ctx context.Context, in *struct {
		EventID
		Body SeenVersion
	}) (*struct{}, error) {
		n, err := q.MarkEventSeen(ctx, db.MarkEventSeenParams{UserID: currentSession(ctx).user.ID, ID: in.ID, SeenAt: in.Body.UpdatedAt})
		return nil, missingError(n, err, "event")
	})

	huma.Register(api, huma.Operation{
		OperationID:   "mark-issue-seen",
		Method:        http.MethodPut,
		Path:          "/api/issues/{id}/seen",
		Summary:       "Mark an issue as seen",
		Description:   "Records which version of the issue you saw. If it has changed since, it stays unseen.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
		Errors:        []int{http.StatusNotFound},
	}, func(ctx context.Context, in *struct {
		IssueID
		Body SeenVersion
	}) (*struct{}, error) {
		n, err := q.MarkIssueSeen(ctx, db.MarkIssueSeenParams{UserID: currentSession(ctx).user.ID, ID: in.ID, SeenAt: in.Body.UpdatedAt})
		return nil, missingError(n, err, "issue")
	})

	huma.Register(api, huma.Operation{
		OperationID:   "mark-all-seen",
		Method:        http.MethodPost,
		Path:          "/api/seen",
		Summary:       "Mark everything as seen",
		Description:   "Marks every event and issue as seen, except those that changed after the given asOf.",
		Tags:          tags,
		DefaultStatus: http.StatusNoContent,
	}, func(ctx context.Context, in *struct{ Body SeenAll }) (*struct{}, error) {
		err := q.MarkAllSeen(ctx, db.MarkAllSeenParams{UserID: currentSession(ctx).user.ID, AsOf: in.Body.AsOf})
		if err != nil {
			return nil, queryError(err, "user")
		}
		return nil, nil
	})
}

// markEventSaved marks a version as seen by whoever saved it. The event is
// already stored, so a failure is only logged.
func markEventSaved(ctx context.Context, q *db.Queries, row db.Event) {
	if _, err := q.MarkEventSeen(ctx, db.MarkEventSeenParams{UserID: currentSession(ctx).user.ID, ID: row.ID, SeenAt: row.UpdatedAt}); err != nil {
		slog.Error("could not mark a saved event as seen", "error", err)
	}
}

// markIssueSaved is markEventSaved for issues.
func markIssueSaved(ctx context.Context, q *db.Queries, row db.Issue) {
	if _, err := q.MarkIssueSeen(ctx, db.MarkIssueSeenParams{UserID: currentSession(ctx).user.ID, ID: row.ID, SeenAt: row.UpdatedAt}); err != nil {
		slog.Error("could not mark a saved issue as seen", "error", err)
	}
}
