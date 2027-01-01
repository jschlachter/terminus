package api

import (
	"errors"
	"fmt"
	"time"
	_ "time/tzdata" // Zones must resolve in a minimal image.

	"github.com/jackc/pgx/v5/pgtype"
)

const clockLayout = "15:04"

// Central is the time zone of imported events, and of accounts that haven't chosen one.
const Central = "America/Chicago"

// loadZone finds a time zone by its IANA name.
func loadZone(name string) (*time.Location, error) {
	if name == "" || name == "Local" { // LoadLocation takes these as UTC and the server's zone.
		return nil, errors.New("unknown time zone")
	}
	return time.LoadLocation(name)
}

// zoneOrCentral is loadZone with US Central in place of an unknown zone.
func zoneOrCentral(name string) *time.Location {
	zone, err := loadZone(name)
	if err != nil {
		zone, err = time.LoadLocation(Central)
	}
	if err != nil {
		panic(err) // Can't happen: the zones are built in.
	}
	return zone
}

// parseLocal combines a date and a wall-clock time in a zone.
func parseLocal(date, clock string, zone *time.Location) (time.Time, error) {
	return time.ParseInLocation(time.DateOnly+" "+clockLayout, date+" "+clock, zone)
}

// startOfDay returns when a day begins in a zone. That isn't midnight where
// the clocks go forward at midnight, as in Santiago.
func startOfDay(day time.Time, zone *time.Location) time.Time {
	start := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, zone)
	if start.Day() != day.Day() {
		start = start.Add(time.Hour)
	}
	return start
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
