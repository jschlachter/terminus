package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"github.com/jschlachter/terminus/internal/db/dbtest"
)

var testDist = fstest.MapFS{
	"index.html":    {Data: []byte("<title>Terminus</title>")},
	"assets/app.js": {Data: []byte("console.log(1)")},
}

func send(h http.Handler, method, path, body string, headers ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	for i := 0; i < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// call sends a request, checks the status and decodes the JSON response.
func call[T any](t *testing.T, h http.Handler, method, path, body string, status int) T {
	t.Helper()
	rec := send(h, method, path, body)
	if rec.Code != status {
		t.Fatalf("%s %s: status %d, want %d: %s", method, path, rec.Code, status, rec.Body)
	}
	var out T
	if err := json.NewDecoder(rec.Body).Decode(&out); err != nil && err != io.EOF {
		t.Fatal(err)
	}
	return out
}

func eventJSON(title, date, start, end string) string {
	return fmt.Sprintf(`{"title":%q,"date":%q,"startTime":%q,"endTime":%q}`, title, date, start, end)
}

func eventUpdateJSON(title, date, start, end string, updatedAt time.Time) string {
	return fmt.Sprintf(`{"title":%q,"date":%q,"startTime":%q,"endTime":%q,"updatedAt":%q}`, title, date, start, end, updatedAt.Format(time.RFC3339Nano))
}

func TestEventCRUD(t *testing.T) {
	h := signedIn(t, dbtest.New(t))

	if got := call[[]Event](t, h, "GET", "/api/events", "", 200); got == nil || len(got) != 0 {
		t.Fatalf("empty list = %v, want []", got)
	}

	created := call[Event](t, h, "POST", "/api/events", `{"title":" Demo ","date":"2026-07-16","startTime":"10:00","endTime":"11:00","location":"Zoom","category":"meeting","description":"Live","body":"## Agenda\n"}`, 201)
	want := EventInput{Title: "Demo", Date: "2026-07-16", StartTime: "10:00", EndTime: "11:00", Location: "Zoom", Category: "meeting", Description: "Live", Body: "## Agenda"}
	if created.EventInput != want {
		t.Fatalf("created %+v, want %+v", created.EventInput, want)
	}

	path := fmt.Sprintf("/api/events/%d", created.ID)
	if got := call[Event](t, h, "GET", path, "", 200); got != created {
		t.Fatalf("got %+v, want %+v", got, created)
	}

	call[Event](t, h, "PUT", path, eventUpdateJSON("Moved", "2026-07-17", "12:00", "12:30", created.UpdatedAt), 200)
	want = EventInput{Title: "Moved", Date: "2026-07-17", StartTime: "12:00", EndTime: "12:30"}
	if got := call[Event](t, h, "GET", path, "", 200); got.EventInput != want {
		t.Fatalf("updated %+v, want %+v", got.EventInput, want)
	}

	call[struct{}](t, h, "DELETE", path, "", 204)
	for _, method := range []string{"GET", "DELETE"} {
		call[huma.ErrorModel](t, h, method, path, "", 404)
	}
	call[huma.ErrorModel](t, h, "PUT", path, eventUpdateJSON("Gone", "2026-07-17", "12:00", "12:30", created.UpdatedAt), 404)
}

func TestStaleEventUpdateIsRefused(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	created := call[Event](t, h, "POST", "/api/events", eventJSON("Original", "2026-07-16", "10:00", "11:00"), 201)
	path := fmt.Sprintf("/api/events/%d", created.ID)

	first := call[Event](t, h, "PUT", path, eventUpdateJSON("First", "2026-07-16", "10:00", "11:00", created.UpdatedAt), 200)
	call[huma.ErrorModel](t, h, "PUT", path, eventUpdateJSON("Stale", "2026-07-16", "10:00", "11:00", created.UpdatedAt), 409)
	call[huma.ErrorModel](t, h, "PUT", path, eventJSON("Unchecked", "2026-07-16", "10:00", "11:00"), 422)
	if got := call[Event](t, h, "GET", path, "", 200); got != first {
		t.Fatalf("a refused update changed the event: %+v, want %+v", got, first)
	}
}

func TestIssueCRUD(t *testing.T) {
	h := signedIn(t, dbtest.New(t))

	created := call[Issue](t, h, "POST", "/api/issues", `{"title":"Broken","date":"2026-07-18","status":"open","priority":"high","category":"app-problem","reporter":"Sam","assignee":"Dev","dueDate":"2026-07-22","tags":["auth"," api ",""],"description":"Short","body":"Long"}`, 201)
	want := IssueInput{Title: "Broken", Date: "2026-07-18", Status: "open", Priority: "high", Category: "app-problem", Reporter: "Sam", Assignee: "Dev", DueDate: "2026-07-22", Tags: []string{"auth", "api"}, Description: "Short", Body: "Long"}
	if !reflect.DeepEqual(created.IssueInput, want) {
		t.Fatalf("created %+v, want %+v", created.IssueInput, want)
	}

	path := fmt.Sprintf("/api/issues/%d", created.ID)
	update := func(fields string, updatedAt time.Time) string {
		return fmt.Sprintf(`{%s,"updatedAt":%q}`, fields, updatedAt.Format(time.RFC3339Nano))
	}
	call[Issue](t, h, "PUT", path, update(`"title":"Fixed","date":"2026-07-18","status":"resolved","resolvedDate":"2026-07-20","resolvedBy":"Sam","resolutionType":"fixed"`, created.UpdatedAt), 200)
	want = IssueInput{Title: "Fixed", Date: "2026-07-18", Status: "resolved", ResolvedDate: "2026-07-20", ResolvedBy: "Sam", ResolutionType: "fixed"}
	if got := call[Issue](t, h, "GET", path, "", 200); !reflect.DeepEqual(got.IssueInput, want) {
		t.Fatalf("updated %+v, want %+v", got.IssueInput, want)
	}

	call[Issue](t, h, "POST", "/api/issues", `{"title":"Older","date":"2026-06-01","status":"open"}`, 201)
	call[Issue](t, h, "POST", "/api/issues", `{"title":"Newer","date":"2026-08-01","status":"open"}`, 201)
	var titles []string
	for _, issue := range call[[]Issue](t, h, "GET", "/api/issues", "", 200) {
		titles = append(titles, issue.Title)
	}
	if want := []string{"Newer", "Fixed", "Older"}; !reflect.DeepEqual(titles, want) {
		t.Fatalf("listed %v, want %v", titles, want)
	}

	call[struct{}](t, h, "DELETE", path, "", 204)
	for _, method := range []string{"GET", "DELETE"} {
		call[huma.ErrorModel](t, h, method, path, "", 404)
	}
	call[huma.ErrorModel](t, h, "PUT", path, update(`"title":"Gone","date":"2026-07-18","status":"open"`, created.UpdatedAt), 404)
}

func TestPatchIssue(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	created := call[Issue](t, h, "POST", "/api/issues", `{"title":"Broken","date":"2026-07-18","status":"resolved","priority":"high","category":"app-problem","reporter":"Sam","assignee":"Dev","dueDate":"2026-07-22","tags":["auth"],"description":"Short","body":"Long","resolvedDate":"2026-07-20","resolvedBy":"Sam","resolutionType":"fixed"}`, 201)
	path := fmt.Sprintf("/api/issues/%d", created.ID)

	want := created.IssueInput
	patch := func(body string) {
		t.Helper()
		call[Issue](t, h, "PATCH", path, body, 200)
		if got := call[Issue](t, h, "GET", path, "", 200); !reflect.DeepEqual(got.IssueInput, want) {
			t.Fatalf("after %s: %+v, want %+v", body, got.IssueInput, want)
		}
	}
	want.Status = "open"
	patch(`{"status":"open"}`)
	want.Assignee = "Ops"
	patch(`{"assignee":" Ops "}`)
	want.Priority = ""
	patch(`{"priority":""}`)
	want.Assignee = ""
	patch(`{"assignee":""}`)

	for _, body := range []string{`{"status":"done"}`, `{"status":""}`, `{"title":"Other"}`} {
		call[huma.ErrorModel](t, h, "PATCH", path, body, 422)
	}
	if got := call[Issue](t, h, "GET", path, "", 200); !reflect.DeepEqual(got.IssueInput, want) {
		t.Fatalf("a refused patch was stored: %+v, want %+v", got.IssueInput, want)
	}
	call[huma.ErrorModel](t, h, "PATCH", fmt.Sprintf("/api/issues/%d", created.ID+1), `{"status":"open"}`, 404)
}

func TestStaleIssueUpdateIsRefused(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	created := call[Issue](t, h, "POST", "/api/issues", `{"title":"Original","date":"2026-07-18","status":"open"}`, 201)
	path := fmt.Sprintf("/api/issues/%d", created.ID)
	put := func(title string, updatedAt time.Time, status int) {
		t.Helper()
		call[any](t, h, "PUT", path, fmt.Sprintf(`{"title":%q,"date":"2026-07-18","status":"open","updatedAt":%q}`, title, updatedAt.Format(time.RFC3339Nano)), status)
	}
	refused := func(updatedAt time.Time) {
		t.Helper()
		before := call[Issue](t, h, "GET", path, "", 200)
		put("Stale", updatedAt, 409)
		if after := call[Issue](t, h, "GET", path, "", 200); !reflect.DeepEqual(after, before) {
			t.Fatalf("a refused update changed the issue: %+v, want %+v", after, before)
		}
	}

	put("First", created.UpdatedAt, 200)
	refused(created.UpdatedAt)

	current := call[Issue](t, h, "GET", path, "", 200)
	call[Issue](t, h, "PATCH", path, `{"status":"in-progress"}`, 200)
	refused(current.UpdatedAt)

	call[huma.ErrorModel](t, h, "PUT", path, `{"title":"Unchecked","date":"2026-07-18","status":"open"}`, 422)
}

func TestRejectedInput(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	tests := []struct{ name, path, body, location string }{
		{"blank event title", "/api/events", eventJSON("  ", "2026-07-16", "10:00", "11:00"), "body.title"},
		{"impossible event date", "/api/events", eventJSON("A", "2026-02-30", "10:00", "11:00"), "body.date"},
		{"bad start time", "/api/events", eventJSON("A", "2026-07-16", "25:00", "11:00"), "body.startTime"},
		{"end before start", "/api/events", eventJSON("A", "2026-07-16", "11:00", "10:00"), "body.endTime"},
		{"unknown event category", "/api/events", `{"title":"A","date":"2026-07-16","startTime":"10:00","endTime":"11:00","category":"party"}`, "body.category"},
		{"blank issue title", "/api/issues", `{"title":"","date":"2026-07-16","status":"open"}`, "body.title"},
		{"unknown status", "/api/issues", `{"title":"A","date":"2026-07-16","status":"done"}`, "body.status"},
		{"bad due date", "/api/issues", `{"title":"A","date":"2026-07-16","status":"open","dueDate":"soon"}`, "body.dueDate"},
		{"unknown resolution type", "/api/issues", `{"title":"A","date":"2026-07-16","status":"open","resolutionType":"magic"}`, "body.resolutionType"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			problem := call[huma.ErrorModel](t, h, "POST", tt.path, tt.body, 422)
			if len(problem.Errors) != 1 || problem.Errors[0].Location != tt.location {
				t.Fatalf("errors = %+v, want one at %s", problem.Errors, tt.location)
			}
		})
	}
	if got := call[[]Event](t, h, "GET", "/api/events", "", 200); len(got) != 0 {
		t.Fatalf("rejected input was stored: %+v", got)
	}
}

