// SPDX-License-Identifier: Apache-2.0

// Package bundle gives the kit's files to esbuild.
package bundle

import (
	"fmt"
	"io/fs"
	"path"
	"strings"

	"github.com/evanw/esbuild/pkg/api"

	"github.com/asterfield-dev/kit"
)

const (
	scheme    = "kit:"
	namespace = "asterfield-kit"
)

// Plugin resolves kit:motion.js, kit:dom.js and kit:tokens.css from the files
// embedded in the module, in a JavaScript import and in a CSS @import alike.
func Plugin() api.Plugin {
	files := kit.Files()
	return api.Plugin{Name: namespace, Setup: func(b api.PluginBuild) {
		b.OnResolve(api.OnResolveOptions{Filter: "^" + scheme}, func(a api.OnResolveArgs) (api.OnResolveResult, error) {
			return resolve(files, strings.TrimPrefix(a.Path, scheme))
		})
		// One file of the kit imports another by its place beside it.
		b.OnResolve(api.OnResolveOptions{Filter: `^\.`, Namespace: namespace}, func(a api.OnResolveArgs) (api.OnResolveResult, error) {
			return resolve(files, path.Join(path.Dir(a.Importer), a.Path))
		})
		b.OnLoad(api.OnLoadOptions{Filter: ".*", Namespace: namespace}, func(a api.OnLoadArgs) (api.OnLoadResult, error) {
			body, err := fs.ReadFile(files, a.Path)
			if err != nil {
				return api.OnLoadResult{}, err
			}
			text, loader := string(body), api.LoaderJS
			if path.Ext(a.Path) == ".css" {
				loader = api.LoaderCSS
			}
			return api.OnLoadResult{Contents: &text, Loader: loader}, nil
		})
	}}
}

func resolve(files fs.FS, name string) (api.OnResolveResult, error) {
	if _, err := fs.Stat(files, name); err != nil {
		have, _ := fs.Glob(files, "*")
		return api.OnResolveResult{}, fmt.Errorf("the kit has no %q, only %s", name, strings.Join(have, ", "))
	}
	return api.OnResolveResult{Path: name, Namespace: namespace}, nil
}
