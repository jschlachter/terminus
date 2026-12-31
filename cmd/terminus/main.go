// Command terminus runs the Terminus team calendar and issue tracker.
package main

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/jschlachter/terminus/internal/api"
	"github.com/jschlachter/terminus/internal/auth"
	"github.com/jschlachter/terminus/internal/db"
	"github.com/jschlachter/terminus/internal/importer"
	"github.com/jschlachter/terminus/web"
)

const usage = `usage:
  terminus [serve]                     run the server
  terminus import <dir>                import Markdown events and issues into an empty database
  terminus reset-password <username>   give a user a temporary password, and sign them out everywhere
  terminus openapi                     print the OpenAPI document`

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "terminus:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	switch {
	case len(args) == 0, len(args) == 1 && args[0] == "serve":
		return serve(ctx)
	case len(args) == 2 && args[0] == "import":
		return importContent(ctx, args[1])
	case len(args) == 2 && args[0] == "reset-password":
		return resetPassword(ctx, args[1])
	case len(args) == 1 && args[0] == "openapi":
		doc, err := api.OpenAPI()
		if err != nil {
			return err
		}
		fmt.Println(string(doc))
		return nil
	default:
		return errors.New(usage)
	}
}

func openDatabase(ctx context.Context) (*pgxpool.Pool, error) {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return nil, errors.New("DATABASE_URL is not set")
	}
	return db.Open(ctx, url)
}

func serve(ctx context.Context) error {
	pool, err := openDatabase(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()

	server := &http.Server{
		Addr:              ":" + cmp.Or(os.Getenv("PORT"), "4321"),
		Handler:           api.New(pool, web.Dist(), os.Getenv("SIGNUP_CODE")),
		ReadHeaderTimeout: 10 * time.Second,
	}
	failed := make(chan error, 1)
	go func() { failed <- server.ListenAndServe() }()
	slog.Info("listening", "addr", server.Addr)

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return server.Shutdown(shutdownCtx)
}

func importContent(ctx context.Context, dir string) error {
	pool, err := openDatabase(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()
	result, err := importer.Import(ctx, pool, dir)
	if err != nil {
		return err
	}
	fmt.Printf("imported %d events and %d issues\n", result.Events, result.Issues)
	return nil
}

func resetPassword(ctx context.Context, username string) error {
	pool, err := openDatabase(ctx)
	if err != nil {
		return err
	}
	defer pool.Close()
	password, err := auth.ResetPassword(ctx, pool, username)
	if err != nil {
		return err
	}
	fmt.Println("temporary password:", password)
	return nil
}
