<h1 align="center">kit</h1>

<p align="center"><strong>One motion kit for the Asterfield sites.</strong><br/>How a block moves, a choice travels, a price rolls and a row unfolds: plain JavaScript and CSS, embedded in a Go module.</p>

<p align="center">
  <a href="docs/versioning.md"><img src="https://img.shields.io/badge/version-v0.1.0--alpha.1-134FFB?style=for-the-badge&labelColor=0f172a" alt="version"></a>
  <a href="go.mod"><img src="https://img.shields.io/badge/go-1.27-00ADD8?style=for-the-badge&logo=go&logoColor=white&labelColor=0f172a" alt="go version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-334155?style=for-the-badge&labelColor=0f172a" alt="license"></a>
</p>

<p align="center">
  <a href="#why">Why</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#exports">Exports</a> ·
  <a href="#snap">Snap</a> ·
  <a href="#the-rules-of-motion">Rules</a> ·
  <a href="#what-belongs-here">Boundaries</a> ·
  <a href="#docs">Docs</a>
</p>

---

## Why

framy and ranky move alike because ranky's motion was copied from framy's by
hand. The two copies then changed apart: one learned to leave alone what is far
from the screen, the other to keep the look of a block that leaves. This module
is the one copy, with an option where the sites differ.

There is no Node here. A site bundles its page with esbuild as a Go library,
and the kit comes to it as a Go dependency.

## Quick Start

The builder of the site takes the plugin:

```go
import (
	"github.com/evanw/esbuild/pkg/api"

	"github.com/asterfield-dev/kit/bundle"
)

r := api.Build(api.BuildOptions{
	EntryPoints: []string{"app/src/main.js", "app/app.css"},
	Bundle:      true,
	Format:      api.FormatESModule,
	Outdir:      "dist",
	Plugins:     []api.Plugin{bundle.Plugin()},
})
```

Its sources import the files by name:

```js
import { $, h } from "kit:dom.js";
import { anim, DUR, OUT, placeSegs, snap } from "kit:motion.js";

const settle = snap($("#list"), {
  enter: (el) => anim(el, [{ opacity: 0 }, { opacity: 1 }], { fill: "backwards" }),
  leave: (el) => anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.xs, easing: OUT, fill: "forwards" }),
});
draw();
placeSegs();
settle();
```

```css
@import "kit:tokens.css";

@media (prefers-reduced-motion: no-preference) {
  .row {transition: background-color var(--dur-xs);}
}
```

A test holds the site's own sources to the same rhythm:

```go
func TestMotion(t *testing.T) {
	kittest.Tokens(t, "app/app.css")
	kittest.Styles(t, "app/app.css")
	kittest.Scripts(t, "app/src/*.js")
}
```

`kit.Files()` gives the same files as an `fs.FS`. Served side by side they work
in a browser without a bundler.

## Exports

`kit:motion.js`:

