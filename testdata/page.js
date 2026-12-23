// SPDX-License-Identifier: Apache-2.0
// Uses the kit as a page does and writes what it found into <output id="said">, a line a check. browser_test.go
// bundles it, opens it with and without reduced motion, and reads the lines. No clock runs here: a check stops
// every animation at the moment it looks at.
import { tell } from "./sizes.js"; // before the kit
import { $, $$, h } from "kit:dom.js";
import { carry, close, DUR, fadeIn, fitSegs, fly, follow, grow, land, morph, motion, onScreen, opt, placeSeg, placeSegs, rise, roll, snap, spin, ticker } from "kit:motion.js";

const said = document.body.appendChild(h("output", { id: "said", hidden: true }));
const check = (name, ok, more = "") => { said.append(`${ok ? "ok" : "FAIL"} ${name}${ok || !more ? "" : ": " + more}\n`); };
check("page.js started", true);
addEventListener("error", (e) => check(`no error on the page: ${e.message}`, false));
addEventListener("unhandledrejection", (e) => check(`no promise is lost: ${e.reason}`, false));

const calm = location.hash === "#reduced";
const box = (el) => el.getBoundingClientRect();
const eq = (a, b, by = 1) => Math.abs(a - b) <= by;
const same = (a, b) => ["left", "top", "width", "height"].every((k) => eq(a[k], b[k]));
const show = (r) => [r.left, r.top, r.width, r.height].map(Math.round).join();
const moving = () => document.getAnimations();
// Stops everything that moves at a moment, in ms from its start, delays included.
const at = (ms) => { for (const a of moving()) { a.pause(); a.currentTime = ms; } };
const tick = () => new Promise((done) => setTimeout(done, 20));
const end = async () => { for (const a of moving()) a.finish(); await tick(); };
const stage = (...kids) => { const s = h("div", { id: "stage" }, ...kids); $("#stage")?.remove(); document.body.prepend(s); return s; };
const NAMES = "[id], [data-k], [data-m]";

// A choice, by each of the four ways an option says that it is chosen.
async function choice() {
  for (const [attr, yes, no] of [["aria-checked", "true", "false"], ["aria-current", "page", null], ["aria-pressed", "true", "false"], ["aria-selected", "true", "false"]]) {
    const draw = (on) => stage(h("div", { "data-seg": attr, id: "g" }, ["one", "two or so", "three"].map((x) =>
      h("button", { type: "button", id: `o-${x}`, "data-k": `k-${x}`, [attr]: x === on ? yes : no }, h("b", { "data-m": x }, x)))));
    draw("one");
    placeSegs();
    const first = box($("#o-one"));
    check(`${attr}: the block lies on the option chosen`, same(box($(".ind")), first) && !moving().length);
    // The whole group is drawn anew, as a page does on every change.
    draw("three");
    placeSegs();
    const last = box($("#o-three"));
    if (calm) { check(`${attr}: the block is on the new option at once`, same(box($(".ind")), last) && !moving().length); continue; }
    at(0);
    check(`${attr}: the block starts from the old option`, same(box($(".ind")), first), show(box($(".ind"))));
    at(60);
    const mid = box($(".ind")), label = box($(".mirror").children[2]);
    check(`${attr}: the block travels`, mid.left > first.left + 1 && mid.left < last.left + 20, show(mid));
    check(`${attr}: the copy under the block stands still`, same(label, last), show(label));
    await end();
    check(`${attr}: the block lands on the new option`, same(box($(".ind")), last), show(box($(".ind"))));
    check(`${attr}: the copy has no name of the page`, !$(".mirror").matches(NAMES) && !$$(NAMES, $(".mirror")).length);
  }
  // A page may say which blocks travel.
  for (const on of [0, 1]) {
    stage(["stays", "goes"].map((name) => h("div", { "data-seg": name }, ["one", "two"].map((x, i) => h("button", { type: "button", "aria-pressed": String(i === on) }, x)))));
    placeSegs(document, (g) => g.dataset.seg === "goes");
  }
  check("placeSegs: only the blocks that are to travel do", $$("[data-seg]").map((g) => $(".ind", g).getAnimations().length).join() === (calm ? "0,0" : "0,1"));
  await end();
  // Only radios are stacked: another page lays its options out itself.
  const long = (role) => h("div", { "data-seg": role, style: { width: "160px" } }, ["a long name", "another name"].map((x, i) =>
    h("button", { type: "button", role, "aria-pressed": String(!i), style: { flex: "1 1 0", minWidth: 0, whiteSpace: "nowrap", overflow: "hidden" } }, x, h("small", {}, " $0.1"))));
  stage(long("radio"), long("button"));
  placeSegs();
  check("a row of radios that is too long is stacked, another is not", $$(".stack:not(.mirror)").map((g) => g.dataset.seg).join() === "radio");
  check("fitSegs gives back what changed", fitSegs($$("[data-seg]")).length === 0);
}

