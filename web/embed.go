// Package web embeds the built frontend.
package web

import (
	"embed"
	"io/fs"
)

// dist/.gitkeep is committed so this compiles before the frontend is built.
//
//go:embed all:dist
var files embed.FS

// Dist returns the contents of dist.
func Dist() fs.FS {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		panic(err)
	}
	return dist
}
