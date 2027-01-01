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

// IssueInput is the editable part of an issue.
type IssueInput struct {
	Title          string   `json:"title" yaml:"title" pattern:"\\S" patternDescription:"non-blank" doc:"Issue title." example:"Login page throws 500 on invalid credentials"`
	Date           string   `json:"date" yaml:"date" format:"date" doc:"Day the issue was submitted, as YYYY-MM-DD." example:"2026-07-18"`
	Status         string   `json:"status" yaml:"status" enum:"open,in-progress,resolved,closed" doc:"Where the issue is in its lifecycle." example:"open"`
	Priority       string   `json:"priority,omitempty" yaml:"priority" enum:"low,medium,high,critical" doc:"How urgent the issue is." example:"high"`
	Category       string   `json:"category,omitempty" yaml:"category" enum:"it-problem,app-problem,feature-request,doc-request,other" doc:"Kind of issue." example:"app-problem"`
	Reporter       string   `json:"reporter,omitempty" yaml:"reporter" doc:"Who reported the issue." example:"Sarah Chen"`
	Assignee       string   `json:"assignee,omitempty" yaml:"assignee" doc:"Person or team working on the issue." example:"Dev Team"`
	DueDate        string   `json:"dueDate,omitempty" yaml:"dueDate" format:"date" doc:"Day the issue is due, as YYYY-MM-DD." example:"2026-07-22"`
	Tags           []string `json:"tags,omitempty" yaml:"tags" doc:"Free-form labels." example:"[\"auth\",\"backend\"]"`
	Description    string   `json:"description,omitempty" yaml:"description" doc:"Short summary shown at the top of the issue." example:"Wrong credentials cause a server error instead of a message."`
	Body           string   `json:"body,omitempty" yaml:"-" doc:"Issue details in Markdown." example:"## Steps to Reproduce\n\n1. Open the login page"`
	ResolvedDate   string   `json:"resolvedDate,omitempty" yaml:"resolvedDate" format:"date" doc:"Day the issue was resolved, as YYYY-MM-DD." example:"2026-07-20"`
	ResolvedBy     string   `json:"resolvedBy,omitempty" yaml:"resolvedBy" doc:"Who resolved the issue." example:"Jordan Ellis"`
	ResolutionType string   `json:"resolutionType,omitempty" yaml:"resolutionType" enum:"fixed,wont-fix,duplicate,workaround,by-design" doc:"How the issue was resolved." example:"fixed"`
}

// IssueUpdate replaces an issue, unless it has changed since UpdatedAt.
type IssueUpdate struct {
	IssueInput
	UpdatedAt time.Time `json:"updatedAt" doc:"The updatedAt value of the version being edited. The update is refused if the issue has changed since." example:"2026-07-18T14:30:00Z"`
}

// IssuePatch is a quick edit. Nil fields stay as they are.
type IssuePatch struct {
	Status   *string `json:"status,omitempty" enum:"open,in-progress,resolved,closed" doc:"Where the issue is in its lifecycle." example:"in-progress"`
	Priority *string `json:"priority,omitempty" enum:",low,medium,high,critical" doc:"How urgent the issue is. An empty string clears it." example:"high"`
	Assignee *string `json:"assignee,omitempty" doc:"Person or team working on the issue. An empty string clears it." example:"Dev Team"`
}

// Issue is a stored issue.
type Issue struct {
	ID int64 `json:"id" doc:"Issue ID." example:"1"`
	IssueInput
	CreatedAt time.Time `json:"createdAt" doc:"When the issue was created." example:"2026-07-18T14:30:00Z"`
	UpdatedAt time.Time `json:"updatedAt" doc:"When the issue was last changed." example:"2026-07-18T14:30:00Z"`
}

// Params trims the input and converts it to its stored form.
func (in IssueInput) Params() (db.CreateIssueParams, error) {
	date, err := parseDate(in.Date)
	if err != nil {
		return db.CreateIssueParams{}, &huma.ErrorDetail{Message: err.Error(), Location: "body.date", Value: in.Date}
	}
	dueDate, err := parseDate(in.DueDate)
	if err != nil {
		return db.CreateIssueParams{}, &huma.ErrorDetail{Message: err.Error(), Location: "body.dueDate", Value: in.DueDate}
	}
	resolvedDate, err := parseDate(in.ResolvedDate)
	if err != nil {
		return db.CreateIssueParams{}, &huma.ErrorDetail{Message: err.Error(), Location: "body.resolvedDate", Value: in.ResolvedDate}
	}
	tags := make([]string, 0, len(in.Tags))
	for _, tag := range in.Tags {
		if tag = strings.TrimSpace(tag); tag != "" {
			tags = append(tags, tag)
		}
	}
	return db.CreateIssueParams{
		Title:          strings.TrimSpace(in.Title),
		Date:           date,
		Status:         in.Status,
		Priority:       in.Priority,
		Category:       in.Category,
		Reporter:       strings.TrimSpace(in.Reporter),
		Assignee:       strings.TrimSpace(in.Assignee),
		DueDate:        dueDate,
		Tags:           tags,
		Description:    strings.TrimSpace(in.Description),
		Body:           strings.TrimSpace(in.Body),
		ResolvedDate:   resolvedDate,
		ResolvedBy:     strings.TrimSpace(in.ResolvedBy),
		ResolutionType: in.ResolutionType,
	}, nil
}