async function arrows() {
  let v = "a";
  const draw = (dir, own) => {
    stage(h("div", { "data-seg": "arrows", role: "radiogroup", dir, "data-arrows": own }, ["a", "b", "c"].map((x) => opt({ key: "arrows", v: x, on: x === v, pick: () => { v = x; draw(dir, own); $(`[data-v=${x}]`).focus(); } }, x))));
    placeSegs();
  };
  const press = (key) => { const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }); $('[role=radio][aria-checked="true"]').dispatchEvent(e); return v; };
  draw("ltr");
  check("one stop for Tab", $$("#stage > div > [role=radio]").map((r) => r.tabIndex).join() === "0,-1,-1");
  check("left to right: → is the next, ← the one before", press("ArrowRight") + press("ArrowRight") + press("ArrowLeft") === "bcb");
  check("round the end", press("End") + press("ArrowRight") + press("ArrowUp") + press("Home") === "caca");
  draw("rtl");
  check("right to left: ← is the next, → the one before", press("ArrowLeft") + press("ArrowLeft") + press("ArrowRight") === "bcb");
  check("right to left: ↓ is still the next", press("ArrowDown") === "c");
  check("the block is on the option chosen", same(box($(".ind")), box($('[aria-checked="true"]'))) || moving().length > 0);
  draw("ltr", "own");
  check("data-arrows=own: the arrows are the page's, every option is a stop", press("ArrowLeft") === "c" && $$("#stage > div > [role=radio]").every((r) => r.tabIndex === 0));
  await end();
}

const fades = { enter: (el) => fadeIn(el), leave: (el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DUR.xs, fill: "forwards" }) };

// Things that keep their key, by either attribute.
async function moves() {
  for (const key of ["data-k", "data-m"]) {
    const other = key === "data-k" ? "data-m" : "data-k";
    const root = stage(h("div", { class: "root" })).firstChild;
    const draw = (...names) => root.replaceChildren(h("div", { class: "list" }, names.map((n) =>
      h("div", { class: "row", id: `r-${n}`, [key]: n, "data-name": n }, h("span", { id: `s-${n}`, [other]: "in " + n, "data-k": key === "data-k" ? null : "in " + n }, n)))));
    const row = (n) => $(`#r-${n}`);
    draw("a", "b", "c");
    const was = Object.fromEntries(["a", "b", "c"].map((n) => [n, box(row(n))]));
    const fin = snap(root, { key: key === "data-k" ? undefined : key, ...fades });
    draw("c", "new", "a");
    // Both ways to call what snap gives back.
    if (key === "data-k") fin(); else { const write = fin(true); check("fin(true) only reads", !moving().length); write(); }
    const now = Object.fromEntries(["c", "new", "a"].map((n) => [n, row(n)]));
    if (calm) {
      check(`${key}: nothing moves and nothing is left behind`, !moving().length && root.children.length === 1 && !$("[inert]", root));
      continue;
    }
    const ghost = root.lastElementChild;
    at(0);
    check(`${key}: what stays starts from its old place`, same(box(now.a), was.a) && same(box(now.c), was.c), `${show(box(now.a))} ${show(box(now.c))}`);
    check(`${key}: what is new comes in`, getComputedStyle(now.new).opacity === "0");
    check(`${key}: what is gone leaves from its old place`, ghost.textContent === "b" && same(box(ghost), was.b), show(box(ghost)));
    check(`${key}: what leaves has no name of the page`, !ghost.matches(NAMES) && !$$(NAMES, ghost).length);
    check(`${key}: what leaves keeps the look its parents gave it`, !!ghost.querySelector(".list > .row"));
    at(DUR.m / 2);
    check(`${key}: what moves is on its way`, box(now.a).top > was.a.top && box(now.a).top < 80 && box(now.c).top > 0 && box(now.c).top < was.c.top);
    await end();
    check(`${key}: all of it lands, and nothing is left behind`, now.a.offsetTop === 80 && same(box(now.a), box(row("a"))) && box(now.c).top === 0 && root.children.length === 1 && !moving().length);
  }
  const root = stage(h("div", { class: "root" }, h("div", { class: "row", "data-k": "a" }), h("div", { class: "row", "data-k": "b" }))).firstChild;
  morph(root, () => root.prepend(root.lastChild));
  check("morph is snap around a change", moving().length === (calm ? 0 : 2));
  await end();
  snap(null)();
  check("a root that is not there is no error, called either way", typeof snap(null)(true) === "function");
}

