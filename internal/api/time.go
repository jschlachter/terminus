package api

import (
	"fmt"
	"time"
	_ "time/tzdata" // US Central must resolve in a minimal image.

	"github.com/jackc/pgx/v5/pgtype"
)

const clockLayout = "15:04"

// central is the zone event times are entered and shown in.
var central = mustLoad("America/Chicago")

func mustLoad(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// parseCentral combines a date and a wall-clock time in US Central.
func parseCentral(date, clock string) (time.Time, error) {
	return time.ParseInLocation(time.DateOnly+" "+clockLayout, date+" "+clock, central)
}

// parseDate converts a YYYY-MM-DD string, or "" for no date.
func parseDate(s string) (pgtype.Date, error) {
	if s == "" {
		return pgtype.Date{}, nil
	}
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return pgtype.Date{}, fmt.Errorf("invalid date %q", s)
	}
	return pgtype.Date{Time: t, Valid: true}, nil
}

func formatDate(d pgtype.Date) string {
	if !d.Valid {
		return ""
	}
	return d.Time.Format(time.DateOnly)
}
