# Terminus

Terminus is a self-hosted team calendar and issue tracker. It is a React app served by a single Go binary, with its data in PostgreSQL.

> [!WARNING]
> Terminus has no login. Anyone who can reach it can read, change and delete everything, so keep it on a trusted network.

## Features

- **Today:** the home page shows what's left of today's events, the issues that need attention, with your own first, and what changed last.
- **Work-week calendar:** meetings, workshops, social events and deadlines grouped by day, with a week picker and the issues due that week.
- **Issue tracker:** issues with status, priority, category, assignee, due date and tags, a quick way to add one from any page, and a dialog for recording how each was resolved. Status, priority and assignee can be changed without opening the form. The list shows what needs attention first, with search and filters you can bookmark and share.
- **Remembered name:** set your name once per browser to fill in the reporter on new issues and see the ones assigned to you with "My issues". It is only a convenience, not a login.
- **Light and dark themes:** the app follows your system setting, or pick one per browser in the header menu.
- **Markdown** in event and issue details.
- **Documented HTTP API** with a page for trying it out.

Event times are entered and shown in US Central (`America/Chicago`) for everyone.

## Development

You need [Go](https://go.dev/) 1.27+, [Node.js](https://nodejs.org/) 24+, [pnpm](https://pnpm.io/) and [Podman](https://podman.io/).

Start a development database. It uses port 5433 to stay clear of any PostgreSQL you already run:

```bash
podman run -d --name terminus-dev-db -p 127.0.0.1:5433:5432 \
  -e POSTGRES_USER=terminus -e POSTGRES_PASSWORD=terminus \
  docker.io/library/postgres:18-alpine
```

Start the API on port 4321. It creates the schema on first start, and the import fills it with sample content:

```bash
export DATABASE_URL=postgres://terminus:terminus@127.0.0.1:5433/terminus
go run ./cmd/terminus import content
go run ./cmd/terminus
```

In another terminal, start the frontend and open <http://localhost:5173>:

```bash
cd web
pnpm install
pnpm dev
```

To run it as one binary instead, build the frontend first. The Go build embeds `web/dist`:

```bash
(cd web && pnpm build)
go build ./cmd/terminus
./terminus
```

### Settings

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Required. The standard `PG*` variables, such as `PGPASSWORD`, fill in anything it leaves out. |
| `PORT` | Port to listen on. Defaults to 4321. |

### Tests

```bash
TEST_DATABASE_URL=postgres://terminus:terminus@127.0.0.1:5433/terminus go test ./...
cd web && pnpm test
```

Each Go database test creates and drops its own database on that server. Without `TEST_DATABASE_URL` those tests are skipped.

### Continuous integration

- **CI** runs on pull requests and on `main`. It tests and builds the frontend and the Go binary, and puts code coverage in the run summary, with full HTML reports in the `coverage` artifact.
- **Image** runs when a GitHub release is published. It runs CI on that commit first, then builds the container image and scans it with [Trivy](https://trivy.dev/), failing on high or critical vulnerabilities that have a fix. It also lists those found in each base image, without failing. If the scan passes, it publishes the image to `ghcr.io/jschlachter/terminus`, and attests its build provenance. Release tags must be semantic versions: `v1.2.3` is published as `1.2.3`, `1.2` and `latest`, and a pre-release such as `v1.2.3-rc.1` only as `1.2.3-rc.1`. To verify an image:

  ```bash
  gh attestation verify oci://ghcr.io/jschlachter/terminus:latest --repo jschlachter/terminus
  ```

### Generated code

Commit the results of both:

- **API types:** after changing the API, run `pnpm generate:api` in `web/`. It updates `web/src/api-types.ts` from the Go code.
- **Queries:** after changing `internal/db/queries.sql` or adding a migration, run `go generate ./internal/db`.

## API

A running server documents its own API:

- `/api/docs`: reference with a built-in request client. The page loads a script from unpkg.com, so viewing it needs internet access.
- `/api/openapi.json` and `/api/openapi.yaml`: the OpenAPI 3.1 document. `terminus openapi` prints it without a server or database.

The request client on `/api/docs` changes real data.

## Importing Markdown

`terminus import <dir>` loads `events/YYYY/MM/*.md` and `issues/YYYY/MM/*.md` from a directory laid out like [`content/`](content). Frontmatter fields have the same names as in the API. The import runs in one transaction and refuses to start if the database already has any events or issues.

## Deployment

[`deploy/quadlet`](deploy/quadlet) has rootless Podman units for the app, PostgreSQL, their network and the database volume. They need a Linux host with systemd and Podman 5 or later. Run everything as the user that will own the containers.

1. Build the image:

   ```bash
   podman build -t localhost/terminus:latest .
   ```

2. Create the database password:

   ```bash
   openssl rand -hex 24 | tr -d '\n' | podman secret create terminus-db-password -
   ```

3. Install and start the units:

   ```bash
   mkdir -p ~/.config/containers/systemd/terminus
   cp deploy/quadlet/* ~/.config/containers/systemd/terminus/
   systemctl --user daemon-reload
   systemctl --user start terminus.service
   ```

4. Keep them running after you log out, and start them at boot:

   ```bash
   loginctl enable-linger
   ```

Terminus is now on port 4321 on every network interface. To limit it to the host, for example behind a reverse proxy, change `PublishPort` in `terminus.container` to `127.0.0.1:4321:4321`. PostgreSQL is not published; only the app can reach it.

To import content into a new deployment:

```bash
podman run --rm --network terminus -v ./content:/content:ro,z \
  --secret terminus-db-password,type=env,target=PGPASSWORD \
  -e DATABASE_URL=postgres://terminus@terminus-db:5432/terminus \
  localhost/terminus:latest import /content
```

To update, rebuild the image and run `systemctl --user restart terminus.service`. New migrations run at startup, so take a backup first.

### Backup and restore

Backups are manual. Nothing else keeps a copy of the data.

```bash
podman exec terminus-db pg_dump -U terminus -Fc terminus > terminus.dump
```

Restoring replaces everything in the database:

```bash
systemctl --user stop terminus.service
podman exec -i terminus-db pg_restore -U terminus -d terminus --clean --if-exists --single-transaction < terminus.dump
systemctl --user start terminus.service
```

## License

[MIT](LICENSE)