// A page that keeps its elements: the same rows are put in another order, taken out and put back.
async function keeps() {
  const root = stage(h("div", { class: "root" })).firstChild, rows = Object.fromEntries(["a", "b", "c"].map((n) => [n, h("div", { class: "row", id: `r-${n}`, "data-k": n }, n)]));
  const turn = (...names) => { const fin = snap(root, { kept: true, ...fades }); root.replaceChildren(...names.map((n) => rows[n])); fin(); };
  root.replaceChildren(rows.a, rows.b, rows.c);
  turn("c", "a");
  check("kept: what left is as it was", rows.b.id === "r-b" && rows.b.dataset.k === "b" && !rows.b.inert && !rows.b.getAttribute("style"));
  if (calm) return check("kept: nothing moves", !moving().length && root.children.length === 2);
  at(0);
  check("kept: what is seen to leave is a copy of it", root.lastChild !== rows.b && root.lastChild.textContent === "b" && eq(box(root.lastChild).top, 40));
  at(60);
  const half = [rows.a, rows.c].map((x) => box(x).top);
  turn("a", "b", "c");
  at(0);
  check("kept: a row on its way goes on from where it is", [rows.a, rows.c].every((x, i) => eq(box(x).top, half[i])), `${box(rows.a).top} ${box(rows.c).top}, were ${half}`);
  await end();
  check("kept: every row lands in its place", [rows.a, rows.b, rows.c].every((x, i) => eq(box(x).top, 40 * i)) && root.children.length === 3 && !moving().length);
}

// A choice that is taken out and put back is measured again when its width changes.
async function back() {
  const group = h("div", { "data-seg": "back", style: { display: "flex" } }, ["one", "two"].map((x, i) => h("button", { type: "button", "aria-pressed": String(!!i), style: { flex: "1 1 0" } }, x)));
  const s = stage(group);
  placeSegs();
  s.replaceChildren();
  tell();
  s.append(group);
  placeSegs();
  group.style.width = "200px";
  tell();
  check("a choice put back on the page follows its width", same(box($(".ind", group)), box(group.children[1])), `${show(box($(".ind", group)))} on ${show(box(group.children[1]))}`);
}

// What is far from the screen moves, or does not.
async function far() {
  for (const near of [undefined, true]) {
    const root = stage(h("div", { class: "root" })).firstChild, tall = innerHeight;
    const draw = (first, more) => root.replaceChildren(h("div", {},
      ["on", "edge", "away"].map((n, i) => h("div", { class: "row", id: n, "data-k": n, style: { position: "absolute", width: "100px", top: [100, tall + 100, tall * 3][i] + first + "px" } })),
      more && h("div", { class: "row", id: "late", "data-k": "late", style: { position: "absolute", width: "100px", top: tall * 3 + "px" } })));
    const entered = [];
    draw(0);
    const fin = snap(root, { near, enter: (el) => { entered.push(el.id); } });
    draw(50, true);
    fin();
    const went = ["on", "edge", "away"].filter((n) => $("#" + n).getAnimations().length).join();
    if (calm) check("near: nothing moves", !moving().length && !entered.length);
    else if (near) check("near: only what is within half a screen moves and comes in", went === "on,edge" && !entered.length, `${went} | ${entered}`);
    else check("without near everything moves and comes in", went === "on,edge,away" && entered.join() === "late", `${went} | ${entered}`);
    await end();
  }
  const root = stage(h("div", { class: "root" }, h("div", { class: "row", id: "on" }), h("div", { class: "row", id: "off", style: { position: "absolute", top: innerHeight * 1.2 + "px" } }))).firstChild;
  check("close is within half a screen, onScreen is on it", close(box($("#off"))) && onScreen(root.children).map((x) => x.id).join() === "on");
}

