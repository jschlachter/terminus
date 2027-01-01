-- +goose Up
ALTER TABLE users ADD COLUMN time_zone text NOT NULL DEFAULT 'America/Chicago';

-- +goose Down
ALTER TABLE users DROP COLUMN time_zone;
