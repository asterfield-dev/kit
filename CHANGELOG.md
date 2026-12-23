# Changelog

All notable kit changes are documented here.

The `## <tag>` section of this file *is* the GitHub Release body: the release
workflow copies it verbatim and refuses a tag that has no section. Write it
for whoever has to decide whether to upgrade.

See [`docs/versioning.md`](docs/versioning.md) for what the numbers mean and
[`docs/releases.md`](docs/releases.md) for how a release is published.

## Unreleased

## v0.1.0-alpha.1 - 2026-12-23

The first version: the motion kit that framy and
ranky carried as two copies made by hand, as one Go module.

### Added

- **`kit:motion.js`**, everything either copy had: the four durations and four
  curves, `anim`, `rise`, `spin`, `fadeIn`, `grow`, the travelling block of a
  choice with the arrows of a radio group, `snap` and `morph`, `follow`,
  `ticker`, `roll` and `fly`. Where the two copies differ there is an option,
  and the default is what framy does.
  - `snap` and `morph`: `key` names the attribute a thing is known by
    (`data-k`), and `near` leaves alone what is far from the screen. A site
    that moves from ranky's copy passes `key: "data-m", near: true`.
  - `fly`: `stays` keeps the target in sight. ranky passes `stays: true`.
- **`under`, an option of `snap`**, for a row that unfolds. What unfolds stands
  at its place at once and is uncovered by the blocks that travel down; what
  folds stays opaque under the blocks that travel up over it. The page's
  stylesheet has a part in it: README, Snap.
- **`kept`, an option of `snap`**, for a page that keeps its elements from draw
  to draw. What is seen to leave is a copy, so the element can be put back, and
  an element still on its way goes on from where it is on the screen.
- **`behind`, an option of `snap`**: what leaves lies under the blocks that move
  into its place, where without it it lies over them.
- **`near: "ends"`** for `snap`: what comes from far, or goes far, travels too,
  where `near: true` lets it fade in at its place while others pass over it.
- **`carry` and `land`**: a name goes from one page to the next, where it stands
  in another size and another look: as two copies on one way, the old fading out
  and the new in, with nothing scaled. ranky's: from a row to the page it opens.
- `placeSegs` takes a second argument that says which blocks travel, and `grow`
  takes `dur`, `step` and `most`. Without them both do what framy's do.
- The block of a choice that was taken off the page and put back follows the
  width of its group again.
- **`kit:dom.js`**: `$`, `$$` and `h`.
- **`kit:tokens.css`**: `--dur-xs`, `--dur-s`, `--dur-m`, `--dur-l` and
  `--spring`, the same numbers as in the script.
- **Package `kit`**: `Files()` gives the three files as an `fs.FS`. No
  dependency.
- **Package `bundle`**: `Plugin()` gives them to esbuild by those names, for a
  JavaScript import and a CSS `@import` alike.
- **Package `kittest`**: `Tokens`, `Styles` and `Scripts` fail a site's test
  for a duration or a curve that is not the kit's.

### Changed

What a site will see that replaces its copy:

- **framy**: a move that does not scale no longer has `transform-origin` in its
  keyframes. It looks the same, and the browser can composite it.
- **framy**: a block that leaves, and the copy of the labels under the block of
  a choice, have no `id` and no key inside either. Before, a change made while
  one was leaving could take a key inside it for the page's own.
- **ranky**: a block that leaves stands inside wrappers with the classes of its
  old parents, so it keeps the look those gave it.