func issueFromRow(row db.Issue) Issue {
	return Issue{
		ID: row.ID,
		IssueInput: IssueInput{
			Title:          row.Title,
			Date:           formatDate(row.Date),
			Status:         row.Status,
			Priority:       row.Priority,
			Category:       row.Category,
			Reporter:       row.Reporter,
			Assignee:       row.Assignee,
			DueDate:        formatDate(row.DueDate),
			Tags:           row.Tags,
			Description:    row.Description,
			Body:           row.Body,
			ResolvedDate:   formatDate(row.ResolvedDate),
			ResolvedBy:     row.ResolvedBy,
			ResolutionType: row.ResolutionType,
		},
		CreatedAt: row.CreatedAt,
		UpdatedAt: row.UpdatedAt,
	}
}

// IssueID is exported because Huma ignores unexported embedded structs.
type IssueID struct {
	ID int64 `path:"id" doc:"Issue ID." example:"1"`
}

type issueOutput struct {
	Body Issue
}

func registerIssues(api huma.API, q *db.Queries) {
	tags := []string{"Issues"}

	huma.Register(api, huma.Operation{
		OperationID: "list-issues",
		Method:      http.MethodGet,
		Path:        "/api/issues",
		Summary:     "List issues",
		Description: "Returns every issue, newest first by submitted date.",
		Tags:        tags,
	}, func(ctx context.Context, _ *struct{}) (*struct{ Body []Issue }, error) {
		rows, err := q.ListIssues(ctx)
		if err != nil {
			return nil, queryError(err, "issue")
		}
		issues := make([]Issue, len(rows))
		for i, row := range rows {
			issues[i] = issueFromRow(row)
		}
		return &struct{ Body []Issue }{issues}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID:   "create-issue",
		Method:        http.MethodPost,
		Path:          "/api/issues",
		Summary:       "Create an issue",
		Description:   "Creates an issue. Only the title, submitted date and status are required.",
		Tags:          tags,
		DefaultStatus: http.StatusCreated,
	}, func(ctx context.Context, in *struct{ Body IssueInput }) (*issueOutput, error) {
		params, err := in.Body.Params()
		if err != nil {
			return nil, invalid(err)
		}
		row, err := q.CreateIssue(ctx, params)
		if err != nil {
			return nil, queryError(err, "issue")
		}
		markIssueSaved(ctx, q, row)
		return &issueOutput{issueFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "get-issue",
		Method:      http.MethodGet,
		Path:        "/api/issues/{id}",
		Summary:     "Get an issue",
		Description: "Returns one issue, including its Markdown body.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound},
	}, func(ctx context.Context, in *IssueID) (*issueOutput, error) {
		row, err := q.GetIssue(ctx, in.ID)
		if err != nil {
			return nil, queryError(err, "issue")
		}
		return &issueOutput{issueFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "update-issue",
		Method:      http.MethodPut,
		Path:        "/api/issues/{id}",
		Summary:     "Update an issue",
		Description: "Replaces every editable field of an issue. Optional fields that are left out are cleared. If the issue has changed since the given updatedAt, the request is refused with 409 and nothing is saved.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound, http.StatusConflict},
	}, func(ctx context.Context, in *struct {
		IssueID
		Body IssueUpdate
	}) (*issueOutput, error) {
		p, err := in.Body.Params()
		if err != nil {
			return nil, invalid(err)
		}
		row, err := q.UpdateIssue(ctx, db.UpdateIssueParams{
			ID:             in.ID,
			Title:          p.Title,
			Date:           p.Date,
			Status:         p.Status,
			Priority:       p.Priority,
			Category:       p.Category,
			Reporter:       p.Reporter,
			Assignee:       p.Assignee,
			DueDate:        p.DueDate,
			Tags:           p.Tags,
			Description:    p.Description,
			Body:           p.Body,
			ResolvedDate:   p.ResolvedDate,
			ResolvedBy:     p.ResolvedBy,
			ResolutionType: p.ResolutionType,
			UpdatedAt:      in.Body.UpdatedAt,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			// Either the issue has changed or it doesn't exist.
			if _, err = q.GetIssue(ctx, in.ID); err == nil {
				return nil, huma.Error409Conflict("the issue has changed since it was loaded")
			}
		}
		if err != nil {
			return nil, queryError(err, "issue")
		}
		markIssueSaved(ctx, q, row)
		return &issueOutput{issueFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "patch-issue",
		Method:      http.MethodPatch,
		Path:        "/api/issues/{id}",
		Summary:     "Change an issue's status, priority or assignee",
		Description: "Changes only the given fields. If two people change the same field, the last change wins.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound},
	}, func(ctx context.Context, in *struct {
		IssueID
		Body IssuePatch
	}) (*issueOutput, error) {
		if in.Body.Assignee != nil {
			*in.Body.Assignee = strings.TrimSpace(*in.Body.Assignee)
		}
		row, err := q.PatchIssue(ctx, db.PatchIssueParams{
			ID:       in.ID,
			Status:   in.Body.Status,
			Priority: in.Body.Priority,
			Assignee: in.Body.Assignee,
		})
		if err != nil {
			return nil, queryError(err, "issue")
		}
		markIssueSaved(ctx, q, row)
		return &issueOutput{issueFromRow(row)}, nil
	})

	huma.Register(api, huma.Operation{
		OperationID: "delete-issue",
		Method:      http.MethodDelete,
		Path:        "/api/issues/{id}",
		Summary:     "Delete an issue",
		Description: "Permanently deletes an issue.",
		Tags:        tags,
		Errors:      []int{http.StatusNotFound},
	}, func(ctx context.Context, in *IssueID) (*struct{}, error) {
		n, err := q.DeleteIssue(ctx, in.ID)
		return nil, missingError(n, err, "issue")
	})
}
