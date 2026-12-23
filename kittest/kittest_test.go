// SPDX-License-Identifier: Apache-2.0

package kittest

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestStrayStyles(t *testing.T) {
	for css, want := range map[string]int{
		".a {transition: color var(--dur-xs), transform var(--dur-m) var(--spring);}":     0,
		"@media (prefers-reduced-motion: no-preference) {.a {transition: opacity 0.1s;}}": 1,
		".a {transition: color .2s}":                                          1,
		".a {animation: turn 900ms linear infinite;}":                         1,
		".a {transition: transform var(--dur-m) cubic-bezier(.2,.8,.2,1);}":   1,
		".a {transition-duration: 200ms; animation-delay: -10ms}":             2,
		".a {transition:\n  color var(--dur-xs),\n  opacity 120ms;}":          1,
		".a {transition: color var(--dur-xs, 100ms);}":                        1,
		".a {transition: transform calc(var(--dur-xs) + 20ms);}":              1,
		".a {animation: fade-2s var(--dur-s);}":                               0,
		"/* the transition: takes 200ms */ .a {color: red}":                   0,
		":root {--dur-xs: 100ms; --spring: cubic-bezier(.28, 1.12, .42, 1);}": 0,
		":root {--dur-xs: 120ms}":                                             1,
		":root {--dur-xxl: 900ms}":                                            1,
		".a {width: 20px; content: \"3s\"}":                                   0,
	} {
		if got := strayStyles(css); len(got) != want {
			t.Errorf("%s\nwant %d faults, got %q", css, want, got)
		}
	}
	if got := strayStyles("/* one\ntwo */\n.a {\n  transition: color 1s;}"); len(got) != 1 || !strings.HasPrefix(got[0], "4:") {
		t.Errorf("the fault is on line 4, got %q", got)
	}
}

func TestStrayScripts(t *testing.T) {
	for js, want := range map[string]int{
		`anim(el, kf, { duration: DUR.s, delay: 16 })`:                   0,
		`anim(el, kf, { duration: 170 })`:                                1,
		`rise(els, { y: 5, dur: 200 })`:                                  1,
		`const dur = 300;`:                                               1,
		`{ duration: o.dur || 220 }`:                                     1,
		`{ duration: o.dur || DUR.m }`:                                   0,
		`Math.min(+(g.dataset.dur || 170), DUR.m)`:                       1,
		`h("div", { "data-seg": "a", "data-dur": 300 })`:                 1,
		`h("div", { "data-seg": "a", "data-dur": DUR.l })`:               0,
		`el.animate(kf, { easing: "cubic-bezier(.2,.8,.2,1)" })`:         1,
		"el.animate(kf, { duration: LOOP, iterations: 1 / 0 });\nplay()": 0,
	} {
		if got := strayScripts(js); len(got) != want {
			t.Errorf("%s\nwant %d faults, got %q", js, want, got)
		}
	}
}

func TestLacks(t *testing.T) {
	for css, want := range map[string]int{
		`@import "kit:tokens.css"; .a {color: red}`: 0,
		`@import url(kit:tokens.css);`:              0,
		`/* @import "kit:tokens.css"; */`:           5,
		`:root {--dur-xs: 100ms; --dur-s: 170ms; --dur-m: 220ms; --dur-l: 300ms; --spring: cubic-bezier(.28,1.12,.42,1);}`: 0,
		`:root {--dur-xs: 100ms; --dur-s: 180ms; --dur-m: 220ms; --dur-l: 300ms; --spring: cubic-bezier(.28,1.12,.42,1);}`: 1,
		`:root {--dur-xs: 100ms; --dur-s: 170ms; --dur-m: 220ms;}`:                                                         2,
	} {
		if got := lacks(css); len(got) != want {
			t.Errorf("%s\nwant %d faults, got %q", css, want, got)
		}
	}
}

// recorder is a test that writes down what it is told and stops where a real one would.
type recorder struct {
	testing.TB
	said []string
}

func (r *recorder) Helper() {}
func (r *recorder) Errorf(format string, args ...any) {
	r.said = append(r.said, fmt.Sprintf(format, args...))
}
func (r *recorder) Fatalf(format string, args ...any) {
	r.Errorf(format, args...)
	runtime.Goexit()
}
func (r *recorder) Fatal(args ...any) { r.Fatalf("%s", fmt.Sprint(args...)) }

func told(run func(testing.TB)) []string {
	r := &recorder{}
	done := make(chan struct{})
	go func() { defer close(done); run(r) }()
	<-done
	return r.said
}

func TestFilesOfASite(t *testing.T) {
	dir := t.TempDir()
	for name, body := range map[string]string{
		"app.css":  "@import \"kit:tokens.css\";\n.a {transition: color var(--dur-xs);}",
		"bad.css":  ".a {}\n.b {transition: color 3s;}",
		"main.js":  "anim(el, kf, { duration: DUR.s });",
		"stray.js": "\n\nanim(el, kf, { duration: 5 });",
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	at := func(name string) string { return filepath.Join(dir, name) }
	for _, c := range []struct {
		name string
		run  func(testing.TB)
		want string
	}{
		{"tokens there", func(t testing.TB) { Tokens(t, at("app.css")) }, ""},
		{"tokens not there", func(t testing.TB) { Tokens(t, at("bad.css")) }, "bad.css: no --dur-xs"},
		{"no stylesheet", func(t testing.TB) { Tokens(t, at("none.css")) }, "none.css"},
		{"styles", func(t testing.TB) { Styles(t, at("*.css")) }, "bad.css:2:"},
		{"scripts", func(t testing.TB) { Scripts(t, at("main.js"), at("stray.js")) }, "stray.js:3:"},
		{"nothing found", func(t testing.TB) { Scripts(t, at("*.ts")) }, "no file is"},
	} {
		said := strings.Join(told(c.run), "\n")
		if (c.want == "") != (said == "") || !strings.Contains(said, c.want) {
			t.Errorf("%s: want %q, got %q", c.name, c.want, said)
		}
	}
}
