// SPDX-License-Identifier: Apache-2.0

package kit_test

import (
	"io/fs"
	"regexp"
	"slices"
	"testing"

	"github.com/asterfield-dev/kit"
)

func read(t *testing.T, name string) string {
	t.Helper()
	b, err := fs.ReadFile(kit.Files(), name)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestFiles(t *testing.T) {
	names, err := fs.Glob(kit.Files(), "*")
	if err != nil || !slices.Equal(names, []string{"dom.js", "motion.js", "tokens.css"}) {
		t.Fatalf("the kit holds %v, %v", names, err)
	}
}

// TestTokensAgree: the steps of DUR and the spring are the same in the script
// and in the stylesheet, by name and by number, and neither has one more.
func TestTokensAgree(t *testing.T) {
	js, css := read(t, "motion.js"), read(t, "tokens.css")
	dur := regexp.MustCompile(`export const DUR = \{([^}]*)\}`).FindStringSubmatch(js)
	spring := regexp.MustCompile(`export const SPRING = "([^"]+)"`).FindStringSubmatch(js)
	if dur == nil || spring == nil {
		t.Fatal("no DUR or no SPRING in motion.js")
	}
	var want, have []string
	for _, m := range regexp.MustCompile(`(\w+): (\d+)`).FindAllStringSubmatch(dur[1], -1) {
		want = append(want, "--dur-"+m[1]+": "+m[2]+"ms")
	}
	want = append(want, "--spring: "+spring[1])
	for _, m := range regexp.MustCompile(`(--[\w-]+: [^;]+);`).FindAllStringSubmatch(css, -1) {
		have = append(have, m[1])
	}
	if len(want) != 5 || !slices.Equal(want, have) {
		t.Errorf("motion.js says %q\ntokens.css says %q", want, have)
	}
}
