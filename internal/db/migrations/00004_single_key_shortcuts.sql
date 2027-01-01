-- +goose Up
ALTER TABLE users ADD COLUMN single_key_shortcuts boolean NOT NULL DEFAULT true;

-- +goose Down
ALTER TABLE users DROP COLUMN single_key_shortcuts;
