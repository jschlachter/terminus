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
	"github.com/jackc/pgx/v5/pgxpool"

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
	return zonedEventJSON(title, date, start, date, end, Central)
}

func zonedEventJSON(title, date, start, endDate, end, zone string) string {
	return fmt.Sprintf(`{"title":%q,"date":%q,"startTime":%q,"endDate":%q,"endTime":%q,"timeZone":%q}`, title, date, start, endDate, end, zone)
}

func eventUpdateJSON(title, date, start, end string, updatedAt time.Time) string {
	return asUpdate(eventJSON(title, date, start, end), updatedAt)
}

// asUpdate adds updatedAt to the JSON of an event.
func asUpdate(event string, updatedAt time.Time) string {
	return fmt.Sprintf(`%s,"updatedAt":%q}`, strings.TrimSuffix(event, "}"), updatedAt.Format(time.RFC3339Nano))
}

func TestEventCRUD(t *testing.T) {
	h := signedIn(t, dbtest.New(t))

	if got := call[[]Event](t, h, "GET", "/api/events", "", 200); got == nil || len(got) != 0 {
		t.Fatalf("empty list = %v, want []", got)
	}

	created := call[Event](t, h, "POST", "/api/events", `{"title":" Demo ","date":"2026-07-16","startTime":"10:00","endDate":"2026-07-16","endTime":"11:00","timeZone":"America/Chicago","location":"Zoom","category":"meeting","description":"Live","body":"## Agenda\n"}`, 201)
	want := EventInput{Title: "Demo", Date: "2026-07-16", StartTime: "10:00", EndDate: "2026-07-16", EndTime: "11:00", TimeZone: Central, Location: "Zoom", Category: "meeting", Description: "Live", Body: "## Agenda"}
	if created.EventInput != want {
		t.Fatalf("created %+v, want %+v", created.EventInput, want)
	}

	path := fmt.Sprintf("/api/events/%d", created.ID)
	if got := call[Event](t, h, "GET", path, "", 200); got != created {
		t.Fatalf("got %+v, want %+v", got, created)
	}

	call[Event](t, h, "PUT", path, eventUpdateJSON("Moved", "2026-07-17", "12:00", "12:30", created.UpdatedAt), 200)
	want = EventInput{Title: "Moved", Date: "2026-07-17", StartTime: "12:00", EndDate: "2026-07-17", EndTime: "12:30", TimeZone: Central}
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
		{"impossible event date", "/api/events", zonedEventJSON("A", "2026-02-30", "10:00", "2026-03-01", "11:00", Central), "body.date"},
		{"bad start time", "/api/events", eventJSON("A", "2026-07-16", "25:00", "11:00"), "body.startTime"},
		{"end before start", "/api/events", eventJSON("A", "2026-07-16", "11:00", "10:00"), "body.endTime"},
		{"end at the start", "/api/events", eventJSON("A", "2026-07-16", "11:00", "11:00"), "body.endTime"},
		{"end on an earlier day", "/api/events", zonedEventJSON("A", "2026-07-16", "11:00", "2026-07-15", "12:00", Central), "body.endDate"},
		{"longer than 24 hours", "/api/events", zonedEventJSON("A", "2026-07-16", "11:00", "2026-07-17", "11:01", Central), "body.endDate"},
		{"unknown time zone", "/api/events", zonedEventJSON("A", "2026-07-16", "10:00", "2026-07-16", "11:00", "Mars/Olympus"), "body.timeZone"},
		{"server's time zone", "/api/events", zonedEventJSON("A", "2026-07-16", "10:00", "2026-07-16", "11:00", "Local"), "body.timeZone"},
		{"unknown event category", "/api/events", `{"title":"A","date":"2026-07-16","startTime":"10:00","endDate":"2026-07-16","endTime":"11:00","timeZone":"America/Chicago","category":"party"}`, "body.category"},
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

// inZone returns a handler whose requests come from a new user in a time zone.
func inZone(t *testing.T, pool *pgxpool.Pool, username, zone string) http.Handler {
	t.Helper()
	h := New(pool, testDist, "")
	body := strings.Replace(registerJSON(username, username+"@example.com"), "{", fmt.Sprintf(`{"timeZone":%q,`, zone), 1)
	return withSession(h, startSession(t, h, "/api/auth/register", body))
}

// when returns an event's dates and times.
func when(e Event) string {
	return fmt.Sprintf("%s %s to %s %s %s", e.Date, e.StartTime, e.EndDate, e.EndTime, e.TimeZone)
}

func TestEventsAreShownInTheAccountsZone(t *testing.T) {
	pool := dbtest.New(t)
	chicago := signedIn(t, pool)
	newYork := inZone(t, pool, "ana", "America/New_York")
	kolkata := inZone(t, pool, "raj", "Asia/Kolkata")
	for _, tt := range []struct{ date, newYork, kolkata string }{
		{"2026-01-15", "2026-01-15 22:00 to 2026-01-16 00:00 America/New_York", "2026-01-16 08:30 to 2026-01-16 10:30 Asia/Kolkata"},
		{"2026-07-15", "2026-07-15 22:00 to 2026-07-16 00:00 America/New_York", "2026-07-16 07:30 to 2026-07-16 09:30 Asia/Kolkata"},
	} {
		created := call[Event](t, chicago, "POST", "/api/events", eventJSON("A", tt.date, "21:00", "23:00"), 201)
		path := fmt.Sprintf("/api/events/%d", created.ID)
		for want, h := range map[string]http.Handler{tt.newYork: newYork, tt.kolkata: kolkata} {
			seen := call[Event](t, h, "GET", path, "", 200)
			if when(seen) != want {
				t.Errorf("seen at %s, want %s", when(seen), want)
			}
			// Saving what was read must not move the event.
			body := asUpdate(zonedEventJSON("A", seen.Date, seen.StartTime, seen.EndDate, seen.EndTime, seen.TimeZone), seen.UpdatedAt)
			if saved := call[Event](t, h, "PUT", path, body, 200); when(saved) != want {
				t.Errorf("saving returned %s, want %s", when(saved), want)
			}
			if got := call[Event](t, chicago, "GET", path, "", 200); when(got) != when(created) {
				t.Errorf("saving moved the event to %s, want %s", when(got), when(created))
			}
		}
	}
}

func TestEventIsReadInTheZoneSentWithIt(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	event := call[Event](t, h, "POST", "/api/events", eventJSON("A", "2026-07-15", "21:00", "23:00"), 201)
	// The zone changes while a form with this event is open.
	call[User](t, h, "PATCH", "/api/me", `{"timeZone":"Asia/Kolkata"}`, 200)
	saved := call[Event](t, h, "PUT", fmt.Sprintf("/api/events/%d", event.ID), eventUpdateJSON("B", "2026-07-15", "21:00", "23:00", event.UpdatedAt), 200)
	if want := "2026-07-16 07:30 to 2026-07-16 09:30 Asia/Kolkata"; when(saved) != want {
		t.Errorf("saved as %s, want %s", when(saved), want)
	}
}

func TestEventCanLast24Hours(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	event := call[Event](t, h, "POST", "/api/events", zonedEventJSON("A", "2026-07-16", "11:00", "2026-07-17", "11:00", Central), 201)
	if want := "2026-07-16 11:00 to 2026-07-17 11:00 America/Chicago"; when(event) != want {
		t.Errorf("created %s, want %s", when(event), want)
	}
}

func TestListEventsFollowsTheAccountsDays(t *testing.T) {
	for _, tt := range []struct {
		name, zone, day string
		starts, want    []string // In UTC.
	}{
		{"ahead of UTC", "Asia/Kolkata", "2026-07-15",
			[]string{"2026-07-14 18:29", "2026-07-14 18:30", "2026-07-15 18:29", "2026-07-15 18:30"},
			[]string{"2026-07-14 18:30", "2026-07-15 18:29"}},
		{"a day of 23 hours", "America/New_York", "2026-03-08",
			[]string{"2026-03-08 04:59", "2026-03-08 05:00", "2026-03-09 03:59", "2026-03-09 04:00"},
			[]string{"2026-03-08 05:00", "2026-03-09 03:59"}},
		{"a day of 25 hours", "America/New_York", "2026-11-01",
			[]string{"2026-11-01 03:59", "2026-11-01 04:00", "2026-11-02 04:59", "2026-11-02 05:00"},
			[]string{"2026-11-01 04:00", "2026-11-02 04:59"}},
		{"a day before one without a midnight", "America/Santiago", "2026-09-05",
			[]string{"2026-09-05 03:59", "2026-09-05 04:00", "2026-09-06 03:59", "2026-09-06 04:00"},
			[]string{"2026-09-05 04:00", "2026-09-06 03:59"}},
		{"a day without a midnight", "America/Santiago", "2026-09-06",
			[]string{"2026-09-06 03:59", "2026-09-06 04:00", "2026-09-07 02:59", "2026-09-07 03:00"},
			[]string{"2026-09-06 04:00", "2026-09-07 02:59"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			h := inZone(t, dbtest.New(t), "ana", tt.zone)
			for _, start := range tt.starts {
				const layout = time.DateOnly + " " + clockLayout
				startsAt, err := time.Parse(layout, start)
				if err != nil {
					t.Fatal(err)
				}
				date, clock, _ := strings.Cut(start, " ")
				endDate, endClock, _ := strings.Cut(startsAt.Add(time.Minute).Format(layout), " ")
				call[Event](t, h, "POST", "/api/events", zonedEventJSON(start, date, clock, endDate, endClock, "UTC"), 201)
			}
			var got []string
			for _, event := range call[[]Event](t, h, "GET", "/api/events?from="+tt.day+"&to="+tt.day, "", 200) {
				got = append(got, event.Title)
				if event.Date != tt.day {
					t.Errorf("%s is listed on %s but dated %s", event.Title, tt.day, event.Date)
				}
			}
			if !reflect.DeepEqual(got, tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func TestListEventsIncludesOneFromTheDayBefore(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	call[Event](t, h, "POST", "/api/events", zonedEventJSON("Until midnight", "2026-07-12", "22:00", "2026-07-13", "00:00", Central), 201)
	call[Event](t, h, "POST", "/api/events", zonedEventJSON("Overnight", "2026-07-12", "22:00", "2026-07-13", "02:00", Central), 201)
	for day, want := range map[string][]string{
		"2026-07-12": {"Until midnight", "Overnight"},
		"2026-07-13": {"Overnight"},
		"2026-07-14": nil,
	} {
		var got []string
		for _, event := range call[[]Event](t, h, "GET", "/api/events?from="+day+"&to="+day, "", 200) {
			got = append(got, event.Title)
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("%s: got %v, want %v", day, got, want)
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
	for _, name := range []string{"Event", "EventInput", "EventUpdate", "Issue", "IssueInput", "IssueUpdate", "IssuePatch", "User", "UserPatch", "PasswordChange", "Registration", "Credentials", "Unseen", "SeenVersion", "SeenAll"} {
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
