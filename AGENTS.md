# AGENTS.md

Keep kit small: the motion of the family's sites, and nothing about one site.

## Project Shape

- One Go module, `github.com/asterfield-dev/kit`.
  - `web/`: the kit itself. `motion.js`, `dom.js`, `tokens.css`: plain files
    without a build step. `motion.js` imports `./dom.js`, which works in a
    browser as it is and through the plugin.
  - package `kit`: embeds `web/` and gives it as an `fs.FS`. Standard library
    only.
  - package `bundle`: the esbuild plugin. esbuild is the module's one
    dependency, at the version the sites have.
  - package `kittest`: what a site calls from its own tests.
  - `internal/chrome`: finds a browser for the tests.
- No Node, no framework, no JavaScript package.
- Consumers: framy and ranky. Neither has moved to it yet.

## Boundaries

- How a thing moves belongs here. What moves on which change of a page belongs
  in the site, and so does every colour, size and font.
- A thing moves here when a second site needs it. Where two sites want it to
  behave differently, it is an option, and its default is what the first one
  had: a site that bumps the kit must not start to move another way.
- An export that only one site uses stays (`roll`, `ticker`, `follow` are
  framy's, `grow`, `close`, `onScreen`, `carry`, `land` ranky's): the site would
  keep a copy of the rest for it.

## Motion

- Only `transform` and `opacity` are animated, through the Web Animations API.
  Anything else in a set of keyframes takes the whole animation off the
  compositor. The one exception is `transform-origin` of a box that scales
  (`box` of `snap`).
- Four durations and four curves. A new number is a change of the family's
  rhythm, not of a function: `DUR` of `motion.js` and `tokens.css` together,
  and `TestTokensAgree` holds them.
- Reads come before writes. `snap`, `follow` and the block of a choice measure
  everything first and give back the writes, so many of them share one layout.
  Do not read a box in the part that writes.
- With reduced motion every function that moves something returns early and
  leaves nothing in the page. `testdata/page.js` runs the same scenes that way.
- A copy for the eye has no `id` and no key (`nameless`), is `aria-hidden` and
  `inert`.
- `carry` puts its copies into the root, never into what the page draws anew, and
  the real element is only hidden by an animation: whatever ends it, `land`, a
  next `carry` or the end of the way, takes the copies and that animation away
  together. Nothing of it is written into the element.
- `under` of `snap` is a matter of what is painted over what. What folds is the
  first child of the root and moves by an animation of its own, so it is a
  layer over the page that stands and under every block after it that moves.
  That is why in such a change a block that stays where it is still gets an
  animation, by nothing. There is no `z-index` in it: a negative one would put
  what folds behind the ground of any container between the root and the rows.

## Verification

```sh
go test -race ./...
go vet ./...
gofmt -l .
```

`browser_test.go` bundles `testdata/page.js` with the plugin and opens it in
Chrome twice, with motion and with reduced motion. The page writes a line for
each check, and a line that begins with `FAIL` fails the test. No clock runs
there: a scene stops all animations at the moment it looks at (`at(ms)`) and
ends them by hand (`end()`). What is painted on top is asked by
`elementFromPoint`. Without a Chrome these tests skip; `CHROME_PATH` names one.

A change in `web/` is seen by a person before a release, on both sites.

## Versioning

- Work on `dev`. Pre-releases (`-alpha.N`, `-beta.N`, `-rc.N`) are tagged on
  `dev`; stable versions are tagged on `main`, on the merge commit from `dev`.
- SemVer per `docs/versioning.md`. The line starts at `v0.1.0-alpha.1`.
- Push, tag and release only when asked.
- The first part of `docs/versioning.md` and of `docs/releases.md` is the same
  text in every repository of the family. Do not edit it here alone.

## Conventions

- Code, docs and commits are in English. Plain words, short sentences, no em
  dashes in what is written here.
- Every `.go`, `.js`, `.css` and YAML file and `go.mod` starts with
  `SPDX-License-Identifier: Apache-2.0`. Preserve `LICENSE` and `NOTICE`.
- A comment says what the code cannot: why, or what breaks without it.