/* A row unfolds. The page is a list of rows with something under one of them; the list is in panels with a ground
   of their own. What is seen is asked of the browser, every 5 px down a line: elementFromPoint gives what is
   painted last. What leaves takes no pointer, so for the asking it does. */
const OPT = { key: "data-m", under: (el) => el.classList.contains("more"), ...fades };
const list = (tall, open) => {
  const rows = Array.from({ length: 8 }, (_, i) => i + 1);
  const line = (n) => [h("div", { class: "row", "data-m": `row:${n}`, "data-name": `row ${n}` }, `row ${n}`),
    n === open && h("div", { class: "more", "data-m": `more:${n}`, "data-name": `more ${n}` }, Array.from({ length: tall / 20 }, (_, i) => h("i", { "data-m": i ? null : `first:${n}` }, `${n}.${i}`)))];
  return [h("div", { class: "panel" }, rows.slice(0, 3).map(line)), h("div", { class: "panel" }, rows.slice(3).map(line))];
};
const asked = (look) => {
  const gone = $$("[inert]:not(.mirror)");
  for (const g of gone) { g.inert = false; g.style.pointerEvents = "auto"; }
  const out = look();
  for (const g of gone) { g.inert = true; g.style.pointerEvents = "none"; }
  return out;
};
const nameAt = (y) => document.elementFromPoint(150, y)?.closest("[data-name]")?.dataset.name ?? "";
const seenAt = (y) => asked(() => nameAt(y));
const seen = (to = innerHeight) => asked(() => Array.from({ length: Math.ceil((to - 2) / 5) }, (_, i) => nameAt(2 + 5 * i)));
// The names from the top down, each once in a row, without the empty end of the page.
const runs = (names) => names.filter((n, i) => n && n !== names[i - 1]).join(" / ");

async function unfold() {
  const rows = (...open) => Array.from({ length: 8 }, (_, i) => [`row ${i + 1}`, ...open.filter((n) => n === i + 1).map((n) => `more ${n}`)]).flat().join(" / ");
  for (const [name, from, to, tall, middle] of [
    ["opens", null, 3, 100, rows(3)],
    ["closes", 3, null, 100, rows(3)],
    ["opens while one above it closes", 1, 2, 100, rows(1, 2)],
    ["opens while one far above it closes", 1, 4, 140, rows(1, 4)],
    ["opens while one below it closes", 2, 1, 100, rows(1, 2)],
    ["opens while one far below it closes", 4, 1, 140, rows(1, 4)],
  ]) {
    const root = stage(h("div", { class: "root" }, list(tall, from))).firstChild;
    const before = seen(), whole = root.innerHTML, fin = snap(root, OPT);
    root.replaceChildren(...list(tall, to));
    const after = seen();
    fin();
    if (calm) { check(`a row ${name}: at once, with nothing left behind`, !moving().length && root.children.length === 2 && runs(seen()) === runs(after)); continue; }
    at(0);
    // A block that is far down a screen of another height may be off it: what is compared is the screen.
    check(`a row ${name}: at first the screen is as it was`, runs(seen()) === runs(before), `${runs(seen())}, was ${runs(before)}`);
    at(50);
    check(`a row ${name}: on the way each thing is under its own row`, runs(seen()) === middle, runs(seen()));
    const gone = from ? $(".more", root.firstChild) : null, fresh = to ? $$(".panel > .more", root).at(-1) : null;
    if (from) {
      const over = $(`[data-m="row:${from + 1}"]`, root), g = box(gone), o = box(over);
      check(`a row ${name}: what folds is whole and opaque`, eq(g.height, tall) && [gone, ...ups(gone, root)].every((x) => getComputedStyle(x).opacity === "1"));
      check(`a row ${name}: the block after it lies over it`, o.top < g.bottom - 5 && o.top > g.top && seenAt(o.top + 4) === `row ${from + 1}` && seenAt(o.top - 4) === `more ${from}`, `${show(o)} over ${show(g)}`);
      check(`a row ${name}: what folds has no name of the page`, !gone.matches(NAMES) && !$$(NAMES, gone).length);
    }
    if (to) check(`a row ${name}: what unfolds does not fade, nor does what is in it`, ![fresh, ...$$("*", fresh)].some((x) => x.getAnimations().some((a) => a.effect.getKeyframes().some((k) => "opacity" in k))));
    at(DUR.m - 1);
    check(`a row ${name}: at last the screen is as it will be`, runs(seen()) === runs(after), runs(seen()));
    await end();
    check(`a row ${name}: nothing is left behind`, root.children.length === 2 && !moving().length && root.innerHTML !== whole && !root.getAttribute("style") && runs(seen()) === runs(after));
  }
}
const ups = (el, root) => { const out = []; for (let a = el.parentElement; a && a !== root; a = a.parentElement) out.push(a); return out; };

