// SPDX-License-Identifier: Apache-2.0

// Package kittest holds a site's own sources to the rhythm of the kit: four
// durations and four curves, and nothing moves by any other. A site calls it
// from a test of its own:
//
//	func TestMotion(t *testing.T) {
//		kittest.Tokens(t, "app/app.css")
//		kittest.Styles(t, "app/app.css")
//		kittest.Scripts(t, "app/src/*.js")
//	}
//
// It reads the text and not the program, line by line in a script: it finds
// a number written where a step belongs, not one that is counted.
package kittest

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/asterfield-dev/kit"
)

var (
	comment = regexp.MustCompile(`(?s)/\*.*?\*/`)
	token   = regexp.MustCompile(`(--dur-[\w-]+|--spring)\s*:\s*([^;}]+)`)
	taken   = regexp.MustCompile(`@import\s+(?:url\(\s*)?["']?kit:tokens\.css["']?`)
	moves   = regexp.MustCompile(`(?:transition|animation)[\w-]*\s*:[^;{}]*`)
	seconds = regexp.MustCompile(`(?i)(?:^|[^\w.-])[-+]?\.?\d[\d.]*m?s\b`)

	number  = regexp.MustCompile(`\b(?:duration|dur)\b["']?\s*[:=]\s*(?:\w+\.dur\s*\|\|\s*)?\d`)
	dataDur = regexp.MustCompile(`data\.?(?:set\.)?dur\s*\|\|\s*\d|"data-dur":\s*\d`)
)

// Tokens fails the test unless the stylesheet has the kit's tokens: it imports
// kit:tokens.css, or declares every one of them with the kit's value.
func Tokens(t testing.TB, stylesheet string) {
	t.Helper()
	css, err := os.ReadFile(stylesheet)
	if err != nil {
		t.Fatal(err)
	}
	report(t, stylesheet, lacks(string(css)))
}

// Styles fails the test for every transition and animation in the stylesheets
// that names a duration or a curve of its own and not a token, and for every
// token declared with a value that is not the kit's. A pattern is one of
// [filepath.Glob]; one that finds nothing fails the test too.
func Styles(t testing.TB, patterns ...string) {
	t.Helper()
	each(t, patterns, strayStyles)
}

// Scripts does the same for JavaScript: a duration is a step of DUR (or LOOP
// and WAVE, for what repeats), and a curve is one of the kit's four.
func Scripts(t testing.TB, patterns ...string) {
	t.Helper()
	each(t, patterns, strayScripts)
}

func each(t testing.TB, patterns []string, check func(string) []string) {
	t.Helper()
	for _, pattern := range patterns {
		files, err := filepath.Glob(pattern)
		if err != nil {
			t.Fatalf("%s: %v", pattern, err)
		}
		if len(files) == 0 {
			t.Fatalf("no file is %s", pattern)
		}
		for _, f := range files {
			src, err := os.ReadFile(f)
			if err != nil {
				t.Fatal(err)
			}
			report(t, f, check(string(src)))
		}
	}
}

func report(t testing.TB, file string, faults []string) {
	t.Helper()
	for _, fault := range faults {
		t.Errorf("%s:%s", file, fault)
	}
}

// tokens gives the kit's tokens by name.
func tokens() map[string]string {
	css, err := fs.ReadFile(kit.Files(), "tokens.css")
	if err != nil {
		panic(err) // embedded
	}
	all := map[string]string{}
	for _, m := range token.FindAllStringSubmatch(string(css), -1) {
		all[m[1]] = tight(m[2])
	}
	return all
}

// tight takes the spaces out: they say nothing in the value of a token.
func tight(s string) string { return strings.Join(strings.Fields(s), "") }

// plain blanks the comments and keeps the lines, so a fault is named by its own.
func plain(css string) string {
	return comment.ReplaceAllStringFunc(css, func(c string) string { return " " + strings.Repeat("\n", strings.Count(c, "\n")) })
}

func line(src string, at int) int { return strings.Count(src[:at], "\n") + 1 }

func lacks(css string) []string {
	css = plain(css)
	if taken.MatchString(css) {
		return nil
	}
	has := map[string]bool{}
	for _, m := range token.FindAllStringSubmatch(css, -1) {
		has[m[1]+tight(m[2])] = true
	}
	var faults []string
	for _, name := range []string{"--dur-xs", "--dur-s", "--dur-m", "--dur-l", "--spring"} {
		if v := tokens()[name]; !has[name+v] {
			faults = append(faults, fmt.Sprintf(" no %s: %s, and no @import of kit:tokens.css", name, v))
		}
	}
	return faults
}

func strayStyles(css string) []string {
	css = plain(css)
	var faults []string
	for _, at := range moves.FindAllStringIndex(css, -1) {
		if rule := css[at[0]:at[1]]; seconds.MatchString(rule) || strings.Contains(rule, "cubic-bezier") {
			faults = append(faults, fmt.Sprintf("%d: %q should use the --dur-* and --spring tokens", line(css, at[0]), strings.Join(strings.Fields(rule), " ")))
		}
	}
	kits := tokens()
	for _, at := range token.FindAllStringSubmatchIndex(css, -1) {
		if name, v := css[at[2]:at[3]], css[at[4]:at[5]]; kits[name] != tight(v) {
			faults = append(faults, fmt.Sprintf("%d: %s: %s is not a token of the kit", line(css, at[0]), name, strings.TrimSpace(v)))
		}
	}
	return faults
}

func strayScripts(js string) []string {
	var faults []string
	n := 0
	for l := range strings.Lines(js) {
		n++
		if number.MatchString(l) || dataDur.MatchString(l) {
			faults = append(faults, fmt.Sprintf("%d: a duration that is not a step of DUR: %s", n, strings.TrimSpace(l)))
		}
		if strings.Contains(l, "cubic-bezier") {
			faults = append(faults, fmt.Sprintf("%d: a curve of its own; use EASE, OUT, SPRING or SNAP", n))
		}
	}
	return faults
}