func TestEventTimesAreCentral(t *testing.T) {
	pool := dbtest.New(t)
	h := signedIn(t, pool)
	for date, wantUTC := range map[string]string{
		"2026-01-15": "2026-01-15T16:00:00Z", // CST, UTC-6
		"2026-07-15": "2026-07-15T15:00:00Z", // CDT, UTC-5
	} {
		event := call[Event](t, h, "POST", "/api/events", eventJSON("A", date, "10:00", "11:00"), 201)
		if event.Date != date || event.StartTime != "10:00" || event.EndTime != "11:00" {
			t.Errorf("round trip changed the time: %+v", event)
		}
		var startsAt time.Time
		if err := pool.QueryRow(t.Context(), "SELECT starts_at FROM events WHERE id = $1", event.ID).Scan(&startsAt); err != nil {
			t.Fatal(err)
		}
		if got := startsAt.UTC().Format(time.RFC3339); got != wantUTC {
			t.Errorf("%s stored as %s, want %s", date, got, wantUTC)
		}
	}
}

func TestListEventsRangeIsInclusive(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	for _, e := range [][3]string{
		{"2026-07-12", "23:00", "23:59"},
		{"2026-07-13", "00:00", "00:30"},
		{"2026-07-17", "23:00", "23:59"},
		{"2026-07-18", "00:00", "00:30"},
	} {
		call[Event](t, h, "POST", "/api/events", eventJSON("A", e[0], e[1], e[2]), 201)
	}
	var dates []string
	for _, event := range call[[]Event](t, h, "GET", "/api/events?from=2026-07-13&to=2026-07-17", "", 200) {
		dates = append(dates, event.Date)
	}
	if want := []string{"2026-07-13", "2026-07-17"}; !reflect.DeepEqual(dates, want) {
		t.Fatalf("got %v, want %v", dates, want)
	}
}

