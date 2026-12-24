# 0001: Replace Astro with a Go API, React SPA and PostgreSQL

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

Terminus stores events and issues as Markdown files in `src/` and renders them with Astro.

- Astro snapshots the content at build time, but the API routes write files at runtime. In a production build, a newly created issue is saved and never appears, even after a restart.
- The container image doesn't include `src/` or define a volume, so it has nowhere durable to store changes.
- Pages are found by filename alone, so items with the same title in different months collide.
- Editing is built from inline DOM scripts, which are getting hard to extend.

Terminus is a small, self-hosted internal tool. It doesn't need SEO or server rendering.

## Decision

- **Frontend:** a React and TypeScript single-page app built with Vite.
- **Backend:** a Go HTTP API that also serves the frontend, which is embedded in the binary.
- **API docs:** the Go code is the source of truth. [Huma](https://huma.rocks) generates the OpenAPI 3.1 document from the handlers and serves a Scalar docs site at `/api/docs`. The frontend's TypeScript types are generated from the same document.
- **Storage:** PostgreSQL, accessed with `pgx` and `sqlc`. Migrations are embedded and run at startup.
- **Deployment:** two rootless Podman containers, app and database, managed by Quadlet. Only the app is exposed.
- **Time:** event times are stored as `timestamptz`. They are entered and shown in US Central (`America/Chicago`) for everyone.

## Alternatives

- **Stay on Astro and read data at request time.** The simplest option, and it would fix the stale data. Not chosen because it leaves the inline-script UI, which is the part that needs to grow.
- **Next.js.** One language and shared types, but it needs a Node server in production and offers server rendering we don't need.
- **SQLite instead of PostgreSQL.** One less container and simpler backups. Not chosen because PostgreSQL is the preferred database for this project.
- **A handwritten OpenAPI file with plain `net/http` handlers.** No API framework, but the file, the validation and the TypeScript types could each drift from the code.

## Consequences

- Production runs one Go binary and PostgreSQL, with no Node.
- There are two languages to maintain. Generated types keep them in step, but must be regenerated when the API changes.
- The API depends on Huma for routing, validation and error responses.
- The docs page loads Scalar's script from unpkg.com, pinned to a version and integrity hash, so viewing it needs internet access. The app itself doesn't.
- Content is no longer editable as files or versioned in Git, so database backups matter.
- Existing `/events/<slug>` and `/issues/<slug>` links stop working, because URLs use numeric IDs.
- There is still no login. The app must stay on a trusted network until that is added.
