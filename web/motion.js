// SPDX-License-Identifier: Apache-2.0
// The motion kit. Everything moves by transform and opacity only, through the Web Animations API: the browser
// composites it, and the layout is computed once per change, not on every frame.
import { h } from "./dom.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const motion = () => !reduced.matches;

// The rhythm of the interface: four durations and four curves, and nothing moves by any other. The same values
// stand in tokens.css (--dur-*, --spring), and a test keeps the two together.
// xs: a thing leaving, a colour or a hint; s: a small thing coming in; m: a block moving or a name rolling;
// l: a sheet, a panel, a whole form changing, a mark in flight.
export const DUR = { xs: 100, s: 170, m: 220, l: 300 };
// A motion that repeats (a spinner) has a period, which is not a step of the rhythm.
export const LOOP = 900;
// Once along a line of bars: slower, as it crosses the whole line.
export const WAVE = 2 * LOOP;
export const EASE = "cubic-bezier(.2,.8,.2,1)"; // coming in and moving: fast, then settling
export const OUT = "cubic-bezier(.32,0,.75,.45)"; // leaving: slow, then gone
export const SPRING = "cubic-bezier(.28,1.12,.42,1)"; // a thing with weight: a little past, then back
export const SNAP = "cubic-bezier(.25,1.08,.46,1)"; // the characters of a price: the same, a little tighter

export const anim = (el, kf, o = {}) => (el && motion() ? el.animate(kf, { duration: DUR.s, easing: EASE, ...o }) : null);
// Things come in one after another, each a little later than the one before, and none later than 72 ms.
export const rise = (els, o = {}) =>
  [...els].forEach((el, i) =>
    anim(el, [{ opacity: 0, transform: `translate(${o.x || 0}px, ${o.y ?? 8}px)` }, { opacity: 1, transform: "none" }],
      { duration: o.dur || DUR.m, delay: (o.delay || 0) + Math.min(72, i * (o.step ?? 16)), easing: o.ease || EASE, fill: "backwards" }));
export const spin = (el, from, to, o = {}) =>
  anim(el, [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], { duration: DUR.m, easing: SPRING, ...o });
export const fadeIn = (el, o = {}) => anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.s, fill: "backwards", ...o });
// The bars of a table grow from nothing to their length, the first first. The ink of a bar is its ::after. step is how
// much later each one starts, and most the latest start of all.
export const grow = (els, o = {}) =>
  [...els].forEach((el, i) =>
    anim(el, [{ transform: "scaleX(0)" }, { transform: "none" }], { pseudoElement: "::after", duration: o.dur || DUR.l, delay: (o.delay || 0) + Math.min(o.most ?? 120, i * (o.step ?? 10)), fill: "backwards" }));

// Is a box on a screen this tall, or within half a screen of it? What is farther nobody would see move.
const within = (r, tall) => r.bottom > -tall / 2 && r.top < tall * 1.5;
export const close = (r) => within(r, innerHeight);
export const onScreen = (els) => [...els].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });

// A cubic Bézier easing as a function, for keyframes sampled by hand.
function bezier(css) {
  const m = css.match(/cubic-bezier\(([^)]+)\)/);
  const [x1, y1, x2, y2] = m ? m[1].split(",").map(Number) : [0.25, 0.1, 0.25, 1];
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t;
  const dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5 || Math.abs(d) < 1e-6) break; t -= e / d; }
    return Y(Math.min(1, Math.max(0, t)));
  };
}
const curves = new Map();
const curve = (css) => { if (!curves.has(css)) curves.set(css, bezier(css)); return curves.get(css); };

// The attributes a page may find a thing by. A copy that is only for the eye has none of them: it is no control,
// no key of the page and nothing that moves. snap adds the key it is given.
const KEYS = new Set(["id", "data-k", "data-m"]);
function nameless(el) {
  const names = [...KEYS];
  for (const x of [el, ...el.querySelectorAll(names.map((a) => `[${a}]`).join())]) for (const a of names) x.removeAttribute(a);
}