func TestCrossOriginWriteIsRefused(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	rec := send(h, "POST", "/api/events", eventJSON("A", "2026-07-16", "10:00", "11:00"), "Sec-Fetch-Site", "cross-site")
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status %d, want 403", rec.Code)
	}
	if got := call[[]Event](t, h, "GET", "/api/events", "", 200); len(got) != 0 {
		t.Fatalf("cross-origin write was stored: %+v", got)
	}
}

func TestUnknownPaths(t *testing.T) {
	h := New(nil, testDist, "")
	call[huma.ErrorModel](t, h, "GET", "/api/nope", "", 404)
	for path, want := range map[string]string{"/": "Terminus", "/issues/7": "Terminus", "/assets/app.js": "console.log"} {
		if rec := send(h, "GET", path, ""); rec.Code != 200 || !strings.Contains(rec.Body.String(), want) {
			t.Errorf("GET %s: %d %s", path, rec.Code, rec.Body)
		}
	}
}

func TestOperationsAreDocumented(t *testing.T) {
	doc := register(http.NewServeMux(), nil, "").OpenAPI()
	for path, item := range doc.Paths {
		for _, op := range []*huma.Operation{item.Get, item.Post, item.Put, item.Delete, item.Patch} {
			if op == nil {
				continue
			}
			if op.Summary == "" || op.Description == "" || len(op.Tags) == 0 {
				t.Errorf("%s %s lacks a summary, description or tag", op.Method, path)
			}
			for _, p := range op.Parameters {
				if p.Description == "" || len(p.Schema.Examples) == 0 {
					t.Errorf("%s %s: parameter %s lacks a description or example", op.Method, path, p.Name)
				}
			}
		}
	}
	for _, name := range []string{"Event", "EventInput", "EventUpdate", "Issue", "IssueInput", "IssueUpdate", "IssuePatch", "User", "UserPatch", "PasswordChange", "Registration", "Credentials"} {
		schema := doc.Components.Schemas.Map()[name]
		if schema == nil {
			t.Fatalf("no schema %s", name)
		}
		for field, property := range schema.Properties {
			if property.Description == "" || len(property.Examples) == 0 {
				t.Errorf("%s.%s lacks a description or example", name, field)
			}
		}
	}
}
