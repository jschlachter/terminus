-- name: ListEvents :many
SELECT * FROM events
WHERE (sqlc.narg('from')::timestamptz IS NULL OR starts_at >= sqlc.narg('from'))
  AND (sqlc.narg('before')::timestamptz IS NULL OR starts_at < sqlc.narg('before'))
ORDER BY starts_at, id;

-- name: GetEvent :one
SELECT * FROM events WHERE id = $1;

-- name: CreateEvent :one
INSERT INTO events (title, starts_at, ends_at, location, category, description, body)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: UpdateEvent :one
UPDATE events
SET title = $1, starts_at = $2, ends_at = $3, location = $4, category = $5,
    description = $6, body = $7, updated_at = now()
WHERE id = $8 AND updated_at = $9
RETURNING *;

-- name: DeleteEvent :execrows
DELETE FROM events WHERE id = $1;

-- name: ListIssues :many
SELECT * FROM issues ORDER BY date DESC, id DESC;

-- name: GetIssue :one
SELECT * FROM issues WHERE id = $1;

-- name: CreateIssue :one
INSERT INTO issues (title, date, status, priority, category, reporter, assignee, due_date,
    tags, description, body, resolved_date, resolved_by, resolution_type)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
RETURNING *;

-- name: UpdateIssue :one
UPDATE issues
SET title = $1, date = $2, status = $3, priority = $4, category = $5, reporter = $6,
    assignee = $7, due_date = $8, tags = $9, description = $10, body = $11,
    resolved_date = $12, resolved_by = $13, resolution_type = $14, updated_at = now()
WHERE id = $15 AND updated_at = $16
RETURNING *;

-- name: PatchIssue :one
UPDATE issues
SET status = COALESCE(sqlc.narg('status'), status),
    priority = COALESCE(sqlc.narg('priority'), priority),
    assignee = COALESCE(sqlc.narg('assignee'), assignee),
    updated_at = now()
WHERE id = sqlc.arg('id')
RETURNING *;

-- name: DeleteIssue :execrows
DELETE FROM issues WHERE id = $1;

-- name: HasContent :one
SELECT (EXISTS (SELECT 1 FROM events) OR EXISTS (SELECT 1 FROM issues))::boolean AS has_content;