// Something taller than the screen unfolds, on a page where what is far does not move.
async function unfoldTall() {
  const tall = Math.ceil(innerHeight * 2 / 20) * 20;
  for (const [name, from, to] of [["opens", null, 2], ["closes", 2, null]]) {
    const root = stage(h("div", { class: "root" }, list(tall, from))).firstChild;
    // Under the last block there is no curtain: what is taller than all the blocks after it is seen there at once.
    const foot = Math.min(innerHeight, box(root).bottom), before = seen(foot), entered = [], fin = snap(root, { ...OPT, near: true, enter: (el) => { entered.push(el.dataset.m); } });
    root.replaceChildren(...list(tall, to));
    fin();
    if (calm) { check(`something tall ${name}: at once`, !moving().length && root.children.length === 2); continue; }
    at(0);
    check(`something tall ${name}: with near the curtain has no holes`, runs(seen(foot)) === runs(before) && !entered.length, `${runs(seen(foot))}, was ${runs(before)}; came in: ${entered}`);
    await end();
    check(`something tall ${name}: nothing is left behind`, root.children.length === 2);
  }
}

// A change in the middle of another goes on from what is on the screen.
async function unfoldTwice() {
  if (calm) return;
  const root = stage(h("div", { class: "root" }, list(100, null))).firstChild, turn = (open) => { const fin = snap(root, OPT); root.replaceChildren(...list(100, open)); fin(); };
  turn(3);
  at(50);
  const half = seen();
  turn(null);
  at(0);
  check("a row that is folded while it unfolds goes back from where it is", seen().join() === half.join(), `${runs(seen())}, was ${runs(half)}`);
  await end();
  check("and nothing is left behind", root.children.length === 2 && !moving().length);
}

// The rest of the options of snap.
async function options() {
  if (calm) return;
  const block = (n, height, ...kids) => h("div", { class: "row", id: n, "data-k": n, style: { height: height + "px" } }, ...kids);
  const scene = () => { const s = stage(h("div", {}), h("div", { class: "root" })); return [s.firstChild, s.lastChild]; };
  // rel: the root goes 50 px down by itself, and what is in it does not go once more.
  for (const rel of [undefined, true]) {
    const [over, root] = scene(), top = (el) => box(el).top - box(root).top;
    root.append(block("a", 40), block("b", 40), block("c", 40));
    const b = root.children[1], c = top($("#c")), fin = snap(root, { rel, under: (el) => el.id === "b" });
    over.style.height = "50px";
    b.remove();
    fin();
    at(0);
    check(`rel ${!!rel}: ${rel ? "in the root all is where it was" : "all is where it was on the screen"}`,
      rel ? !$("#a").getAnimations().some((x) => x.effect.getKeyframes()[0].transform !== "translate(0px, 0px)") && eq(top($("#c")), c) && eq(top(b), 40) : eq(box($("#a")).top, 0) && eq(box($("#c")).top, 80) && eq(box(b).top, 40),
      `${show(box($("#a")))} ${show(box($("#c")))} ${show(box(b))}`);
    await end();
  }
  // behind: the block that takes the place of a gone one is seen, not the gone one.
  for (const behind of [undefined, true]) {
    const [, root] = scene();
    root.append(block("a", 40), block("b", 40));
    const [gone, stays] = root.children, fin = snap(root, { ...fades, behind });
    root.replaceChildren(stays);
    fin();
    at(60);
    const b = box(stays), over = asked(() => document.elementFromPoint(150, b.top + 2));
    check(`behind ${!!behind}: what leaves is ${behind ? "under" : "over"} what moves`, b.top < 35 && over === (behind ? stays : gone), show(b));
    await end();
  }
  // near: a line of a list that comes from far, or goes far, is new or gone at once, or it travels as the others do.
  for (const near of [true, "ends"]) {
    const [, root] = scene(), space = h("div", { style: { height: innerHeight * 3 + "px" } }), came = [];
    root.append(block("a", 40), block("b", 40), space, block("c", 40), block("d", 40));
    const el = (id) => root.querySelector(`[data-k="${id}"]`), d = el("d"), fin = snap(root, { near, enter: (x) => { came.push(x.dataset.k); } });
    root.replaceChildren(el("a"), el("c"), space, el("b"), d);
    fin();
    const went = [...root.querySelectorAll("[data-k]")].filter((x) => x.getAnimations().length).map((x) => x.dataset.k);
    check(`near ${near}: ${near === true ? "what comes from far is new" : "it travels, and what is far at both ends stays"}`, `${came}|${went}` === (near === true ? "c|" : "|c,b"), `${came}|${went}`);
    await end();
  }
  // after: the moves wait for what leaves.
  const [, root] = scene();
  root.append(block("a", 40), block("b", 40));
  let fin = snap(root, { ...fades, after: 32 });
  $("#a").remove();
  fin();
  at(31);
  check("after: what moves waits", eq(box($("#b")).top, 40));
  await end();
  // box and keep: a box scales, what it says does not. A thing inside a keyed one goes with it.
  root.replaceChildren(block("b", 40, h("i", { id: "word", style: { position: "absolute", width: "50px", height: "20px" } }), h("b", { id: "in", "data-k": "in" }, "x")));
  fin = snap(root, { box: true, keep: "#word" });
  root.prepend(h("p", { style: { height: "30px", margin: 0 } }));
  $("#b").style.height = "80px";
  fin();
  at(0);
  const word = box($("#word"));
  check("box: it starts from its old size and place", same(box($("#b")), { left: 0, top: 0, width: 300, height: 40 }), show(box($("#b"))));
  check("keep: what it says has its own shape", eq(word.width, 50) && eq(word.height, 20), show(word));
  check("a thing inside a keyed one goes with it", !$("#in").getAnimations().length);
  await end();
}

