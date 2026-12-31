-- +goose Up
CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username      text NOT NULL CONSTRAINT users_username_key UNIQUE,
    email         text NOT NULL,
    first_name    text NOT NULL CHECK (first_name <> ''),
    last_name     text NOT NULL CHECK (last_name <> ''),
    password_hash text NOT NULL,
    theme         text NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'light', 'dark')),
    start_page    text NOT NULL DEFAULT 'today' CHECK (start_page IN ('today', 'calendar', 'issues')),
    issue_view    text NOT NULL DEFAULT 'all' CHECK (issue_view IN ('all', 'mine')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE sessions (
    token_hash    bytea PRIMARY KEY,
    user_id       bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    -- The user's when the session started. The session ends when they differ.
    password_hash text NOT NULL,
    expires_at    timestamptz NOT NULL
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- +goose Down
DROP TABLE sessions;
DROP TABLE users;
