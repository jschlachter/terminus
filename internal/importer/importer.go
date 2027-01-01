// Package importer loads the original Markdown content into the database.
package importer

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/goccy/go-yaml"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/jschlachter/terminus/internal/api"
	"github.com/jschlachter/terminus/internal/db"
)

// Result counts what was imported.
type Result struct {
	Events, Issues int
}

// Import reads events/YYYY/MM/*.md and issues/YYYY/MM/*.md under dir in one
// transaction. It refuses to run if the database already has content.
func Import(ctx context.Context, pool *pgxpool.Pool, dir string) (Result, error) {
	var result Result
	err := pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		hasContent, err := q.HasContent(ctx)
		if err != nil {
			return err
		}
		if hasContent {
			return errors.New("the database already has events or issues")
		}

		result.Events, err = importFiles(filepath.Join(dir, "events"), func(source, body string) error {
			var in api.EventInput
			if err := yaml.UnmarshalWithOptions([]byte(source), &in, yaml.Strict()); err != nil {
				return err
			}
			in.Body = body
			in.EndDate, in.TimeZone = in.Date, api.Central
			params, err := in.Params()
			if err != nil {
				return err
			}
			_, err = q.CreateEvent(ctx, params)
			return err
		})
		if err != nil {
			return err
		}

		result.Issues, err = importFiles(filepath.Join(dir, "issues"), func(source, body string) error {
			var in api.IssueInput
			if err := yaml.UnmarshalWithOptions([]byte(source), &in, yaml.Strict()); err != nil {
				return err
			}
			in.Body = body
			params, err := in.Params()
			if err != nil {
				return err
			}
			_, err = q.CreateIssue(ctx, params)
			return err
		})
		if err != nil {
			return err
		}
		if result == (Result{}) {
			return fmt.Errorf("no events or issues found in %s", dir)
		}
		return nil
	})
	return result, err
}

func importFiles(dir string, insert func(frontmatter, body string) error) (int, error) {
	paths, err := filepath.Glob(filepath.Join(dir, "*", "*", "*.md"))
	if err != nil {
		return 0, err
	}
	for _, path := range paths {
		data, err := os.ReadFile(path)
		if err != nil {
			return 0, err
		}
		content := strings.ReplaceAll(string(data), "\r\n", "\n")
		frontmatter, body, ok := strings.Cut(strings.TrimPrefix(content, "---\n"), "\n---")
		if !ok {
			return 0, fmt.Errorf("%s: no frontmatter", path)
		}
		if err := insert(frontmatter, body); err != nil {
			return 0, fmt.Errorf("%s: %w", path, err)
		}
	}
	return len(paths), nil
}