/* A choice: a block of ink travels from the old option to the new one. Under it lies a copy of the group in the
   colour of the field, moved the other way, so the labels change colour exactly at the block's edges. The block
   keeps its new size and travels by translate and scale; the copy undoes the scale frame by frame, so the labels
   under it never stretch. A group is whatever has data-seg; its name is the key the block's last place is kept
   under, so the block travels even when the group itself was drawn anew. The chosen option is a direct child of
   the group and says so in ARIA: checked, current, pressed or selected. */
const CHOSEN = ['[aria-checked="true"]', '[aria-current="page"]', '[aria-pressed="true"]', '[aria-selected="true"]'].map((a) => ":scope > " + a).join();
const SEGPOS = new Map();
let segLead = null, segChain = 0;
const segRO = new ResizeObserver((es) => {
  const gs = [];
  for (const e of es) {
    const g = e.target;
    // A page may keep a group it takes out and put it back later: it is watched again from then (measureSeg).
    if (!g.isConnected) { segRO.unobserve(g); g._ro = 0; continue; }
    // Fonts can land between the first draw and the first observation.
    if (g.clientWidth !== g._w) gs.push(g);
  }
  fitSegs(gs);
  for (const draw of gs.map((g) => measureSeg(g, true))) draw?.(false);
});
export function placeSeg(g, animate = true, force = false) { rove(g); measureSeg(g, force)?.(animate); }
function watchSeg(g) { if (!g._ro) { g._ro = 1; segRO.observe(g); } }
// measureSeg only reads, and gives back the writes: many groups then share one layout instead of one each.
function measureSeg(g, force = false) {
  if (!g.isConnected || !g.offsetParent) return null;
  const on = g.querySelector(CHOSEN);
  if (!force && on && g._on === on && g.querySelector(":scope > .ind")) { watchSeg(g); return null; }
  const key = g.dataset.seg;
  if (!on) return () => { g._on = on; g.querySelector(":scope > .ind")?.remove(); SEGPOS.delete(key); };
  const r = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight }, cw = g.clientWidth;
  return (animate) => drawSeg(g, on, key, r, cw, animate);
}
function drawSeg(g, on, key, r, cw, animate) {
  // A persistent group knows exactly which frame is visible, including a press before the first frame or a pause
  // on a busy main thread.
  const progress = g._travel?.effect.getComputedTiming().progress;
  g._travel = null;
  g._on = on; g._w = cw;
  g.querySelector(":scope > .ind")?.remove();
  const mirror = g.cloneNode(true);
  for (const a of ["data-seg", "data-dur", "role", "aria-label"]) mirror.removeAttribute(a);
  nameless(mirror);
  mirror.classList.add("mirror");
  mirror.setAttribute("aria-hidden", "true");
  mirror.inert = true;
  mirror.style.width = cw + "px";
  const ind = h("span", { class: "ind", "aria-hidden": "true" }, mirror);
  ind.style.width = r.w + "px";
  ind.style.height = r.h + "px";
  ind.style.transform = `translate(${r.x}px, ${r.y}px)`;
  mirror.style.transform = `translate(${-r.x}px, ${-r.y}px)`;
  g.append(ind);
  watchSeg(g);
  const v = on.dataset.v ?? on.textContent, prev = SEGPOS.get(key);
  // The page can draw the whole group anew between two presses. Keep its path, without its old elements, to go on
  // from the spot that is on the screen.
  const next = { v, r };
  SEGPOS.set(key, next);
  if (!animate || !prev || !motion() || (prev.v === v && !prev.path)) return;
  const now = performance.now(), old = prev.path;
  const t = old ? (progress ?? Math.min(1, Math.max(0, (now - old.start) / old.dur))) : 1;
  if (prev.v === v && t === 1) return;
  const p = t < 1 ? old.at(t) : prev.r;
  const dur = Math.min(+(g.dataset.dur || DUR.s), DUR.m), ease = curve(g.dataset.ease || SPRING);
  const delay = !segLead || key === segLead ? 0 : Math.min(48, 24 * ++segChain);
  const prior = t < 1 ? old.at(Math.max(0, t - 8 / old.dur)) : p;
  const travel = (axis) => {
    const d = r[axis] - p[axis], speed = (p[axis] - prior[axis]) * dur / 8;
    return Math.sign(d) * Math.max(0, Math.min(2 * Math.abs(d), speed * Math.sign(d)));
  };
  const vx = travel("x"), vy = travel("y");
  const at = (u) => {
    const e = ease(u), carry = u * (1 - u) ** 3;
    return { x: p.x + (r.x - p.x) * e + vx * carry, y: p.y + (r.y - p.y) * e + vy * carry,
      w: p.w + (r.w - p.w) * e, h: p.h + (r.h - p.h) * e };
  };
  next.path = { at, start: now + delay, dur };
  const N = Math.ceil(dur / 8), a = [], b = [];
  for (let i = 0; i <= N; i++) {
    const { x, y, w, h: tall } = at(i / N), sx = w / r.w, sy = tall / r.h;
    a.push({ transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` });
    b.push({ transform: `scale(${1 / sx}, ${1 / sy}) translate(${-x}px, ${-y}px)` });
  }
  const o = { duration: dur, easing: "linear", delay, fill: "backwards" };
  g._travel = ind.animate(a, o);
  mirror.animate(b, o);
}
// Every group of the page. animate(group) says whether the block of a group travels: on a page that has just come it
// may belong at its place from the start. All of them travel unless it says no.
export function placeSegs(root = document, animate = () => true) {
  const gs = [...root.querySelectorAll("[data-seg]")];
  gs.forEach(rove);
  fitSegs(gs);
  gs.map((g) => [measureSeg(g), g]).forEach(([draw, g]) => draw?.(animate(g)));
  segLead = null; segChain = 0;
}
// A row of radios with a second line in <small> that cannot keep every name on one line stacks all of them (the
// class stack), not just the long one. All the groups are measured in one go; it gives back the groups that
// changed. Options that are not radios are the page's own to lay out.
export function fitSegs(gs) {
  gs = [...gs].filter((g) => g.offsetParent && g.querySelector(':scope > button[role="radio"] > small'));
  const was = gs.map((g) => g.classList.contains("stack"));
  for (const g of gs) g.classList.remove("stack");
  const rg = document.createRange();
  const need = (b) => { rg.selectNodeContents(b); return rg.getBoundingClientRect().width + 2 * Math.max(12, parseFloat(getComputedStyle(b).paddingLeft) || 0); };
  const stack = gs.map((g) => [...g.children].some((b) => b.tagName === "BUTTON" && need(b) > b.clientWidth));
  gs.forEach((g, i) => g.classList.toggle("stack", stack[i]));
  return gs.filter((g, i) => stack[i] !== was[i]);
}
// An option of a choice, a radio in a radiogroup. key names the group, so the pressed group leads and the ones that
// follow it come a beat later. A choice is one stop for Tab: the chosen option is in the order, the others are
// reached by the arrows.
export function opt(o, ...kids) {
  return h("button", {
    type: "button", class: o.cls, role: "radio", "aria-checked": String(!!o.on), "data-v": String(o.v), disabled: o.disabled, title: o.title, tabindex: o.on ? 0 : -1,
    onclick: () => { if (o.on) return; segLead = o.key; o.pick(); },
  }, ...kids);
}
export const leadSeg = (key) => { segLead = key; };
const radios = (g) => [...g.querySelectorAll(':scope > [role="radio"]')].filter((r) => !r.disabled);
// A choice with nothing chosen, or with the chosen option disabled, is still a stop: at its first option. A choice
// whose page has the arrows for something else (data-arrows="own") keeps every option a stop instead.
function rove(g) {
  const rs = radios(g);
  if (g.dataset.arrows === "own") for (const r of rs) r.tabIndex = 0;
  else if (rs.length && !rs.some((r) => r.tabIndex === 0)) rs[0].tabIndex = 0;
}
// The arrows choose the next or the previous option, round the end; in a right-to-left line the left arrow is the
// next. Home and End choose the first and the last.
const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
document.addEventListener("keydown", (e) => {
  const r = e.target, g = r.parentElement;
  if (r.getAttribute?.("role") !== "radio" || !g?.matches("[role=radiogroup]") || g.dataset.arrows === "own" || e.altKey || e.ctrlKey || e.metaKey) return;
  const rs = radios(g), i = rs.indexOf(r);
  let to;
  if (e.key === "Home") to = rs[0];
  else if (e.key === "End") to = rs[rs.length - 1];
  else if (STEP[e.key]) {
    const flip = (e.key === "ArrowLeft" || e.key === "ArrowRight") && getComputedStyle(g).direction === "rtl";
    const d = flip ? -STEP[e.key] : STEP[e.key];
    to = rs[(i + d + rs.length) % rs.length];
  } else return;
  e.preventDefault();
  if (!to || to === r) return;
  to.focus();
  to.click();
});

/* Things that keep their key move from where they were to where they are now; new ones come in and gone ones
   leave, each place says how. Moves are translate. snap is called before the page is drawn again, and what it
   gives back after: fin() moves everything, and fin(true) only reads and gives back the writes, so several of them
   share one layout. The root is positioned: what leaves lies in it by its corner. The options:

   key     the attribute a thing is keyed by, "data-k" unless said. A thing inside a keyed one moves with it.
   dur, ease   of the moves, DUR.m and EASE unless said.
   enter   (el, i, wait) => a new thing comes in, the i-th of them.
   leave   (el) => a gone one leaves: a copy for the eye in its old place, removed when the animation it gives ends.
   behind  what leaves lies under the blocks that move, and not over them: they take its place while it goes.
   after   how many ms the moves wait while something leaves.
   rel     the root itself moves, and something else animates that: only what moves inside it is moved.
   box     true or (el) => boolean: a box that changed its size scales from the old one. What keep names inside it
           (a selector) keeps its own shape meanwhile.
   near    true: what was, or is, farther than half a screen from the screen does not move, and what comes from that
           far comes in as new: a card does not fly across three screens. "ends": what is near at either end of its
           way moves. The lines of a list then keep their order on the way, and none stands where another passes.
   kept    the page keeps its elements from draw to draw, and may put back one it took out. So what is seen to
           leave is a copy, where without this it is the element itself, which is spent; and an element that is
           still on its way from the last change goes on from where it is on the screen.
   under   (el) => boolean: a thing that unfolds under the row before it, and folds back.

   An under thing neither fades nor grows. New, it stands at its place at once, and the blocks after it, on their
   way down from their old places, uncover it like a curtain. Gone, it stays where it was, whole, under everything
   that moves, for as long as the move takes: the blocks after it travel up over it. When the block before it moves
   too, as when another row folds in the same change, it goes along with that block. So the stylesheet gives the
   blocks that move an opaque ground, the gaps between them included, and gives an under thing and what is in it no
   z-index. With near, a block of such a change moves when either end of its way is near, or the curtain would have
   holes. */
export function morph(root, mutate, o = {}) { const fin = snap(root, o); mutate(); fin(); }
const keyed = (root, key) => [...root.querySelectorAll(`[${key}]`)].filter((el) => !el.closest(".mirror"));
// The block an element stands after: the last keyed one before it that is neither around it nor inside another.
function before(el, els) {
  let b = null;
  for (const x of els) {
    if (x === el) break;
    if (!x.contains(el) && !b?.contains(x)) b = x;
  }
  return b;
}
// The classes of what an element stands in, from its parent up to the root.
const chainOf = (el, root) => { const c = []; for (let a = el.parentElement; a && a !== root; a = a.parentElement) c.push(a.getAttribute("class") || ""); return c; };
// Makes g, a copy or an element that is spent, a thing for the eye alone, and gives what is to be put into the root.
// Wrappers with the old parents' classes and no boxes of their own keep the look those gave it.
function shade(g, chain, pos) {
  nameless(g);
  g.setAttribute("aria-hidden", "true"); g.inert = true;
  if (!chain.length) { Object.assign(g.style, pos); return g; }
  const host = h("div", { "aria-hidden": "true" });
  let cur = host;
  for (const cls of chain.slice().reverse()) { const w = h("div", { class: cls }); w.style.display = "contents"; cur.append(w); cur = w; }
  cur.append(g);
  Object.assign(host.style, pos);
  Object.assign(g.style, { position: "static", width: pos.width, height: pos.height, margin: "0" });
  return host;
}
const ways = new WeakMap(); // the move an element is on
export function snap(root, o = {}) {
  if (!root || !motion()) return () => () => {};
  const key = o.key || "data-k", name = (el) => el?.getAttribute(key), old = new Map(), were = keyed(root, key);
  KEYS.add(key);
  for (const el of were) {
    const under = !!o.under?.(el);
    old.set(name(el), { el, r: el.getBoundingClientRect(), chain: chainOf(el, root), under, after: under ? name(before(el, were)) : null });
  }
  const r0 = root.getBoundingClientRect();
  // One that had no box (hidden, as an empty row) was never seen.
  const seen = (p) => !!p && p.r.width > 0 && p.r.height > 0;
  const read = () => {
    const now = keyed(root, key);
    // Where an element stands is read without the move it is on.
    if (o.kept) for (const el of now) ways.get(el)?.cancel();
    const r1 = root.getBoundingClientRect(), tall = innerHeight;
    const rm = o.rel ? { dx: r0.left - r1.left, dy: r0.top - r1.top } : { dx: 0, dy: 0 };
    const at = new Map(now.map((el) => [el, el.getBoundingClientRect()])), by = new Map(now.map((el) => [name(el), el]));
    const left = root.scrollLeft, top = root.scrollTop;
    const here = (r) => !o.near || within(r, tall);
    const folds = !!o.under && (now.some((el) => !seen(old.get(name(el))) && here(at.get(el)) && o.under(el))
      || [...old].some(([k, p]) => p.under && !by.has(k) && seen(p) && here(p.r)));
    return () => write({ r1, now, rm, at, by, left, top, here, folds, ends: folds || o.near === "ends" });
  };
  const write = ({ r1, now, rm, at, by, left, top, here, folds, ends }) => {
    const news = [], unfolded = [], gone = [], moved = new Map(), inside = (list, el) => list.some((x) => x.contains(el));
    // What goes under does not fade, so nothing waits for it.
    const wait = o.after && [...old].some(([k, p]) => !by.has(k) && !p.under) ? o.after : 0;
    const timing = { duration: o.dur || DUR.m, easing: o.ease || EASE, delay: wait, fill: "backwards" };
    // How far the keyed thing around an element moves, or the root: the element goes that far without a move of its own.
    const carried = (el) => { const up = el.parentElement?.closest(`[${key}]`); return (up && root.contains(up) && moved.get(up)) || rm; };
    const send = (el, kf) => { ways.set(el, el.animate(kf, timing)); };
    const glide = (el, dx, dy) => send(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }]);
    for (const el of now) {
      const p = old.get(name(el)), b = at.get(el);
      if (!seen(p) || !(here(p.r) || (ends && here(b)))) {
        // What is inside an unfolded thing is there with it.
        if (!here(b) || inside(unfolded, el)) continue;
        if (!o.under?.(el)) { news.push(el); continue; }
        const pm = carried(el), go = moved.get(before(el, now)) || pm, dx = go.dx - pm.dx, dy = go.dy - pm.dy;
        unfolded.push(el);
        moved.set(el, go);
        if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) glide(el, dx, dy);
        continue;
      }
      if (!here(b) && !ends) continue;
      const pm = carried(el);
      const scales = typeof o.box === "function" ? o.box(el) : o.box;
      // A wrapper whose width changed and which does not scale does not go sideways: moved at its new width
      // (a phone's strip, as wide as the window), it stuck out of the page and widened it. What is in it goes by itself.
      const still = typeof o.box === "function" && !scales && Math.abs(p.r.width - b.width) > 1;
      moved.set(el, { dx: still ? pm.dx : p.r.left - b.left, dy: p.r.top - b.top });
      if (el.dataset.km === "stay") continue;
      const resized = scales && b.width && b.height && (Math.abs(p.r.width - b.width) > 1 || Math.abs(p.r.height - b.height) > 1);
      const dx = still ? 0 : p.r.left - b.left - pm.dx, dy = p.r.top - b.top - pm.dy;
      // Next to something that goes under, a block that stands moves by nothing: it is painted over it all the same.
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && !resized && !folds) continue;
      // The corner a box scales from is in the keyframes of a box only: the browser composites no animation that has it.
      if (!resized) { glide(el, dx, dy); continue; }
      const sx = p.r.width / b.width, sy = p.r.height / b.height;
      // What a box says keeps its own shape while the box around it changes: the scale is undone step by step.
      for (const c of o.keep ? el.querySelectorAll(o.keep) : []) {
        const ease = curve(timing.easing), N = 20, kf = [];
        for (let i = 0; i <= N; i++) { const e = ease(i / N); kf.push({ transform: `scale(${1 / (sx + (1 - sx) * e)}, ${1 / (sy + (1 - sy) * e)})` }); }
        c.animate(kf, { ...timing, easing: "linear" });
      }
      send(el, [{ transformOrigin: "0 0", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: "0 0", transform: "none" }]);
    }
    news.forEach((el, i) => o.enter?.(el, i, wait));
    let low = null;
    for (const [k, p] of old) {
      if (by.has(k) || !seen(p) || !here(p.r) || !(p.under || o.leave) || inside(gone, p.el)) continue;
      if (p.under) gone.push(p.el);
      const g = o.kept ? p.el.cloneNode(true) : p.el, off = p.under ? rm : { dx: 0, dy: 0 };
      const pos = { position: "absolute", left: p.r.left - r1.left + left - off.dx + "px", top: p.r.top - r1.top + top - off.dy + "px",
        width: p.r.width + "px", height: p.r.height + "px", margin: "0", pointerEvents: "none" };
      const host = shade(g, p.chain, pos);
      const done = () => { g.remove(); host.remove(); };
      let a;
      if (p.under) {
        // First in the root, it is painted over the page that stands and under all that moves after it.
        if (low) low.after(host); else root.prepend(host);
        low = host;
        const go = moved.get(by.get(p.after)) || rm;
        a = host.animate([{ transform: "none" }, { transform: `translate(${rm.dx - go.dx}px, ${rm.dy - go.dy}px)` }], { ...timing, fill: "both" });
      } else {
        // Over the page it goes from; or behind, under all that is moved or has a layer of its own.
        if (o.behind) root.prepend(host); else root.append(host);
        a = o.leave(g);
      }
      if (a) a.finished.then(done, done); else done();
    }
  };
  return (later) => (later ? read() : read()());
}

/* What stands on one page and on the next, there in another look: the name in a row and the heading of the page that
   row opens. Scaled from one size to the other, letters look bad. So it goes as two copies, each in its own size and
   its own look: the old one fades out and the new one in, both along the one way from the old place to the new, by
   their left edges and their middles. The thing itself is not seen until they land.

   carry is called before the page is drawn again, as snap is, and gives back the same fin. things says what goes,
   [[name, element], ...]: it is asked before the change and after it, and what has the same name both times and is on
   the screen both times goes. The copies lie over the root, which is positioned, outside whatever is drawn anew in it,
   so the page under them may come in by a motion of its own: the writes give back how many go, and with any the page
   had better wait until they are most of their way, or they pass over its words. A copy is known by data-carry, "old"
   or "new": a page whose name had a ground of its own, left behind, gives the old one another colour by it. */
const aloft = new Set(), TURNED = 0.7; // how far on their way the new look has taken over
// Ends what is on its way, at once: the next change of the page has come before it landed. carry does so too.
export function land() { for (const end of [...aloft]) end(); }
export function carry(root, things, o = {}) {
  land();
  if (!root || !motion()) return () => () => {};
  const tall = innerHeight;
  // The box of what is inside a line of text is that of its letters: a copy with lines as high has them at the same place.
  const look = ([name, el]) => ({ name, el, r: el.getBoundingClientRect(), chain: chainOf(el, root), line: getComputedStyle(el).display === "inline" });
  const seen = ({ r }) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < tall;
  // The old look is copied before the change: the page may draw the same element anew.
  const was = new Map(things().map(look).filter(seen).map((x) => [x.name, { ...x, copy: x.el.cloneNode(true) }]));
  const read = () => {
    const to = things().filter(([name]) => was.has(name)).map(look).filter(seen), r0 = root.getBoundingClientRect(), left = root.scrollLeft, top = root.scrollTop;
    return () => {
      const timing = { duration: o.dur || DUR.m, easing: o.ease || EASE, fill: "both" };
      for (const b of to) {
        const a = was.get(b.name), dx = b.r.left - a.r.left, dy = (b.r.top + b.r.bottom - a.r.top - a.r.bottom) / 2;
        const put = ({ r, chain, line, copy }, which, kf) => {
          const host = shade(copy, chain, { position: "absolute", left: r.left - r0.left + left + "px", top: r.top - r0.top + top + "px", width: r.width + "px", height: r.height + "px", margin: "0", pointerEvents: "none" });
          if (line) Object.assign(copy.style, { display: "block", lineHeight: r.height + "px" });
          host.dataset.carry = which;
          root.append(host);
          return [host, host.animate(kf, timing)];
        };
        // The one is gone and the other whole a good way before the end, or two names would be read as one for long.
        const gone = put(a, "old", [{ transform: "none", opacity: 1 }, { opacity: 0, offset: TURNED }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }]);
        const come = put({ ...b, copy: b.el.cloneNode(true) }, "new", [{ transform: `translate(${-dx}px, ${-dy}px)`, opacity: 0 }, { opacity: 1, offset: TURNED }, { transform: "none", opacity: 1 }]);
        const hold = b.el.animate([{ opacity: 0 }, { opacity: 0 }], timing);
        const end = () => { aloft.delete(end); hold.cancel(); for (const [host, move] of [gone, come]) { move.cancel(); host.remove(); } };
        aloft.add(end);
        come[1].finished.then(end, () => {});
      }
      return to.length;
    };
  };
  return (later) => (later ? read() : read()());
}

// A name that changes rolls: the old one leaves upward, the new one comes from below (or the other way).
export function ticker(box, oldText, dir = 1) {
  if (!box || !motion() || !oldText) return;
  const cur = box.firstElementChild;
  if (!cur || cur.textContent === oldText) return;
  box.querySelectorAll(":scope > .out").forEach((x) => x.remove());
  const out = h("span", { class: "out", "aria-hidden": "true" }, oldText);
  box.append(out);
  box.classList.add("rolling");
  out.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-dir * 45}%)`, opacity: 0 }],
    { duration: DUR.xs, easing: OUT, fill: "forwards" }).finished.then(() => out.remove(), () => out.remove());
  const a = cur.animate([{ transform: `translateY(${dir * 45}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: DUR.s, delay: DUR.xs / 2, easing: EASE, fill: "backwards" });
  const done = () => { if (!box.querySelector(":scope > .out")) box.classList.remove("rolling"); };
  a.finished.then(done, done);
}

// The amount of a price, the part that rolls by characters: "$0.061" of "≈ $0.061", "0.077" of
// "0.077 zł". The words around it ("≈", "حتى", "from") stay whole. A currency's sign goes with the
// figures it touches, except in a right-to-left line after an Arabic word: there the figures are an
// Arabic number, which the sign does not join (Unicode's bidi rules W2 and W5), and the line places
// the sign as it places a word.
const FIGURES = /\d(?:[\d.,]*\d)?/, SIGN = /^\p{Sc}$/u, ARABIC = /(?=\p{L})\p{Script=Arabic}/u;
function amountOf(s) {
  const m = s.match(FIGURES);
  if (!m) return [s, "", ""];
  let a = m.index, b = a + m[0].length;
  if (!(document.documentElement.dir === "rtl" && ARABIC.test(s.slice(0, a)))) {
    if (a > 0 && SIGN.test(s[a - 1])) a--;
    if (b < s.length && SIGN.test(s[b])) b++;
  }
  return [s.slice(0, a), s.slice(a, b), s.slice(b)];
}

// A value i18n put in a right-to-left line stands in an isolate (U+2068 … U+2069): it reads as one
// piece, the sign beside its figures as in a left-to-right line. Split into boxes, the marks no
// longer hold it together, so the odometer gives that piece a <bdi> of its own, which is what the
// isolate does for plain text.
const ISO = /^([^\u2068]*)\u2068([^\u2069]*)\u2069(.*)$/s;
function partsOf(s) {
  const m = s.match(ISO);
  if (!m) { const [pre, amt, post] = amountOf(s); return { pre, amt, post, iso: null }; }
  const [ipre, amt, ipost] = amountOf(m[2]);
  return { pre: m[1], amt, post: m[3], iso: [ipre, ipost] };
}

// The price is an odometer: only the characters that change roll, right to left, up when it grows.
// A figure reads left to right in every language, so the amount is a box of its own that keeps that
// order inside a right-to-left line, and the words beside it are whole, so Arabic letters join and
// the line places them as it places any text. The odometer is for the eye: a screen reader is
// given the price as plain text beside it.
export function roll(el, text, dir) {
  const old = el.dataset.t || "";
  el.dataset.t = text;
  const p = partsOf(text), amt = p.amt;
  const word = (s) => s && h("span", { class: "w" }, s);
  const box = amt && h("span", { class: "amt" }, [...amt].map((c) => h("span", { class: "ch" }, h("span", {}, c))));
  const mid = p.iso ? h("bdi", {}, ...[word(p.iso[0]), box, word(p.iso[1])].filter(Boolean)) : box;
  el.replaceChildren(...[word(p.pre), mid, word(p.post)].filter(Boolean));
  if (!motion() || !old || old === text) return;
  dir = dir || 1;
  const o = partsOf(old), oamt = o.amt, shape = (s) => s.replace(/\d/g, "");
  if (!amt || !oamt || o.pre !== p.pre || o.post !== p.post || String(o.iso) !== String(p.iso) || shape(oamt) !== shape(amt)) {
    // "…" and "≈ $0.04" have nothing in common: the old line leaves whole, the new one comes in whole.
    const g = h("span", { class: "whole" }, old);
    el.append(g);
    g.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-dir * 60}%)`, opacity: 0 }],
      { duration: DUR.xs, easing: OUT, fill: "forwards" }).finished.then(() => g.remove(), () => g.remove());
    for (const part of el.children) if (part !== g) part.animate([{ transform: `translateY(${dir * 60}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: DUR.s, delay: DUR.xs / 2, easing: SNAP, fill: "backwards" });
    return;
  }
  const a = [...oamt], b = [...amt], cols = box.children;
  let k = 0;
  for (let i = b.length - 1; i >= 0; i--) {
    const oc = a[a.length - (b.length - i)];
    if (oc === b[i]) continue;
    const d = Math.min(45, 12 * k++), col = cols[i];
    col.firstChild.animate([{ transform: `translateY(${dir * 95}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: DUR.s, easing: SNAP, delay: d, fill: "backwards" });
    if (oc && oc.trim()) {
      const g = h("span", { class: "o" }, oc);
      col.append(g);
      g.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-dir * 95}%)`, opacity: 0 }], { duration: DUR.s, easing: OUT, delay: d, fill: "forwards" })
        .finished.then(() => g.remove(), () => g.remove());
    }
  }
}

// A mark flies from where it was chosen to where it is kept, along a small arc. The mark there is hidden until it
// lands. With stays it is in sight all the time, and the one in flight fades as it lands.
export function fly(src, r0, dst, { stays = false } = {}) {
  if (!motion() || !src || !dst || !r0?.width) return;
  const r1 = dst.getBoundingClientRect();
  if (!r1.width) return;
  const c = src.cloneNode(true);
  Object.assign(c.style, { position: "fixed", left: r0.left + "px", top: r0.top + "px", width: r0.width + "px", height: r0.height + "px", zIndex: 60, margin: "0", pointerEvents: "none", transformOrigin: "0 0" });
  document.body.append(c);
  if (!stays) dst.style.visibility = "hidden";
  const dx = r1.left - r0.left, dy = r1.top - r0.top, s = r1.width / r0.width, seen = (opacity) => (stays ? { opacity } : {});
  const done = () => { c.remove(); if (!stays) dst.style.visibility = ""; };
  c.animate([{ transform: "none", ...seen(1) }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - Math.min(24, Math.hypot(dx, dy) * .08)}px) scale(${(1 + s) / 2})`, ...seen(1), offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${s})`, ...seen(0.2) }],
    { duration: DUR.l, easing: EASE }).finished.then(done, done);
}

// Blocks of a column glide to where they now stand when one above them grows or shrinks.
export function follow(host) {
  const was = new Map();
  if (!host || !motion()) return () => () => {};
  for (const el of host.children) if (el.offsetParent) was.set(el, el.getBoundingClientRect().top);
  const read = () => {
    const moves = [];
    for (const [el, t] of was) {
      if (!el.offsetParent || el.getAnimations().length) continue;
      const dy = t - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) moves.push([el, dy]);
    }
    return () => { for (const [el, dy] of moves) anim(el, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: DUR.m, easing: EASE }); };
  };
  return (later) => (later ? read() : read()());
}
