-- +goose Up
-- Everything that last changed before this counts as seen. Existing accounts start at the upgrade.
ALTER TABLE users ADD COLUMN seen_until timestamptz NOT NULL DEFAULT now();

-- The updated_at of the version that each user last saw.
CREATE TABLE issue_seen (
    user_id  bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    issue_id bigint NOT NULL REFERENCES issues ON DELETE CASCADE,
    seen_at  timestamptz NOT NULL,
    PRIMARY KEY (user_id, issue_id)
);

CREATE TABLE event_seen (
    user_id  bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    event_id bigint NOT NULL REFERENCES events ON DELETE CASCADE,
    seen_at  timestamptz NOT NULL,
    PRIMARY KEY (user_id, event_id)
);

-- +goose Down
DROP TABLE event_seen;
DROP TABLE issue_seen;
ALTER TABLE users DROP COLUMN seen_until;
