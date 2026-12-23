// SPDX-License-Identifier: Apache-2.0

// Package kit is the motion kit of the Asterfield sites: how a block moves,
// a choice travels, a price rolls and a row unfolds, as plain JavaScript and
// CSS embedded in a Go module.
//
// A site takes the files into its bundle with the esbuild plugin of package
// bundle, and holds its own sources to the kit's rhythm with package kittest.
// This package has no dependency.
package kit

import (
	"embed"
	"io/fs"
)

//go:embed web
var web embed.FS

// Files returns the kit's files: motion.js, dom.js and tokens.css. They work
// as they are too, served side by side to a browser.
func Files() fs.FS {
	files, err := fs.Sub(web, "web")
	if err != nil {
		panic(err) // the name is a constant of this file
	}
	return files
}
