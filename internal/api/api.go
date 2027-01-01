// Package api serves the HTTP API, its documentation and the frontend.
package api

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/jackc/pgx/v5"

	"github.com/jschlachter/terminus/internal/db"
)

// New returns the complete Terminus HTTP handler. dist holds the built frontend.
// Registering requires signupCode, unless it is empty.
func New(conn db.DBTX, dist fs.FS, signupCode string) http.Handler {
	mux := http.NewServeMux()
	register(mux, db.New(conn), signupCode)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, http.StatusNotFound, "no such API endpoint")
	})
	mux.Handle("/", frontend(dist))

	protection := http.NewCrossOriginProtection()
	protection.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, http.StatusForbidden, "cross-origin request refused")
	}))
	return protection.Handler(mux)
}

// OpenAPI returns the OpenAPI document as JSON.
func OpenAPI() ([]byte, error) {
	return json.MarshalIndent(register(http.NewServeMux(), nil, "").OpenAPI(), "", "  ")
}

func register(mux *http.ServeMux, q *db.Queries, signupCode string) huma.API {
	huma.DefaultArrayNullable = false

	config := huma.DefaultConfig("Terminus API", "1.0.0")
	config.Info.Description = "Events and issues for the Terminus team calendar and issue tracker. Event dates and times are in your account's time zone. Sign in first: apart from registering and signing in, every operation needs the session cookie."
	config.Tags = []*huma.Tag{
		{Name: "Accounts", Description: "Registering, signing in, and your own profile and preferences."},
		{Name: "Events", Description: "Calendar events. Dates and times are returned in your account's time zone."},
		{Name: "Issues", Description: "Tracked problems and requests."},
		{Name: "Unseen changes", Description: "Which events and issues someone else added or changed since you last saw them."},
	}
	// For every operation without a Security list of its own. requireSession enforces it.
	config.Security = []map[string][]string{{"session": {}}}
	config.Components.SecuritySchemes = map[string]*huma.SecurityScheme{
		"session": {Type: "apiKey", In: "cookie", Name: sessionCookie, Description: "Set by registering or signing in."},
	}
	config.DocsPath = "/api/docs"
	config.DocsRenderer = huma.DocsRendererScalar
	// These send the document to Scalar's servers, which the docs page's CSP blocks.
	config.DocsRendererConfig = map[string]any{
		"agent": map[string]any{"disabled": true},
		"mcp":   map[string]any{"disabled": true},
	}
	config.OpenAPIPath = "/api/openapi"
	config.SchemasPath = ""
	config.CreateHooks = nil // No $schema links in responses.

	api := humago.New(mux, config)
	a := &accounts{q: q, signupCode: signupCode}
	api.UseMiddleware(a.requireSession(api))
	registerAuth(api, a)
	registerMe(api, a)
	registerEvents(api, q)
	registerIssues(api, q)
	registerSeen(api, q)
	return api
}

// frontend serves the built single-page app, falling back to index.html so
// client-side routes can be opened directly.
func frontend(dist fs.FS) http.Handler {
	files := http.FileServerFS(dist)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name := strings.TrimPrefix(r.URL.Path, "/")
		if info, err := fs.Stat(dist, name); err == nil && !info.IsDir() {
			if strings.HasPrefix(name, "assets/") { // Vite puts a content hash in these names.
				w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			}
			files.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFileFS(w, r, dist, "index.html")
	})
}

func writeProblem(w http.ResponseWriter, status int, detail string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(huma.ErrorModel{Title: http.StatusText(status), Status: status, Detail: detail})
}

func invalid(err error) error {
	return huma.Error422UnprocessableEntity("validation failed", err)
}

func queryError(err error, kind string) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return huma.Error404NotFound(kind + " not found")
	}
	slog.Error("database query failed", "error", err)
	return huma.Error500InternalServerError("something went wrong")
}

func missingError(affected int64, err error, kind string) error {
	if err == nil && affected == 0 {
		err = pgx.ErrNoRows
	}
	if err != nil {
		return queryError(err, kind)
	}
	return nil
}
