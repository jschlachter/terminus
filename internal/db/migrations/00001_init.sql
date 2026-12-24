-- +goose Up
CREATE TABLE events (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title       text NOT NULL CHECK (title <> ''),
    starts_at   timestamptz NOT NULL,
    ends_at     timestamptz NOT NULL,
    location    text NOT NULL DEFAULT '',
    category    text NOT NULL DEFAULT '' CHECK (category IN ('', 'meeting', 'workshop', 'social', 'deadline')),
    description text NOT NULL DEFAULT '',
    body        text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_at > starts_at)
);

CREATE INDEX events_starts_at_idx ON events (starts_at);

CREATE TABLE issues (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title           text NOT NULL CHECK (title <> ''),
    date            date NOT NULL,
    status          text NOT NULL CHECK (status IN ('open', 'in-progress', 'resolved', 'closed')),
    priority        text NOT NULL DEFAULT '' CHECK (priority IN ('', 'low', 'medium', 'high', 'critical')),
    category        text NOT NULL DEFAULT '' CHECK (category IN ('', 'it-problem', 'app-problem', 'feature-request', 'doc-request', 'other')),
    reporter        text NOT NULL DEFAULT '',
    assignee        text NOT NULL DEFAULT '',
    due_date        date,
    tags            text[] NOT NULL DEFAULT '{}',
    description     text NOT NULL DEFAULT '',
    body            text NOT NULL DEFAULT '',
    resolved_date   date,
    resolved_by     text NOT NULL DEFAULT '',
    resolution_type text NOT NULL DEFAULT '' CHECK (resolution_type IN ('', 'fixed', 'wont-fix', 'duplicate', 'workaround', 'by-design')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE issues;
DROP TABLE events;
