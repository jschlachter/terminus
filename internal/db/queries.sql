-- name: ListEvents :many
-- Events that are going on at any time in the range, even if they began before it.
SELECT * FROM events
WHERE (sqlc.narg('from')::timestamptz IS NULL OR ends_at > sqlc.narg('from'))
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

-- name: CreateUser :one
INSERT INTO users (username, email, first_name, last_name, password_hash, theme, time_zone)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING *;

-- name: GetUserByLogin :one
-- A username has no @, so it can't match someone else's email address.
SELECT * FROM users
WHERE username = lower(sqlc.arg('login')) OR lower(email) = lower(sqlc.arg('login'));

-- name: PatchUser :one
UPDATE users
SET email = COALESCE(sqlc.narg('email'), email),
    first_name = COALESCE(sqlc.narg('first_name'), first_name),
    last_name = COALESCE(sqlc.narg('last_name'), last_name),
    theme = COALESCE(sqlc.narg('theme'), theme),
    start_page = COALESCE(sqlc.narg('start_page'), start_page),
    issue_view = COALESCE(sqlc.narg('issue_view'), issue_view),
    single_key_shortcuts = COALESCE(sqlc.narg('single_key_shortcuts'), single_key_shortcuts),
    time_zone = COALESCE(sqlc.narg('time_zone'), time_zone),
    updated_at = now()
WHERE id = sqlc.arg('id')
RETURNING *;

-- name: ChangePassword :one
-- Returns no row if the password is no longer the one that was checked. Ends the
-- user's sessions, except the one that made the change.
WITH changed AS (
    UPDATE users SET password_hash = sqlc.arg('password_hash'), updated_at = now()
    WHERE users.id = sqlc.arg('id') AND users.password_hash = sqlc.arg('checked_hash')
    RETURNING users.id
), ended AS (
    DELETE FROM sessions USING changed
    WHERE sessions.user_id = changed.id AND sessions.token_hash <> sqlc.arg('current_session')
), kept AS (
    UPDATE sessions SET password_hash = sqlc.arg('password_hash') FROM changed
    WHERE sessions.user_id = changed.id AND sessions.token_hash = sqlc.arg('current_session')
)
SELECT id FROM changed;

-- name: ResetPassword :one
-- Ends all of the user's sessions.
WITH changed AS (
    UPDATE users SET password_hash = $1, updated_at = now() WHERE username = $2 RETURNING id
), ended AS (
    DELETE FROM sessions USING changed WHERE user_id = changed.id
)
SELECT id FROM changed;

-- name: CreateSession :exec
-- Also deletes everyone's expired sessions.
WITH expired AS (
    DELETE FROM sessions WHERE expires_at <= now()
)
INSERT INTO sessions (token_hash, user_id, password_hash, expires_at) VALUES ($1, $2, $3, $4);

-- name: GetSessionUser :one
-- Comparing the hashes also ends a session whose sign-in overlapped a password
-- change, which the change is too early to delete.
SELECT users.* FROM users
JOIN sessions ON sessions.user_id = users.id AND sessions.password_hash = users.password_hash
WHERE sessions.token_hash = $1 AND sessions.expires_at > now();

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = $1;

-- name: GetUnseen :one
-- One statement, so that as_of isn't later than the lists.
SELECT now()::timestamptz AS as_of,
    ARRAY(
        SELECT events.id FROM events
        LEFT JOIN event_seen ON event_seen.event_id = events.id AND event_seen.user_id = users.id
        WHERE events.updated_at > GREATEST(users.seen_until, event_seen.seen_at)
        ORDER BY events.id
    )::bigint[] AS events,
    ARRAY(
        SELECT issues.id FROM issues
        LEFT JOIN issue_seen ON issue_seen.issue_id = issues.id AND issue_seen.user_id = users.id
        WHERE issues.updated_at > GREATEST(users.seen_until, issue_seen.seen_at)
        ORDER BY issues.id
    )::bigint[] AS issues
FROM users WHERE users.id = sqlc.arg('user_id');

-- name: MarkEventSeen :execrows
-- Affects no rows if the event doesn't exist. Never goes back to an older version.
INSERT INTO event_seen (user_id, event_id, seen_at)
SELECT sqlc.arg('user_id'), events.id, sqlc.arg('seen_at') FROM events WHERE events.id = sqlc.arg('id')
ON CONFLICT (user_id, event_id) DO UPDATE SET seen_at = GREATEST(event_seen.seen_at, excluded.seen_at);

-- name: MarkIssueSeen :execrows
-- Affects no rows if the issue doesn't exist. Never goes back to an older version.
INSERT INTO issue_seen (user_id, issue_id, seen_at)
SELECT sqlc.arg('user_id'), issues.id, sqlc.arg('seen_at') FROM issues WHERE issues.id = sqlc.arg('id')
ON CONFLICT (user_id, issue_id) DO UPDATE SET seen_at = GREATEST(issue_seen.seen_at, excluded.seen_at);

-- name: MarkAllSeen :exec
UPDATE users SET seen_until = GREATEST(seen_until, sqlc.arg('as_of')) WHERE id = sqlc.arg('user_id');
