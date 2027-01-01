## Overview

Terminus is a Go HTTP API that also serves an embedded React single-page app, backed by PostgreSQL. See `README.md` for setup and `adrs/` for the reasoning behind the design.

- `cmd/terminus`: `serve` (default), `import <dir>`, `reset-password <username>` and `openapi` commands
- `internal/api`: Huma handlers, validation and static file serving
- `internal/auth`: password hashing and resets
- `internal/db`: goose migrations, `queries.sql`, and generated sqlc code
- `internal/importer`: Markdown import
- `web`: Vite, React, TanStack Query and Tailwind
- `deploy/quadlet`: rootless Podman units

## Development

The API needs `DATABASE_URL` and listens on `PORT` (default 4321). `pnpm dev` in `web/` proxies `/api` to port 4321.

```
go vet ./... && go test ./...          # needs TEST_DATABASE_URL, or database tests are skipped
cd web && pnpm test && pnpm build      # build also type-checks
```

## Rules

- The Go code is the source of truth for the API. After changing an operation or a request or response type, run `pnpm generate:api` in `web/` and commit `src/api-types.ts`.
- Every operation needs a summary, description and tag, and every field a description and example. A test checks this.
- Every operation requires signing in unless it has an empty `Security` list. Only registering and signing in should.
- After changing `internal/db/queries.sql` or a migration, run `go generate ./internal/db` and commit the result. Never edit a migration that has been released; add a new one.
- Don't edit generated files: `internal/db/db.go`, `models.go`, `queries.sql.go` and `web/src/api-types.ts`.
- Event times are entered and shown in the account's time zone. Go does the conversion; the frontend handles dates as `YYYY-MM-DD` strings and does no time zone math. It only asks the browser for the current date and time in that zone.
- In the frontend, use the named colors in `web/src/index.css`, such as `bg-surface`, `text-ink-muted` and `text-rose-ink`, not gray shades or colored text shades. They cover both the light and dark themes.
