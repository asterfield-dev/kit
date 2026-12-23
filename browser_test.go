// SPDX-License-Identifier: Apache-2.0

package kit_test

import (
	"context"
	"errors"
	"fmt"
	"html"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/evanw/esbuild/pkg/api"

	"github.com/asterfield-dev/kit"
	"github.com/asterfield-dev/kit/bundle"
	"github.com/asterfield-dev/kit/internal/chrome"
)

// TestBrowser bundles testdata/page.js and page.css with the plugin, as a site
// does, and lets the page use the kit in Chrome: for a person who takes
// motion, and for one who asked for less.
func TestBrowser(t *testing.T) {
	page := filepath.Join(t.TempDir(), "page.html")
	body := fmt.Sprintf(`<!doctype html><meta charset="utf-8"><title>kit</title><style>%s</style><body><script type="module">%s</script>`,
		bundled(t, "testdata/page.css"), strings.ReplaceAll(bundled(t, "testdata/page.js"), "</script", `<\/script`))
	if err := os.WriteFile(page, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	t.Run("motion", func(t *testing.T) {
		use(t, "file://"+page+"#motion", "--force-prefers-no-reduced-motion")
	})
	t.Run("reduced motion", func(t *testing.T) {
		use(t, "file://"+page+"#reduced", "--force-prefers-reduced-motion")
	})
}

// TestPlainFiles serves the files as they are: motion.js finds its dom.js
// beside it without a bundler.
func TestPlainFiles(t *testing.T) {
	mux := http.NewServeMux()
	mux.Handle("/kit/", http.StripPrefix("/kit/", http.FileServerFS(kit.Files())))
	mux.HandleFunc("/{$}", func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, `<!doctype html><link rel="stylesheet" href="/kit/tokens.css"><body><output id="said"></output><script type="module">
import { DUR } from "/kit/motion.js";
const said = document.querySelector("#said"), css = getComputedStyle(document.body).getPropertyValue("--dur-m");
said.append((parseFloat(css) === DUR.m || css === ".22s" ? "ok" : "FAIL") + " the script and the stylesheet agree: " + css + "\ndone\n");
</script>`)
	})
	srv := httptest.NewServer(mux)
	defer srv.Close()
	use(t, srv.URL)
}

func bundled(t *testing.T, entry string) string {
	t.Helper()
	r := api.Build(api.BuildOptions{
		EntryPoints: []string{entry},
		Bundle:      true,
		Format:      api.FormatESModule,
		Target:      api.ES2022,
		Charset:     api.CharsetUTF8,
		Outdir:      "out",
		Plugins:     []api.Plugin{bundle.Plugin()},
	})
	if len(r.Errors)+len(r.Warnings) > 0 || len(r.OutputFiles) != 1 {
		t.Fatalf("%s: errors %v, warnings %v, %d files", entry, r.Errors, r.Warnings, len(r.OutputFiles))
	}
	return string(r.OutputFiles[0].Contents)
}

// use opens a page in Chrome and reads what its script says of it. A page is
// done when its last line says so.
func use(t *testing.T, url string, flags ...string) {
	t.Helper()
	browser := chrome.Find()
	if browser == "" {
		t.Skip("no Chrome here; CHROME_PATH names one")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Minute)
	defer cancel()
	args := append([]string{"--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--user-data-dir=" + t.TempDir(),
		"--window-size=1000,900", "--virtual-time-budget=60000", "--dump-dom"}, flags...)
	out, err := exec.CommandContext(ctx, browser, append(args, url)...).Output()
	if err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			t.Fatalf("%v\n%s", err, exit.Stderr)
		}
		t.Fatal(err)
	}
	said := regexp.MustCompile(`(?s)<output id="said"[^>]*>(.*?)</output>`).FindSubmatch(out)
	if said == nil {
		t.Fatalf("the script did not start:\n%s", out)
	}
	text := html.UnescapeString(string(said[1]))
	if !strings.HasSuffix(text, "done\n") {
		t.Error("the script did not finish")
	}
	for line := range strings.Lines(strings.TrimSuffix(text, "done\n")) {
		if strings.HasPrefix(line, "ok ") {
			t.Log(strings.TrimSpace(line))
		} else {
			t.Error(strings.TrimSpace(line))
		}
	}
}