| Export | What it is |
|:--|:--|
| `DUR` | The four durations, in ms: `xs` 100, `s` 170, `m` 220, `l` 300 |
| `LOOP`, `WAVE` | The period of a motion that repeats, 900 ms, and twice that |
| `EASE`, `OUT`, `SPRING`, `SNAP` | The four curves: coming in and moving, leaving, a thing with weight, the characters of a price |
| `motion()` | Whether anything may move: false for whoever asked for less motion |
| `anim(el, keyframes, options)` | `el.animate` with `DUR.s` and `EASE`, or `null` when nothing may move |
| `rise(els, { x, y, step, delay, dur, ease })` | Things come in one after another, from 8 px below unless said |
| `spin(el, from, to, options)` | An arrow turns, in degrees |
| `fadeIn(el, options)` | One thing comes in |
| `grow(els, { delay, dur, step, most })` | The bars of a table grow, each the `::after` of its element: `step` later than the one before, and none later than `most` |
| `close(rect)` | Whether a box is on the screen or within half a screen of it |
| `onScreen(els)` | Those of the elements that are on the screen |
| `placeSeg(group, animate, force)` | Puts the block of one choice on the option chosen |
| `placeSegs(root, animate)` | The same for every `data-seg` in the root, and they travel, unless `animate(group)` says no |
| `fitSegs(groups)` | Stacks a row of radios that is too long for one line, and gives back the groups that changed |
| `opt({ key, v, on, pick, cls, title, disabled }, ...kids)` | An option of a radio group. The arrows, Home and End choose, the other way round in a right-to-left line |
| `leadSeg(key)` | The group that was pressed: its block goes first, the others a beat later |
| `snap(root, options)` | What stays moves to its new place, what is new comes in, what is gone leaves. See [Snap](#snap) |
| `morph(root, mutate, options)` | `snap` around one change |
| `carry(root, things, { dur, ease })` | A name goes from one page to the next, where it has another look. See [Carry](#carry) |
| `land()` | Ends what `carry` has on its way, at once |
| `follow(host)` | The children of a column glide when one above them grows |
| `ticker(box, oldText, dir)` | A name that changed rolls |
| `roll(el, text, dir)` | A price is an odometer: only the characters that changed roll |
| `fly(src, rect, target, { stays })` | A mark flies to where it is kept. The mark there is hidden until then, or `stays` in sight |

`kit:dom.js` has `$` and `$$` to find elements, and `h(tag, attributes,
...children)` to make one. `kit:tokens.css` has `--dur-xs`, `--dur-s`,
`--dur-m`, `--dur-l` and `--spring` on `:root`.

A choice is any element with `data-seg`, whose value is its name on the page.
The chosen option is a direct child of it that says so by `aria-checked`,
`aria-current="page"`, `aria-pressed` or `aria-selected`. On the group,
`data-dur` sets how long the block travels (never over `DUR.m`), `data-ease` by
what curve, and `data-arrows="own"` leaves the arrows to the page.

The kit draws the block as `.ind` with a copy of the group, `.mirror`, inside.
The page's stylesheet gives them their colours and these places:

```css
[data-seg] {position: relative; isolation: isolate;}
.ind, .ind > .mirror {position: absolute; left: 0; top: 0; margin: 0; max-width: none; transform-origin: 0 0;}
.ind {z-index: 3; background: var(--ink); pointer-events: none; overflow: hidden;}
.mirror > * {background: transparent !important; color: var(--field) !important;}
```

## Snap

`snap` is called before the page is drawn again and gives back a function to
call after. `fin()` moves everything. `fin(true)` only reads the new places and
gives back the writes, so that several of them share one layout.

| Option | What it does |
|:--|:--|
| `key` | The attribute a thing is known by between two draws, `data-k` unless said |
| `dur`, `ease` | Of the moves, `DUR.m` and `EASE` unless said |
| `enter(el, i, wait)` | A new thing comes in |
| `leave(el)` | A gone one leaves: it is put back where it was until the animation this returns ends |
| `behind` | What leaves lies under the blocks that move, not over them |
| `after` | How many ms the moves wait while something leaves |
| `rel` | The root moves by an animation of its own: only what moves inside it is moved |
| `box`, `keep` | Which things scale when their size changes, and what in them keeps its shape |
| `near` | `true`: what was or is farther than half a screen from the screen does not move. `"ends"`: what is near at either end of its way does, so the lines of a list keep their order as they go |
| `kept` | The page keeps its elements and may put back one it took out: what is seen to leave is a copy, and an element still on its way from the last change goes on from where it is |
| `under(el)` | Which things unfold under the row before them. See below |

The root is positioned (`position: relative`) and has no border, and the page
has `box-sizing: border-box`: what leaves lies in the root by its corner, in
the size it had.

A thing that `under` names neither fades nor grows. When it is new, it stands
at its place at once, and the blocks after it, on their way down from their old
places, uncover it like a curtain. When it is gone, it stays where it was,
opaque, under everything that moves, until the blocks after it have travelled up
over it. When another row folds in the same change and moves the row it belongs
to, it goes along with that row.

The curtain is the blocks themselves, so the stylesheet of the page has a part
in it:

- The blocks that move have an opaque ground, and so have the gaps between
  them. Through a gap one sees what is under it.
- The thing itself and what is in it have no `z-index`, or they would be over
  the curtain.
- What comes after the thing has a key, or it jumps while the rest travels.
- Under the last block there is no curtain. A thing taller than all the blocks
  after it is seen there at once.

## Carry

`snap` moves an element. `carry` is for a thing that is on one page and on the
next one, there in another size and another look: the name in a row and the
heading of the page the row opens. Letters that are scaled look bad, so two
copies go the same way, each in its own size: the old look fades out and the new
one in. The thing itself is not seen until they land.

It is called as `snap` is, before the page is drawn again, and gives back the
same `fin`. The writes give back how many things go.

```js
const fin = carry(root, () => [["name", $("h1, .row.pressed b")]]);
draw();
const go = fin(true)();
```

`things` says what goes, `[[name, element], ...]`. It is asked before the change
and after it, and what has a box on the screen both times under the same name
goes. The duration is `DUR.m` and the curve `EASE` unless said.

- The copies lie in the root, which is positioned, outside what the page draws
  anew in it, so the page can come in by a motion of its own. With anything on
  its way it is better to wait a little, or the names pass over its words.
- A copy stands in wrappers with the classes of its old parents. A rule of the
  stylesheet that asks for the tag or the id of a parent does not reach it.
- A copy has `data-carry`, `"old"` or `"new"`. A name that had a ground of its
  own leaves it behind, and may need another colour on its way.
- The next `carry` ends the one before it. A page that changes in another way
  meanwhile calls `land()`.

## The Rules Of Motion

- Only `transform` and `opacity` move, through the Web Animations API. The
  browser composites them, and the layout is computed once per change.
- There are four durations and four curves, and no other number. What repeats
  has `LOOP` or `WAVE`.
- With "reduce motion" asked for, nothing moves: every function that moves
  something does nothing, and the page is at once as it would be at the end.
- Under the pointer only colours change, in `--dur-xs`.
- What is only for the eye, a copy or a thing that leaves, is `aria-hidden` and
  `inert`, and has no `id` and no key.

## What Belongs Here

| Here | In the site |
|:--|:--|
| durations, curves and their tokens | colours, fonts, sizes, every rule of a stylesheet |
| how a thing moves, comes in and leaves | what moves on which change of the state |
| the block of a choice and its keyboard | what the options are and what they do |
| `$`, `$$` and `h` | icons, focus across a redraw, layout, views |
| the check that a site has no number of its own | the site's tests of its own pages |

A thing moves here when a second site needs it. If two sites want it to behave
differently, it is an option whose default is what the first one had.

## Docs

| Document | Purpose |
|:--|:--|
| [Versioning](docs/versioning.md) | Pre-release and stable version line |
| [Release process](docs/releases.md) | Changelog, GitHub Release, verification |
| [Changelog](CHANGELOG.md) | What each release changed |

---

<p align="center">
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="LICENSE">Apache-2.0</a> ·
  <a href="NOTICE">NOTICE</a>
</p>

<p align="center">
  kit is open source software by Asterfield.<br/>
  Copyright 2026 Asterfield.
</p>
