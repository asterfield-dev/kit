// SPDX-License-Identifier: Apache-2.0

// Package chrome finds a browser for the tests that open a page.
package chrome

import (
	"os"
	"os/exec"
	"path/filepath"
)

// Find returns the browser of $CHROME_PATH, else the machine's own or
// one that Playwright downloaded.
func Find() string {
	if p := os.Getenv("CHROME_PATH"); p != "" {
		return p
	}
	for _, n := range []string{"google-chrome", "google-chrome-stable", "chromium", "chromium-browser"} {
		if p, err := exec.LookPath(n); err == nil {
			return p
		}
	}
	home, _ := os.UserHomeDir()
	for _, pattern := range []string{
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		home + "/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell",
		home + "/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell",
	} {
		if found, _ := filepath.Glob(pattern); len(found) > 0 {
			return found[len(found)-1]
		}
	}
	return ""
}
