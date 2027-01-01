package api

import (
	"fmt"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"github.com/jschlachter/terminus/internal/db/dbtest"
)

// unseen checks which items are unseen, and returns the response.
func unseen(t *testing.T, h http.Handler, events, issues []int64) Unseen {
	t.Helper()
	got := call[Unseen](t, h, "GET", "/api/unseen", "", 200)
	if got.Events == nil || got.Issues == nil || !slices.Equal(got.Events, events) || !slices.Equal(got.Issues, issues) {
		t.Fatalf("unseen events %v and issues %v, want %v and %v", got.Events, got.Issues, events, issues)
	}
	return got
}

func timeJSON(field string, at time.Time) string {
	return fmt.Sprintf(`{%q:%q}`, field, at.Format(time.RFC3339Nano))
}

func TestUnseenIssues(t *testing.T) {
	pool := dbtest.New(t)
	author, other, third := signedIn(t, pool), inZone(t, pool, "ana", Central), inZone(t, pool, "raj", Central)

	created := call[Issue](t, author, "POST", "/api/issues", `{"title":"Broken","date":"2026-07-18","status":"open"}`, 201)
	path := fmt.Sprintf("/api/issues/%d", created.ID)
	ids := []int64{created.ID}
	unseen(t, author, nil, nil)
	unseen(t, other, nil, ids)

	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204)
	unseen(t, other, nil, nil)
	unseen(t, third, nil, ids)

	patched := call[Issue](t, author, "PATCH", path, `{"status":"in-progress"}`, 200)
	unseen(t, author, nil, nil)
	unseen(t, other, nil, ids)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204) // An older version.
	unseen(t, other, nil, ids)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", patched.UpdatedAt), 204)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204) // An old tab.
	unseen(t, other, nil, nil)

	call[Issue](t, other, "PUT", path, fmt.Sprintf(`{"title":"Fixed","date":"2026-07-18","status":"resolved","updatedAt":%q}`, patched.UpdatedAt.Format(time.RFC3339Nano)), 200)
	unseen(t, other, nil, nil)
	unseen(t, author, nil, ids)
}

func TestUnseenEvents(t *testing.T) {
	pool := dbtest.New(t)
	author, other, third := signedIn(t, pool), inZone(t, pool, "ana", Central), inZone(t, pool, "raj", Central)

	created := call[Event](t, author, "POST", "/api/events", eventJSON("Demo", "2026-07-16", "10:00", "11:00"), 201)
	path := fmt.Sprintf("/api/events/%d", created.ID)
	ids := []int64{created.ID}
	unseen(t, author, nil, nil)
	unseen(t, other, ids, nil)

	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204)
	unseen(t, other, nil, nil)
	unseen(t, third, ids, nil)

	moved := call[Event](t, author, "PUT", path, eventUpdateJSON("Demo", "2026-07-16", "12:00", "13:00", created.UpdatedAt), 200)
	unseen(t, author, nil, nil)
	unseen(t, other, ids, nil)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204) // An older version.
	unseen(t, other, ids, nil)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", moved.UpdatedAt), 204)
	call[struct{}](t, other, "PUT", path+"/seen", timeJSON("updatedAt", created.UpdatedAt), 204) // An old tab.
	unseen(t, other, nil, nil)
}

func TestMarkAllSeen(t *testing.T) {
	pool := dbtest.New(t)
	author, other := signedIn(t, pool), inZone(t, pool, "ana", Central)
	event := call[Event](t, author, "POST", "/api/events", eventJSON("Demo", "2026-07-16", "10:00", "11:00"), 201)
	first := call[Issue](t, author, "POST", "/api/issues", `{"title":"First","date":"2026-07-18","status":"open"}`, 201)
	shown := unseen(t, other, []int64{event.ID}, []int64{first.ID})
	second := call[Issue](t, author, "POST", "/api/issues", `{"title":"Second","date":"2026-07-18","status":"open"}`, 201)

	call[struct{}](t, other, "POST", "/api/seen", timeJSON("asOf", shown.AsOf), 204)
	later := unseen(t, other, nil, []int64{second.ID})

	call[struct{}](t, other, "POST", "/api/seen", timeJSON("asOf", later.AsOf), 204)
	call[struct{}](t, other, "POST", "/api/seen", timeJSON("asOf", shown.AsOf), 204) // An old tab.
	unseen(t, other, nil, nil)
}

func TestNewAccountStartsWithNothingUnseen(t *testing.T) {
	pool := dbtest.New(t)
	author := signedIn(t, pool)
	call[Event](t, author, "POST", "/api/events", eventJSON("Demo", "2026-07-16", "10:00", "11:00"), 201)
	call[Issue](t, author, "POST", "/api/issues", `{"title":"Broken","date":"2026-07-18","status":"open"}`, 201)
	unseen(t, inZone(t, pool, "ana", Central), nil, nil)
}

func TestMarkingAMissingItemSeen(t *testing.T) {
	h := signedIn(t, dbtest.New(t))
	for _, path := range []string{"/api/events/1/seen", "/api/issues/1/seen"} {
		call[huma.ErrorModel](t, h, "PUT", path, timeJSON("updatedAt", time.Now()), 404)
	}
}