async function rest() {
  // A mark in flight.
  for (const stays of [undefined, true]) {
    stage(h("i", { id: "from", style: { position: "absolute", left: "10px", top: "10px", width: "20px", height: "20px" } }), h("i", { id: "to", style: { position: "absolute", left: "210px", top: "110px", width: "40px", height: "40px" } }));
    const n = document.body.children.length;
    fly($("#from"), box($("#from")), $("#to"), stays && { stays });
    const c = document.body.lastElementChild;
    if (calm) { check("fly: nothing flies", document.body.children.length === n && !moving().length && $("#to").style.visibility === ""); continue; }
    check(`fly: the mark it flies to is ${stays ? "in sight" : "hidden"}`, $("#to").style.visibility === (stays ? "" : "hidden"));
    at(DUR.l - 0.01);
    check("fly: it lands on it", same(box(c), box($("#to"))), show(box(c)));
    check(`fly: the one in flight ${stays ? "fades" : "is whole"}`, stays ? eq(+getComputedStyle(c).opacity, 0.2, 0.01) : getComputedStyle(c).opacity === "1");
    await end();
    check("fly: it is gone and the mark is in sight", document.body.children.length === n && $("#to").style.visibility === "");
  }
  // A name and a price.
  stage(h("p", { id: "name" }, h("span", {}, "old")), h("p", { id: "price" }));
  $("#name").firstChild.textContent = "new";
  ticker($("#name"), "old");
  roll($("#price"), "≈ $0.061");
  roll($("#price"), "≈ $0.079", 1);
  check("roll: the price is the new one", calm ? $("#price").textContent === "≈ $0.079" : $$("#price .o").map((x) => x.textContent).join("") === "61");
  check(`ticker: the old name ${calm ? "is gone at once" : "leaves"}`, !!$("#name .out") === !calm);
  await end();
  check("the old name and figures are gone", $("#name").textContent === "new" && $("#price").textContent === "≈ $0.079" && !$(".rolling"));
  // Blocks of a column, and the small ones.
  const root = stage(h("div", {}, h("div", { class: "row" }), h("div", { class: "row", id: "after" }))).firstChild, fin = follow(root);
  root.firstChild.style.height = "90px";
  fin(true)();
  check(`follow: the block after ${calm ? "is there at once" : "goes along"}`, $("#after").getAnimations().length === (calm ? 0 : 1));
  await end();
  rise(root.children); spin(root, 0, 180); grow(root.children); fadeIn(root); placeSeg(h("div"));
  check(`rise, spin, grow and fadeIn ${calm ? "do nothing" : "move"}`, moving().length === (calm ? 0 : 6));
  await end();
  const times = (o) => { grow([root, root.firstChild, root.lastChild], o); return moving().map((a) => { const { delay, duration } = a.effect.getTiming(); return `${delay}+${duration}`; }).join(); };
  const plain = times();
  await end();
  check("grow: as said, or by the numbers a page gives", calm ? !plain : `${plain} ${times({ dur: DUR.m, step: 50, most: 80 })}` === "0+300,10+300,20+300 0+220,50+220,80+220", plain);
  await end();
}

