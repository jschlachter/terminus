# Plan: Go API, React SPA and PostgreSQL

- **Status:** In progress
- **Decision:** [ADR 0001](0001-go-api-react-spa-postgres.md)

## Goal

Terminus does everything it does today, with the same look, as a React app served by a Go binary and backed by PostgreSQL. Changes show up immediately and survive restarts. The API is documented with OpenAPI and a Scalar docs site. Existing events and issues are imported, and Astro is gone.

**Out of scope:** login, recurring events, new calendar views, search and filtering, per-viewer time zones, automated backups.

## Design

### Layout

```
cmd/terminus/        # main: `serve` (default), `import <dir>` and `openapi`
internal/api/        # handlers, validation, static file serving
internal/db/         # migrations, queries, sqlc output (committed)
internal/importer/   # Markdown import
web/                 # Vite app, plus embed.go for web/dist
content/             # existing events/ and issues/, moved from src/
deploy/quadlet/      # network, volume and container units
```

### Schema

Both tables have a `bigint` identity `id`, `created_at` and `updated_at`. Allowed values are enforced with `CHECK` constraints.

- **`events`:** `title`, `starts_at`, `ends_at` (`timestamptz`, end after start), `location`, `category`, `description`, `body`
- **`issues`:** `title`, `date`, `status`, `priority`, `category`, `reporter`, `assignee`, `due_date`, `tags text[]`, `description`, `body`, `resolved_date`, `resolved_by`, `resolution_type`

Allowed values and required fields come from `src/content.config.ts` and the current API routes. Issue dates are plain `date` columns.

### API

| Method | Path | Notes |
|---|---|---|
| GET, POST | `/api/events` | GET takes `from` and `to` dates, both inclusive |
| GET, PUT, DELETE | `/api/events/{id}` | |
| GET, POST | `/api/issues` | Newest first |
| GET, PUT, DELETE | `/api/issues/{id}` | |

- Events keep today's shape in JSON: `date`, `startTime` and `endTime` in US Central. Go converts to and from `timestamptz`, so the frontend does no time zone math.
- Dates are `YYYY-MM-DD` strings throughout. Today they become JavaScript `Date` values at UTC midnight, which can show the previous day when the server runs in US Central.
- Errors use Huma's standard format (`application/problem+json`). Validation failures are status 422 and list each field, so forms can show the message beside the input.
- `/api/docs` is the Scalar site. `/api/openapi.json` and `/api/openapi.yaml` are the OpenAPI document.
- Unknown `/api/` paths return a JSON 404. Any other unknown path returns `index.html`.

## Tasks

### 1. Go service and database
- [x] **Change:** add `go.mod`, the initial migration (run with `goose`), `sqlc` queries and `cmd/terminus`. Read `DATABASE_URL` and `PORT` (default 4321) from the environment. Retry the database connection at startup for up to 30 seconds. Embed `time/tzdata` so US Central works in a minimal image.
- **Verify:** the service starts against an empty local PostgreSQL container and creates the schema. A second start changes nothing.

### 2. Events and issues API
- [x] **Change:** implement the endpoints above with Huma on the standard library router (`humago`). Express the validation in `src/pages/api/*.ts` as struct tags where possible. Wrap handlers in `http.CrossOriginProtection`, to keep cross-site write protection.
- **Verify:** Go tests against a real PostgreSQL (`TEST_DATABASE_URL`) cover:
  - create, read, update and delete for both types
  - rejected input and missing IDs
  - event times in January and July, to cover both UTC offsets
  - events on the first and last day of a requested range
  - a cross-origin write being refused

### 3. API documentation
- [x] **Change:** set Huma's docs renderer to Scalar at `/api/docs`. Give every operation a summary, description and tag (Events or Issues), and every field a description and example, including that event times are US Central. Add `terminus openapi`, which prints the document without needing a database.
- **Verify:** a test fails if any operation lacks a summary, description or tag. In a browser, open `/api/docs`, read both sections, and create and delete an event using Scalar's request client.

### 4. Import existing content
- [x] **Change:** move `src/events` and `src/issues` to `content/`. Point the Astro content config and `src/pages/api/*.ts` at the new location, so the Astro app keeps working until task 8 (task 5 compares against it). Implement `terminus import <dir>`, reading frontmatter and body, and treating event times as US Central. Run it in one transaction, and refuse if either table already has rows.
- **Verify:** a test imports `content/` and gets 9 events and 10 issues. "Client Demo — Terminus v2" is stored as `2026-07-16T15:00:00Z`. A second import is refused.

### 5. Frontend shell and read-only pages
- [x] **Change:** set up `web/` with Vite, React, React Router, TanStack Query and Tailwind 4 with the typography plugin. Proxy `/api` to Go in development. Add a `pnpm generate:api` script that runs `terminus openapi` through `openapi-typescript`, and commit the generated types. Run that tool with `pnpm dlx`, because it needs TypeScript 5 and the project uses 7. Port the layout and user menu, week picker, calendar (`/`), issue list, and both detail pages. Render Markdown with `react-markdown` and `remark-gfm`, without raw HTML.
- Fix two existing bugs along the way: links to `/calendar`, which has no page, go to `/`; and a body with no headings is shown instead of hidden.
- **Verify:** `tsc` and the Vite build pass. Compare each page side by side with the Astro version at desktop and mobile widths, using the week of 2026-07-13.

### 6. Forms and edit flows
- [x] **Change:** build one event form and one issue form, each shared by create and edit. Port the tag input, delete confirmation, resolve dialog (which appends Resolution and Notes to the body) and copy link. After a save, refresh the affected queries instead of reloading the page.
- **Verify:** Vitest covers the tag input (comma, Enter, Backspace, paste, duplicates) and the resolve dialog's body text. In a browser, create, edit and delete an event; create, edit, resolve and delete an issue; and confirm that a validation error appears beside its field without losing what was typed.

### 7. Single binary, containers and Quadlet
- [ ] **Change:** embed `web/dist` in Go, with a committed placeholder so `go build` works before the frontend is built. Replace the `Containerfile` with Node and Go build stages and a minimal non-root runtime image. Add Quadlet units for the network, database volume, PostgreSQL and the app, with the database credentials in Podman secrets.
- **Verify:** start both containers, import `content/`, and open `/api/docs` and an `/issues/<id>` URL directly. Create an issue, restart both containers, and confirm it's still there. Confirm PostgreSQL isn't reachable from the host.

### 8. Remove Astro and update docs
- [ ] **Change:** delete the Astro source, config and root Node files, and `.github/instructions/astro.instructions.md`. Update `.vscode/`, `.gitignore`, `.dockerignore`, `README.md`, `AGENTS.md` and `CLAUDE.md`. The README covers development, tests, the API docs, regenerating types, import, deployment, manual `pg_dump` backup and restore, and the warning that there is no login.
- **Verify:** no Astro references remain outside `adrs/`. Following the README from a clean clone gives a working app. All tests pass.

## Open questions

None.
