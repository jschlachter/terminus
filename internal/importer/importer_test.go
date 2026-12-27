package importer

import (
	"testing"
	"time"

	"github.com/jschlachter/terminus/internal/db"
	"github.com/jschlachter/terminus/internal/db/dbtest"
)

func TestImport(t *testing.T) {
	pool := dbtest.New(t)
	want := Result{Events: 9, Issues: 10}
	got, err := Import(t.Context(), pool, "../../content")
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("imported %+v, want %+v", got, want)
	}

	var startsAt time.Time
	if err := pool.QueryRow(t.Context(), "SELECT starts_at FROM events WHERE title = 'Client Demo — Terminus v2'").Scan(&startsAt); err != nil {
		t.Fatal(err)
	}
	if got := startsAt.UTC().Format(time.RFC3339); got != "2026-07-16T15:00:00Z" {
		t.Errorf("Client Demo stored as %s", got)
	}

	if _, err := Import(t.Context(), pool, "../../content"); err == nil {
		t.Error("second import was not refused")
	}
	issues, err := db.New(pool).ListIssues(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if len(issues) != want.Issues {
		t.Errorf("%d issues after the refused import, want %d", len(issues), want.Issues)
	}
}