// A name in a row becomes the heading of the page the row opens, and goes back.
async function carried() {
  const view = h("div", { class: "view" }), root = stage(h("style", {}, ".big {font: 700 40px/1.3 sans-serif;}"), view);
  root.style.position = "relative";
  const row = () => h("div", { class: "line dark", style: { padding: "300px 0 0 40px" } }, h("b", { id: "name", "data-k": "name", style: { font: "700 16px/1 sans-serif", display: "inline-block" } }, "Coding"), h("i", { id: "only" }, "only here"));
  const page = () => h("div", { class: "page" }, h("h1", { class: "big", style: { margin: "20px 0 0 200px" } }, "The ", h("a", { id: "name", href: "#" }, "Coding index")));
  const things = () => ["name", "only"].map((id) => [id, $(`#${id}`, view)]).filter(([, el]) => el);
  const go = (to) => { const fin = carry(root, things); view.replaceChildren(to()); const write = fin(true); view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR.s }); write(); };
  const copies = () => $$("[data-carry]", root), middle = (r) => (r.top + r.bottom) / 2, seen = (el) => Number(getComputedStyle(el).opacity);
  view.replaceChildren(row());
  const was = box($("#name", view));
  go(page);
  const is = box($("#name", view));
  if (calm) {
    check("carry: the page is there at once", !copies().length && !$("#name", view).getAnimations().length);
    return;
  }
  const [old, now] = copies();
  check("carry: only what is on both pages goes, as two copies over the page", copies().map((x) => x.dataset.carry).join() === "old,new" && copies().every((x) => x.parentNode === root) && old.textContent === "Coding" && now.textContent === "Coding index");
  at(0);
  check("carry: the old look starts from its place, whole", same(box(old), was) && seen(old) === 1 && seen(now) === 0, show(box(old)));
  check("carry: the new one starts there by its left edge and its middle", eq(box(now).left, was.left) && eq(middle(box(now)), middle(was)), show(box(now)));
  at(70);
  check("carry: they go together, each in its own size, and the one fades as the other comes", eq(box(old).left, box(now).left) && eq(middle(box(old)), middle(box(now))) && eq(box(old).height, was.height) && eq(box(now).height, is.height)
    && box(old).left > was.left + 1 && box(old).left < is.left - 1 && eq(seen(old) + seen(now), 1, 0.02));
  check("carry: the name of the page is not seen meanwhile, and the page comes in by itself", seen($("#name", view)) === 0 && view.getAnimations().length === 1);
  check("carry: a copy keeps the classes it stood in, and has no name of the page", !!$(".line.dark b", old) && copies().every((x) => $("[inert]", x) && !x.matches(NAMES) && !$$(NAMES, x).length));
  at(DUR.m - 0.01);
  const letters = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  check("carry: the new look lands on the name, letter on letter", same(box(now), is) && same(letters($("a", now)), letters($("#name", view))), `${show(letters($("a", now)))} ${show(letters($("#name", view)))}`);
  await end();
  check("carry: nothing is left of it", !copies().length && !moving().length && seen($("#name", view)) === 1);
  // The next change comes before they land.
  go(row);
  at(60);
  const half = $("#name", view);
  go(page);
  check("carry: another one ends the one on its way", copies().length === 2 && !half.getAnimations().length);
  land();
  check("carry: and so does land", !copies().length && !$("#name", view).getAnimations().length);
  await end();
  // One end of the way is off the screen.
  view.replaceChildren(row());
  const fin = carry(root, things);
  view.replaceChildren(page());
  view.style.paddingTop = "3000px";
  fin();
  check("carry: what is off the screen at either end does not go", !copies().length);
  await end();
}

check(`motion is ${calm ? "off" : "on"}`, motion() === !calm);
for (const part of [choice, arrows, moves, keeps, back, far, unfold, unfoldTall, unfoldTwice, options, carried, rest]) {
  try { await part(); } catch (e) { check(`${part.name}: ${e.stack}`, false); }
}
said.append("done\n");
