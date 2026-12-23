// SPDX-License-Identifier: Apache-2.0

package bundle_test

import (
	"io/fs"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/evanw/esbuild/pkg/api"

	"github.com/asterfield-dev/kit"
	"github.com/asterfield-dev/kit/bundle"
)

// What a site may import. A name that leaves one of these lists breaks a site.
var exports = map[string][]string{
	"motion.js": {
		"DUR", "EASE", "LOOP", "OUT", "SNAP", "SPRING", "WAVE",
		"anim", "carry", "close", "fadeIn", "fitSegs", "fly", "follow", "grow", "land", "leadSeg", "morph", "motion", "onScreen",
		"opt", "placeSeg", "placeSegs", "rise", "roll", "snap", "spin", "ticker",
	},
	"dom.js": {"$", "$$", "h"},
}

func build(entry string, loader api.Loader) api.BuildResult {
	return api.Build(api.BuildOptions{
		Stdin:   &api.StdinOptions{Contents: entry, Loader: loader},
		Bundle:  true,
		Format:  api.FormatESModule,
		Target:  api.ES2022,
		Charset: api.CharsetUTF8,
		Plugins: []api.Plugin{bundle.Plugin()},
	})
}

func text(t *testing.T, r api.BuildResult) string {
	t.Helper()
	if len(r.Errors)+len(r.Warnings) > 0 || len(r.OutputFiles) != 1 {
		t.Fatalf("errors %v, warnings %v, %d files", r.Errors, r.Warnings, len(r.OutputFiles))
	}
	return string(r.OutputFiles[0].Contents)
}

func TestExports(t *testing.T) {
	for file, want := range exports {
		src, err := fs.ReadFile(kit.Files(), file)
		if err != nil {
			t.Fatal(err)
		}
		var have []string
		for _, m := range regexp.MustCompile(`(?m)^export (?:const|function) ([\w$]+)`).FindAllStringSubmatch(string(src), -1) {
			have = append(have, m[1])
		}
		slices.Sort(have)
		if !slices.Equal(have, want) {
			t.Errorf("%s exports\n%q, want\n%q", file, have, want)
		}
	}
}

func TestScript(t *testing.T) {
	var entry strings.Builder
	for file, names := range exports {
		entry.WriteString("import {" + strings.Join(names, ", ") + `} from "kit:` + file + "\";\nconsole.log(" + strings.Join(names, ", ") + ");\n")
	}
	js := text(t, build(entry.String(), api.LoaderJS))
	if regexp.MustCompile(`(?m)^import\b`).MatchString(js) {
		t.Error("an import is left in the bundle")
	}
	// The page's kit:dom.js and the ./dom.js of motion.js are one module.
	if n := strings.Count(js, "function h("); n != 1 {
		t.Errorf("h is in the bundle %d times", n)
	}
}

func TestStylesheet(t *testing.T) {
	for _, entry := range []string{`@import "kit:tokens.css"; .a {color: red}`, `@import url("kit:tokens.css"); .a {color: red}`} {
		css := text(t, build(entry, api.LoaderCSS))
		if !strings.Contains(css, "--dur-m: 220ms") || !strings.Contains(css, "color: red") || strings.Contains(css, "@import") {
			t.Errorf("%s gives\n%s", entry, css)
		}
	}
}

func TestUnknownFile(t *testing.T) {
	r := build(`import "kit:nothing.js";`, api.LoaderJS)
	if len(r.Errors) != 1 || !strings.Contains(r.Errors[0].Text, "motion.js") {
		t.Errorf("want one error that names what there is, got %v", r.Errors)
	}
}
