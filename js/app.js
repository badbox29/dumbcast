/**
 * DumbCast — app
 * Talks to the DumbCast Worker (worker/worker.js). No Worker URL is built into the code: each browser
 * stores its own (Settings → Worker). Until one is set, the app runs on built-in sample data.
 */
"use strict";

// ---------------- config & state ----------------
const STATES = {AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"District of Columbia",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
const DIMS5 = { L: ["Logical coherence", .25], F: ["Evidence & facts", .25], D: ["Decision quality", .20], H: ["Intellectual humility", .15], C: ["Critical thinking", .15] };
const MAX_LOCS = 8, MAX_FEEDS = 10;
// The five kinds of dumb. `color` drives the category pills on headlines and the dots on the filter buttons.
const DIM = {
  c: { e: "🤡", n: "Clickbait", color: "#ff7ad9", wind: "Gusting clickbait off the headline desk" },
  a: { e: "🌪️", n: "Absurd", color: "#4fe3f0", wind: "Bizarre crosswinds out of Florida" },
  o: { e: "😡", n: "Outrage", color: "#ff6b5e", wind: "Outrage gusts off the opinion pages" },
  t: { e: "🥱", n: "Trivial", color: "#ffd166", wind: "Light trivia drifting in from social media" },
  x: { e: "🌀", n: "Incoherent", color: "#b39dff", wind: "Swirling word salad, direction unclear" },
};
// A headline gets a pill for every category it scored 2+ (of 3) on; a 3 gets the stronger "max" style.
const catPill = (k, score) => el("span", { class: "cat" + (score >= 3 ? " max" : ""), style: `--c:${DIM[k].color}`,
  title: `${DIM[k].n}: ${score} of 3` }, DIM[k].n);
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const WIDE = window.matchMedia("(min-width: 1000px)");
WIDE.addEventListener?.("change", () => { if (state.data) render(); });

const store = {
  get(k, d) { try { const v = localStorage.getItem("dumbcast:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("dumbcast:" + k, JSON.stringify(v)); } catch {} },
};
let state = {
  demo: false,
  locations: store.get("locations", null),
  feeds: store.get("feeds", []),
  sel: store.get("sel", 0),
  tier: (t => t === "local" ? "state" : t)(store.get("tier", "state")),
  filter: "all", sort: "dumb", showAll: false,
  data: null,
};

// ---------------- helpers ----------------
const $ = id => document.getElementById(id);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "style") n.setAttribute("style", v);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}
// replaceChildren() would print skipped (null) sections as the text "null"; drop them first.
const fill = (node, ...kids) => node.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
const safeHref = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const ago = ts => { if (!ts) return ""; const s = Date.now() / 1000 - ts; if (s < 90) return "just now"; if (s < 3600) return Math.round(s / 60) + "m ago"; if (s < 86400) return Math.round(s / 3600) + "h ago"; return Math.round(s / 86400) + "d ago"; };
const scoreColor = t => t <= 2 ? "#7cc4ff" : t <= 5 ? "#8fe3b0" : t <= 8 ? "#ffe27a" : t <= 11 ? "#ffad5c" : "#ff6b6b";

// Condition levels for a Feels like score: [emoji, label, advice, key]. The key tags the page
// (<html data-condition="watch">) and picks the level's artwork, if there is one.
function condition(f) {
  if (f >= 115) return ["🧠", "Brilliantly clear", "Rare conditions. Enjoy them while they last.", "clear"];
  if (f >= 105) return ["☀️", "Mostly lucid", "Pleasant thinking weather. Light sense in the forecast.", "lucid"];
  if (f >= 95)  return ["⛅", "Seasonal normal", "Typical levels of nonsense for this time of year.", "normal"];
  if (f >= 85)  return ["🌧️", "Scattered nonsense", "Keep a skeptic handy if you're heading online.", "scattered"];
  if (f >= 75)  return ["⛈️", "Stupidity Watch", "Conditions are favorable for hot takes. Limit exposure to comment sections.", "watch"];
  if (f >= 65)  return ["🌪️", "Stupidity Warning", "Dangerous levels of dumb observed. Shelter away from cable news.", "warning"];
  return ["☄️", "Extreme Stupidity Emergency", "Do not attempt to reason with anyone today.", "emergency"];
}
// Artwork per condition. Levels without art fall back to their emoji. Add a file to img/ and a line here.
// Off until the full set of seven is drawn. To turn on, uncomment the lines and add the files to img/.
const CONDITION_ART = {
  // clear: "img/clear.png",
  // lucid: "img/lucid.png",
  // normal: "img/normal.png",
  // scattered: "img/scattered.png",
  // watch: "img/watch.png",
  // warning: "img/warning.png",
  // emergency: "img/emergency.png",
};

function sky(f) {
  const stops = [[60,"#5a2e2e","#1e0f12"],[72,"#6b4a3a","#231a20"],[82,"#5b6475","#23293a"],[92,"#4f6f99","#1f3152"],[102,"#3a6fb5","#1c3561"],[115,"#47a0f0","#1d4f99"],[145,"#5fc0ff","#2a6dc4"]];
  const s = stops.find(x => f <= x[0]) || stops[stops.length - 1];
  document.documentElement.style.setProperty("--sky1", s[1]);
  document.documentElement.style.setProperty("--sky2", s[2]);
  document.querySelector('meta[name="theme-color"]').content = s[1];
}

// ---------------- API (live or demo) ----------------
// The Worker's ALLOWED_ORIGINS must include this site's origin (e.g. https://badbox29.github.io).
const workerUrl = () => (store.get("workerUrl", "") || "").trim().replace(/\/+$/, "");
async function api(path, opts) {
  if (state.demo) return Demo.handle(path, opts);
  const r = await fetch(workerUrl() + path, opts);
  const j = await r.json().catch(() => ({ error: "Bad response" }));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}
async function testWorker(base) {
  if (!safeHref(base)) return { ok: false, error: "Enter a full https:// URL" };
  try {
    const r = await fetch(base.replace(/\/+$/, "") + "/api/health", { signal: AbortSignal.timeout(5000) });
    const j = await r.json();
    return j && j.app === "dumbcast" ? { ok: true, info: j } : { ok: false, error: "That URL isn't a DumbCast Worker" };
  } catch (e) { return { ok: false, error: "Couldn't reach it: " + e.message }; }
}
async function detect() {
  const base = workerUrl();
  state.demo = !base || !(await testWorker(base)).ok;
  $("demo").hidden = !state.demo;
}
const register = body => api("/api/scopes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function ensureKeys() {
  // Locations store their server scope keys; (re)register anything missing.
  for (const L of state.locations) {
    if (!L.stKey) L.stKey = (await register({ kind: "state", state: L.state })).key;
  }
  store.set("locations", state.locations);
}

async function refresh() {
  try {
    await ensureKeys();
    const scopes = new Set();
    scopes.add("us");
    for (const L of state.locations) scopes.add(L.stKey);
    const qs = new URLSearchParams({ scopes: [...scopes].join(","), mine: state.feeds.map(f => f.key).join(",") });
    state.data = await api("/api/forecast?" + qs);
    // Server may have pruned a scope: re-register next round.
    let dirty = false;
    for (const L of state.locations) {
      if (state.data.scopes[L.stKey]?.missing) { L.stKey = null; dirty = true; }
    }
    if (dirty) { store.set("locations", state.locations); setTimeout(refresh, 500); }
    render();
  } catch (e) {
    $("main").replaceChildren(el("div", { class: "empty" }, "Couldn't reach the forecast: " + e.message));
  }
}

// ---------------- rendering ----------------
function current() {
  const L = state.locations[state.sel] || state.locations[0];
  const d = state.data; if (!d) return { L };
  const S = d.scopes;
  return {
    L,
    world: S.world,
    national: S.us,
    state: S[L.stKey],
    mine: d.mine,
  };
}

function render() {
  // location pills
  $("locs").replaceChildren(...state.locations.map((L, i) =>
    el("button", { class: "pill" + (i === state.sel ? " on" : ""), onclick: () => { state.sel = i; store.set("sel", i); state.showAll = false; render(); } }, L.label)));
  for (const b of $("tiers").children) b.classList.toggle("on", b.dataset.t === state.tier);

  const c = current();
  const r = c[state.tier];
  const main = $("main");
  const placeName = { world: "Planet Earth", national: "United States", state: STATES[c.L.state] || c.L.state, mine: "My Feeds" }[state.tier];
  if (state.tier === "mine" && (!r || r.empty)) return main.replaceChildren(hero0(placeName, "Add your own RSS feeds in ⚙︎ to get a personal news-diet forecast."));
  if (!r || r.pending) {
    schedulePendingRefresh();
    return main.replaceChildren(hero0(placeName, r?.hadProblem
      ? "The first reading hit a problem. It will be retried automatically; this page will update on its own."
      : "Taking the first reading… this usually takes under a minute. This page will update on its own."));
  }
  if (r.missing) return main.replaceChildren(hero0(placeName, "Re-registering this place…"));

  sky(r.feels);
  const [icon, cond, advice, condKey] = condition(r.feels);
  document.documentElement.dataset.condition = condKey;
  const art = CONDITION_ART[condKey];
  const trend = r.trend > 0 ? `↑${r.trend} in 3h` : r.trend < 0 ? `↓${-r.trend} in 3h (dumbening)` : "steady";
  const heroEl = el("section", { class: "hero" },
    el("div", { class: "place" }, placeName),
    el("div", { class: "sub" }, state.tier === "world" ? "Global headlines" : state.tier === "mine" ? `${state.feeds.length} feed${state.feeds.length === 1 ? "" : "s"}` : c.L.label),
    el("div", { class: "hero-main" + (art ? " has-art" : "") },
      art ? el("img", { class: "cond-art", src: art, alt: cond, onerror: e => { e.target.remove(); } }) : null, // missing file: just no art
      el("div", { class: "big" }, String(r.feels), el("small", {}, "Feels like"))),
    el("div", { class: "cond" }, `${icon} ${cond}`),
    actualButton(r),
    el("div", { class: "meta" }, `${r.feels24 != null ? "24h avg feels like " + r.feels24 + " · " : ""}${trend}`),
    r.baseline?.calibrating ? el("span", { class: "chip" }, calibrationLabel(r)) : null,
    el("div", {}, el("button", { class: "linkbtn", onclick: () => openGuide() }, "How to read this")),
  );

  const adv = el("div", { class: "card advisory", style: `border-left-color:${scoreColor(Math.round((100 - r.feels) / 3 + 5))}` },
    el("b", {}, r.feels < 85 ? `⚠️ ${cond} in effect` : `${icon} ${cond}`,
      el("button", { class: "qi", "aria-label": "What is this?", onclick: () => openGuide("conditions") }, "ⓘ")), el("span", {}, advice));

  const dom = Object.entries(r.dims || {}).sort((a, b) => b[1] - a[1])[0] || ["c", 0];
  const ex = tileExplain(r, dom);
  const tiles = el("div", { class: "tiles" },
    tile("hot", "Chance of hot takes", r.hotTakes + "%", "Headlines with strong outrage or bait", ex.hot),
    tile("wind", "Wind", Math.round(dom[1] * 15) + " mph", DIM[dom[0]].wind, ex.wind),
    tile("bs", "BS index", (r.dims.c * 10 / 3).toFixed(1), "Clickbait level, 0–10", ex.bs),
    tile("fm", "Florida Man index", (r.dims.a * 10 / 3).toFixed(1), "Absurdity of events, 0–10", ex.fm),
  );

  // Headlines live in their own column (#side): beside everything on wide screens, below the forecast on phones.
  fill(main, heroEl, adv, tiles, sparkCard(r), pulseCard(r), outlookCard(r), compareCard(c));
  const side = $("side"), keepScroll = side.scrollTop;
  fill(side, headlinesCard(r), sourcesCard(r)); side.hidden = false; side.scrollTop = keepScroll;
  showCronWarning();
  $("foot").textContent = [`Updated ${ago(r.updated)}`, state.data.scoredBy ? `scored by ${state.data.scoredBy}` : "", r.hadProblem ? "some sources didn't respond" : ""].filter(Boolean).join(" · ");
}

// If the Worker's Cron Trigger is missing or failing, nothing updates on its own. Say so plainly.
function showCronWarning() {
  const d = state.data, box = $("cronWarn");
  if (!box) return;
  const bad = d && !state.demo && d.cronOk === false;
  box.hidden = !bad;
  if (bad) box.textContent = d.lastCron
    ? `⚠️ The app's schedule last ran ${ago(d.lastCron)}. Check config.`
    : "⚠️ The app's schedule has never fired. Check config."
}

// While any area is still waiting for its first reading, check back every 20 s (up to ~5 min).
let pendingTimer = null, pendingTries = 0;
function schedulePendingRefresh() {
  if (pendingTimer || pendingTries >= 15) return;
  pendingTries++;
  pendingTimer = setTimeout(() => { pendingTimer = null; refresh(); }, 20000);
}

// "Calibrating 40% · using national normal": which history the reading is compared against until the area
// has enough of its own.
function calibrationLabel(r) {
  const b = r.baseline, pct = Math.round((b.progress || 0) * 100);
  const using = { prior: "a default normal", early: "its first few hours", us: "the national normal", world: "the World normal" }[b.from]
    || (b.from && b.from.startsWith("st:") ? "the state normal" : "a default normal");
  return r.kind === "mine" ? `Calibrating ${pct}% · measured against World, which is still filling in` : `Calibrating ${pct}% · using ${using}`;
}

function actualButton(r) {
  if (state.tier === "mine") {
    // My Feeds borrows World's Actual IQ as its starting point; tapping opens World's report.
    const w = r.borrowedActual;
    return w
      ? el("button", { class: "actual-btn", title: "Custom feeds aren't scored for reasoning, so My Feeds starts from World's Actual IQ", onclick: () => openReport("world", "World") },
          "Starting from World's Actual IQ ", el("b", {}, String(w.iq)), " ›")
      : el("div", { class: "meta" }, "Starts from 100 until World's first Actual IQ arrives");
  }
  if (!r.actual) return el("div", { class: "meta" }, state.data?.cronOk === false ? "Actual IQ: waiting on the app's schedule (see the notice above)" : "Actual IQ: the daily report arrives after 5 AM Eastern");
  const a = r.actual;
  return el("button", { class: "actual-btn", onclick: () => openReport(r.key, placeNameFor(r.key)) },
    "Actual IQ ", el("b", {}, String(a.iq)), ` · ${a.n} event${a.n === 1 ? "" : "s"} · ${a.confidenceLabel} confidence ›`);
}
const placeNameFor = k => k === "world" ? "World" : k === "us" ? "United States" : STATES[k.slice(3)] || k;

function hero0(place, text) {
  const side = $("side"); if (side) { side.hidden = true; side.replaceChildren(); }
  sky(100);
  return el("div", {}, el("section", { class: "hero" }, el("div", { class: "place" }, place), el("div", { class: "big" }, "—")), el("div", { class: "card empty" }, text));
}
// Tap (or click) a tile to flip it between its short label and a plain-English reading of the number.
// Desktop also gets the same text as a hover tooltip.
const tileFlip = new Set();
function tile(id, h, v, d, explain) {
  const on = tileFlip.has(id);
  const node = el("div", { class: "card tile" + (on ? " explain" : ""), role: "button", tabindex: "0", title: explain,
      "aria-label": `${h}: ${v}. ${explain}` },
    el("h3", {}, h, el("span", { class: "tap" }, on ? "tap to close" : "tap for meaning")),
    el("div", { class: "tile-v" }, on ? v : v), el("div", { class: "tile-d" }, on ? explain : d));
  const toggle = () => { on ? tileFlip.delete(id) : tileFlip.add(id); node.replaceWith(tile(id, h, v, d, explain)); };
  node.addEventListener("click", toggle);
  node.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  return node;
}
const h3q = (text, section) => el("h3", {}, el("span", {}, text), el("button", { class: "qi", "aria-label": "What is this?", title: "What is this?", onclick: e => { e.stopPropagation(); openGuide(section); } }, "ⓘ"));

function tileExplain(r, dom) {
  const n = r.headlines?.length || 0, pct = r.hotTakes;
  const level = v => v < 1 ? "barely any" : v < 2.5 ? "a little" : v < 5 ? "a moderate amount of" : v < 7.5 ? "a lot of" : "wall-to-wall";
  const bs = r.dims.c * 10 / 3, fm = r.dims.a * 10 / 3, mph = Math.round(dom[1] * 15);
  return {
    hot: `${pct}% of the ${n} current headlines scored 2+ (out of 3) on outrage or clickbait. ${pct === 0 ? "None are strongly baity or rage-y right now." : pct < 20 ? "A few spicy ones in an otherwise calm mix." : pct < 50 ? "A noticeable share is written to provoke." : "Most of the feed is written to provoke."}`,
    wind: `The strongest kind of dumb right now is ${DIM[dom[0]].n.toLowerCase()} ("${DIM[dom[0]].wind}"). Speed = its average score × 15, so 45 mph would be maxed out. ${mph < 5 ? "This is a faint breeze." : mph < 15 ? "A steady breeze." : mph < 30 ? "Gusty." : "Gale force."}`,
    bs: `Average clickbait across the current headlines, on a 0–10 scale. ${bs.toFixed(1)} means ${level(bs)} teasing, hype and "you won't believe" phrasing.`,
    fm: `Average absurdity of the events themselves (not the writing), on a 0–10 scale. ${fm.toFixed(1)} means ${level(fm)} bizarre goings-on.`,
  };
}

function sparkCard(r) {
  const pts = r.history || [];
  if (pts.length < 2) return null;
  const W = 300, H = 70, lo = Math.min(...pts.map(p => p.feels), 90) - 3, hi = Math.max(...pts.map(p => p.feels), 110) + 3;
  const x = i => (i / (pts.length - 1)) * W, y = f => H - ((f - lo) / (hi - lo)) * H;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.feels).toFixed(1)}`).join(" ");
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "spark");
  const base = document.createElementNS(NS, "line");
  Object.entries({ x1: 0, x2: W, y1: y(100), y2: y(100), stroke: "rgba(255,255,255,.3)", "stroke-dasharray": "4 4", "stroke-width": 1 }).forEach(([k, v]) => base.setAttribute(k, v));
  const path = document.createElementNS(NS, "path");
  Object.entries({ d, fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }).forEach(([k, v]) => path.setAttribute(k, v));
  svg.append(base, path);
  const fmt = ts => new Date(ts * 1000).toLocaleTimeString([], { hour: "numeric" });
  return el("div", { class: "card" }, h3q("Last 24 hours · dashed line = 100", "chart"), svg,
    el("div", { class: "spark-axis" }, el("span", {}, fmt(pts[0].ts)), el("span", {}, `low ${Math.min(...pts.map(p => p.feels))} · high ${Math.max(...pts.map(p => p.feels))}`), el("span", {}, "now")));
}

// "When is news dumbest?": weekday × hour heatmap (US Eastern) from the timing study.
// Cells stay blank until they have enough headlines behind them; until then the card says it's collecting.
const pulseCache = {};
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hourLabel = h => (h % 12 || 12) + (h < 12 ? " AM" : " PM");
function pulseCard(r) {
  if (!r.key || r.key.startsWith("mine") || r.key.startsWith("feed:")) return null; // My Feeds isn't collected
  const box = el("div", { class: "card pulse" }, h3q("When is news dumbest?", "pulse"));
  const hit = pulseCache[r.key];
  if (hit && Date.now() - hit.at < 30 * 60e3) { drawPulse(box, hit.data); return box; }
  box.append(el("div", { class: "tile-d" }, "Loading…"));
  api("/api/pulse?scope=" + encodeURIComponent(r.key))
    .then(d => { pulseCache[r.key] = { at: Date.now(), data: d }; box.replaceChildren(box.firstChild); drawPulse(box, d); })
    .catch(() => { box.replaceChildren(box.firstChild, el("div", { class: "tile-d" }, "Couldn't load the timing study right now.")); });
  return box;
}
function drawPulse(box, P) {
  const GOAL = 30, ready = P.days >= GOAL;
  const filled = P.cells.flat().filter(c => c.avg != null);
  // Color by distance from the area's overall average: blue = calmer than usual, warm = dumber.
  const color = c => {
    if (c.avg == null) return c.n ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.03)";
    const d = Math.max(-1, Math.min(1, (c.avg - P.avg) / 1.2));
    return d >= 0 ? `color-mix(in srgb, #ff6b5e ${Math.round(d * 85)}%, #6c8fc9)` : `color-mix(in srgb, #4fe3f0 ${Math.round(-d * 70)}%, #6c8fc9)`;
  };
  const info = el("div", { class: "pulse-info" }, "Tap a square for details.");
  const grid = el("div", { class: "pulse-grid" }, el("span", {}),
    ...Array.from({ length: 24 }, (_, h) => el("span", { class: "pulse-hr" }, h % 6 === 0 ? hourLabel(h).replace(" ", "").toLowerCase().replace("m", "") : "")));
  P.cells.forEach((row, d) => {
    grid.append(el("span", { class: "pulse-day" }, WEEK[d][0] + WEEK[d].slice(1, 2)));
    row.forEach((c, h) => {
      const label = `${WEEK[d]} ${hourLabel(h)} · ` + (c.avg != null ? `avg ${c.avg.toFixed(2)} of 15 (${c.n} headlines; overall ${P.avg.toFixed(2)})` : c.n ? `only ${c.n} headline${c.n > 1 ? "s" : ""} so far (needs ${P.minN})` : "no headlines yet");
      grid.append(el("button", { class: "pulse-cell", style: `background:${color(c)}`, title: label, "aria-label": label, onclick: () => { info.textContent = label; } }));
    });
  });
  let note;
  if (!ready) note = `Collecting · day ${P.days} of about ${GOAL}. Squares fill in once they have ${P.minN}+ headlines; read nothing into it yet.`;
  else if (filled.length) {
    const all = P.cells.flatMap((row, d) => row.map((c, h) => ({ c, d, h }))).filter(x => x.c.avg != null).sort((a, b) => b.c.avg - a.c.avg);
    const w = all[0], b = all[all.length - 1];
    note = `Dumbest: ${WEEK[w.d]} around ${hourLabel(w.h)}. Most sensible: ${WEEK[b.d]} around ${hourLabel(b.h)}. Based on ${P.days} days and ${P.headlines} headlines.`;
  }
  box.append(...[grid, info,
    el("div", { class: "pulse-legend" }, el("span", {}, "calmer"), el("i", {}), el("span", {}, "dumber than usual")),
    ready ? null : el("div", { class: "pulse-prog" }, el("i", { style: `width:${Math.min(100, Math.round(P.days / GOAL * 100))}%` })),
    el("div", { class: "tile-d", style: "margin-top:6px" }, note)].filter(Boolean));
}

function outlookCard(r) {
  const o = r.outlook || [];
  if (!o.length) return null;
  const rows = o.map(d => {
    const f = d.feels;
    const [ic] = f == null ? ["·"] : condition(f);
    const pct = f == null ? 0 : Math.max(4, Math.min(100, (f - 55) / 90 * 100));
    return el("div", { class: "outlook-row" }, el("span", {}, DAYS[d.dow]), el("span", {}, ic),
      el("div", { class: "bar" }, el("i", { style: `width:${pct}%;background:${f == null ? "transparent" : scoreColor(Math.round((100 - f) / 3 + 5))}` })),
      el("span", { class: "num" }, f == null ? "—" : f));
  });
  const hasAny = o.some(d => d.feels != null);
  return el("div", { class: "card" }, h3q("5-day outlook", "outlook"), ...rows,
    hasAny ? null : el("div", { class: "tile-d", style: "margin-top:6px" }, "Needs about a week of history. Check back soon."));
}

function compareCard(c) {
  const tiers = [["World", c.world], ["National", c.national], ["State", c.state], ["My Feeds", c.mine]].filter(([, r]) => r && r.feels != null);
  if (tiers.length < 2) return null;
  const mine = c[state.tier];
  const rows = tiers.map(([n, r]) => {
    const diff = r.feels - mine.feels;
    const rel = r === mine ? "you are here" : diff === 0 ? "same" : `${Math.abs(diff)} pt${Math.abs(diff) === 1 ? "" : "s"} ${diff > 0 ? "smarter" : "dumber"}`;
    return el("div", { class: "cmp" }, el("span", {}, `${condition(r.feels)[0]} ${n}`), el("span", {}, el("b", {}, r.feels), " ", el("em", {}, rel)));
  });
  return el("div", { class: "card" }, h3q("Compared to here", "compare"), ...rows);
}

function headlinesCard(r) {
  let list = (r.headlines || []).slice();
  const tagged = h => Object.keys(DIM).some(k => h[k] >= 2);
  if (state.filter === "news") list = list.filter(h => !tagged(h)); // "Just the news": nothing tagged as any kind of dumb
  else if (state.filter !== "all") list = list.filter(h => h[state.filter] >= 2);
  list.sort((a, b) => state.sort === "dumb" ? b.total - a.total : a.total - b.total);
  const fold = WIDE.matches ? 15 : 8; // more fit beside the forecast on desktop
  const shown = state.showAll ? list : list.slice(0, fold);
  const chip = (k, ...label) => el("button", { class: "pill" + (state.filter === k ? " on" : ""), onclick: () => { state.filter = k; state.showAll = false; render(); } }, ...label);
  const filters = el("div", { class: "filters" },
    el("button", { class: "pill sort", title: "Change sort order", onclick: () => { state.sort = state.sort === "dumb" ? "smart" : "dumb"; render(); } }, state.sort === "dumb" ? "Dumbest first ⇅" : "Smartest first ⇅"),
    chip("all", "All"), chip("news", el("span", { class: "dot", style: "--c:#8fe3b0" }), "Just the news"), ...Object.entries(DIM).map(([k, v]) => chip(k, el("span", { class: "dot", style: `--c:${v.color}` }), v.n)));
  const items = shown.map(h => {
    const href = safeHref(h.link);
    const badges = Object.keys(DIM).filter(k => h[k] >= 2).sort((a, b) => h[b] - h[a]).map(k => catPill(k, h[k]));
    const src = [h.source, ago(h.published), h.dupes ? `+${h.dupes} source${h.dupes > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
    // Low scores (0–2) are drawn quietly so the eye lands on the dumb ones. The whole row is the link.
    const quiet = h.total <= 2;
    return el(href ? "a" : "div", { class: "hl" + (quiet ? " quiet" : ""), ...(href ? { href, target: "_blank", rel: "noopener noreferrer" } : {}) },
      el("div", { class: "stripe", style: `background:${scoreColor(h.total)}` }),
      el("div", {}, el("div", { class: "t" }, h.title),
        el("div", { class: "src" }, src), badges.length ? el("div", { class: "badges" }, ...badges) : null),
      el("div", { class: "score", style: `--s:${scoreColor(h.total)}`, title: `Dumbness ${h.total} of 15` }, h.total));
  });
  // On a sober day "dumbest" undersells it: say so when nothing in view scores above 2.
  const calm = state.filter === "all" && list.length && list.every(h => h.total <= 2);
  const title = state.filter === "news" ? "Just the news" : calm ? "Today's headlines · remarkably sensible" : state.sort === "dumb" ? "Today's dumbest headlines" : "Today's smartest headlines";
  return el("div", { class: "card" }, h3q(`${title} · ${list.length}`, "headlines"), filters,
    items.length ? items : el("div", { class: "empty" }, state.filter === "news" ? "Not one headline made it through clean. Impressive, in its way." : "Nothing matches that filter. A rare clear sky."),
    list.length > fold ? el("button", { class: "more", onclick: () => { state.showAll = !state.showAll; render(); } }, state.showAll ? "Show fewer" : `Show all ${list.length}`) : null);
}

// The tab's sources: each outlet with its average dumbness per headline over the last week (0–15),
// dumbest first. Backups are news searches used only when the regular sources come back thin.
function sourcesCard(r) {
  let rows;
  if (r.kind === "mine") {
    const stats = new Map((r.feedStats || []).map(f => [f.key, f]));
    rows = state.feeds.map(f => ({ name: f.label, ...(stats.get(f.key) || { n: 0, avg: null }) }));
  } else rows = r.sources || [];
  if (!rows.length) return null;
  const main = rows.filter(x => !x.backup).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1)), backup = rows.filter(x => x.backup);
  const row = x => {
    const note = x.status === "down" ? "not responding" : x.status === "standby" ? "backup · not needed lately" : x.backup ? "backup" : x.n ? `${x.n} headline${x.n === 1 ? "" : "s"} this week` : "no headlines yet";
    const pct = x.avg == null ? 0 : Math.max(3, Math.min(100, x.avg / 6 * 100)); // 6+ of 15 fills the bar
    return el("div", { class: "src-row" + (x.backup || x.status === "down" ? " dim" : "") },
      el("div", { class: "src-name" }, x.name, el("small", {}, note)),
      el("div", { class: "bar" }, el("i", { style: `width:${pct}%;background:${x.avg == null ? "transparent" : scoreColor(Math.round(x.avg))}` })),
      el("span", { class: "num" }, x.avg == null ? "—" : x.avg.toFixed(1)));
  };
  return el("div", { class: "card sources" }, h3q(`Sources · ${main.length}`, "sources"),
    el("div", { class: "tile-d" }, "Average dumbness per headline over the past week (0–15), dumbest first."),
    ...main.map(row), ...backup.map(row));
}

// ---------------- Actual IQ report ----------------
function openSheetEl(id, open) { $(id).classList.toggle("open", open); $({ report: "reportBg", guide: "guideBg" }[id] || "sheetBg").classList.toggle("open", open); }
async function openReport(key, name) {
  $("reportTitle").textContent = `Actual IQ · ${name}`;
  $("reportBody").replaceChildren(el("div", { class: "empty" }, "Loading the report…"));
  openSheetEl("report", true);
  try { renderReport(await api("/api/report?scope=" + encodeURIComponent(key))); loadTrend(key, trendDays); }
  catch (e) { $("reportBody").replaceChildren(el("div", { class: "empty" }, e.message)); }
}
const fmtDay = d => new Date(d + "T12:00:00").toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
const dicsColor = d => d == null ? "rgba(255,255,255,.3)" : d >= 70 ? "#8fe3b0" : d >= 55 ? "#ffe27a" : d >= 40 ? "#ffad5c" : "#ff6b6b";

function renderReport(R) {
  const byIdx = new Map(R.events.map(e => [e.idx, e]));
  const contrib = (list, sign) => list.length ? list.map(c => el("div", { class: "contrib" },
    el("span", {}, c.title), el("em", {}, `${sign}${Math.abs(c.pull).toFixed(1)} IQ`))) : [el("div", { class: "hint" }, "None today.")];
  const evCard = e => {
    const meta = e.included
      ? `Impact ${"●".repeat(e.impact)}${"○".repeat(5 - e.impact)} · ${Math.round(e.confidence * 100)}% confidence · ${Math.round((e.weight / R.events.filter(x => x.included).reduce((a, x) => a + x.weight, 0)) * 100)}% of the day`
      : `Not counted: ${e.excludeReason}`;
    const dims = Object.entries(DIMS5).map(([k, [name]]) => {
      const v = e.scores[k];
      return el("div", { class: "dimrow" }, el("span", {}, name),
        el("div", { class: "bar" }, el("i", { style: `width:${v == null ? 0 : v}%;background:${dicsColor(v)}` })),
        el("span", { class: "num" }, v == null ? "n/a" : Math.round(v)));
    });
    const links = e.sources.map(s => { const h = safeHref(s.link); return el("li", {}, h ? el("a", { href: h, target: "_blank", rel: "noopener noreferrer" }, s.title) : s.title, s.source ? ` · ${s.source}` : ""); });
    return el("details", { class: "ev" },
      el("summary", {}, el("div", {}, el("div", { class: "t" }, e.title), el("div", { class: "m" }, meta)),
        el("span", { class: "pillscore", style: `background:${dicsColor(e.score)}` }, e.score == null ? "—" : Math.round(e.score))),
      e.summary ? el("p", {}, e.summary) : null,
      e.actors?.length ? el("div", { class: "m" }, "Actors: " + e.actors.join(", ")) : null,
      e.included ? dims : null,
      e.explanation ? el("p", {}, e.explanation) : null,
      e.uncertainties ? el("p", {}, el("b", {}, "Uncertain: "), e.uncertainties) : null,
      links.length ? el("ul", {}, links) : null);
  };
  const inc = R.events.filter(e => e.included), exc = R.events.filter(e => !e.included);
  fill($("reportBody"),
    el("div", { class: "lead" }, el("div", { class: "iq" }, R.iq ?? "—"),
      el("div", {}, el("b", {}, fmtDay(R.day)), el("small", {}, `DICS ${R.dics?.toFixed(1) ?? "—"} of 100 · ${R.n} events scored, ${R.excluded} set aside · ${R.confidenceLabel} confidence`))),
    R.summary ? el("p", {}, R.summary) : null,
    el("div", { id: "trendBox", class: "trend" }, el("div", { class: "hint" }, "Loading the trend…")),
    R.blendedWith != null ? el("p", {}, `Thin news day here, so ${Math.round(R.blendShare * 100)}% of this score leans on today's national reading (raw state score: ${(70 + R.rawDics / 2).toFixed(0)}).`) : null,
    R.revisions.length > 1 ? el("p", {}, `Revised ${R.revisions.length - 1}× today. Original: ${Math.round(R.revisions[0].iq)}. Reason: ${R.revisions[R.revisions.length - 1].reason || "re-run"}.`) : null,
    el("h4", {}, "Biggest contributors"), ...R.top.map(t => evCard(byIdx.get(t.idx))),
    el("h4", {}, "Pulling the IQ up"), ...contrib(R.positive, "+"),
    el("h4", {}, "Dragging it down"), ...contrib(R.negative, "−"),
    el("h4", {}, `All scored events · ${inc.length}`), ...inc.filter(e => !R.top.some(t => t.idx === e.idx)).map(evCard),
    exc.length ? el("h4", {}, `Set aside · ${exc.length}`) : null, ...exc.map(evCard),
    el("h4", {}, "How this is calculated"),
    el("p", {}, "Each news event with an identifiable decision-maker is scored 0–100 on logical coherence (25%), evidence (25%), decision quality (20%), intellectual humility (15%) and critical thinking (15%). Dimensions the reporting can't support are marked n/a and their weight is spread over the rest. Events are weighted by ln(1 + impact) × confidence; anything under 40% confidence is set aside. The weighted average is the DICS, and Actual IQ = 70 + DICS ÷ 2, so 60 → 100."),
    el("p", {}, "This scores reasoning reflected in the news, never people's intelligence, and applies the same rubric to every party, group and institution. It's satire with a methodology, built from headlines and snippets rather than full articles."),
    el("div", { class: "hint" }, `Scored by ${String(R.method.model || "").replace(/^claude-(\w)/, (m, c) => "Claude " + c.toUpperCase()).replace(/-(\d+)-(\d+)$/, " $1.$2")} · prompt ${R.method.promptVersion} · formula ${R.method.mappingVersion} · ${R.method.items} headlines in`));
}

// ---------------- Actual IQ trend ----------------
let trendDays = 90;
async function loadTrend(key, days) {
  trendDays = days;
  const box = $("trendBox"); if (!box) return;
  try { renderTrend(key, await api(`/api/trend?scope=${encodeURIComponent(key)}&days=${days}`)); }
  catch (e) { box.replaceChildren(el("div", { class: "hint" }, "Trend unavailable: " + e.message)); }
}

function driftNote(d) {
  if (!d) return "Measuring-stick check starts once a few reference days exist. The first check runs about a month in.";
  const when = new Date(d.ts * 1000).toLocaleDateString([], { month: "short", day: "numeric" });
  if (Math.abs(d.shiftIQ) < 1) return `Measuring stick steady: reference days re-scored ${when} came within ${d.typicalIQ} IQ of their original scores.`;
  return `Heads-up: reference days now score ${d.shiftIQ > 0 ? "+" : ""}${d.shiftIQ} IQ compared with when they were first scored (checked ${when}). Part of any recent change may be the measuring, not the news.`;
}

function renderTrend(key, T) {
  const box = $("trendBox");
  const ranges = el("div", { class: "ranges" }, ...[30, 90, 365].map(d =>
    el("button", { class: "pill" + (d === T.days ? " on" : ""), onclick: () => loadTrend(key, d) }, d === 365 ? "1 yr" : `${d} days`)));
  const head = el("div", { class: "trend-head" }, el("h4", {}, "Actual IQ over time"), ranges);
  const P = T.points || [];
  if (P.length < 2) {
    fill(box, head, el("div", { class: "hint" }, "The trend appears after a few days of Actual IQ."), el("div", { class: "hint drift" }, driftNote(T.drift)));
    return;
  }
  const NS = "http://www.w3.org/2000/svg", W = 340, H = 150, padL = 26, padR = 6, padT = 10, padB = 18;
  const lo = Math.floor(Math.min(95, ...P.map(p => p.iq)) - 2), hi = Math.ceil(Math.max(105, ...P.map(p => p.iq)) + 2);
  const t0 = Date.parse(P[0].day), t1 = Date.parse(P[P.length - 1].day) || t0 + 1;
  const x = day => padL + ((Date.parse(day) - t0) / Math.max(1, t1 - t0)) * (W - padL - padR);
  const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "trend-svg");
  const add = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text) n.textContent = text; svg.append(n); return n; };
  for (const v of [lo + (hi - lo) * 0.15, 100, hi - (hi - lo) * 0.15].map(Math.round)) {
    add("line", { x1: padL, x2: W - padR, y1: y(v), y2: y(v), stroke: "rgba(255,255,255," + (v === 100 ? ".35" : ".1") + ")", "stroke-dasharray": v === 100 ? "4 4" : "", "stroke-width": 1 });
    add("text", { x: padL - 4, y: y(v) + 3, "text-anchor": "end", class: "axis" }, String(v));
  }
  for (const c of T.changes || []) {
    add("line", { x1: x(c.day), x2: x(c.day), y1: padT, y2: H - padB, stroke: "#ffd27a", "stroke-dasharray": "2 3", "stroke-width": 1 });
    add("text", { x: x(c.day) + 3, y: padT + 8, class: "axis mark" }, "⚙");
  }
  const path = k => P.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  add("path", { d: path("iq"), fill: "none", stroke: "rgba(255,255,255,.35)", "stroke-width": 1.2 });
  for (const p of P) add("circle", { cx: x(p.day), cy: y(p.iq), r: P.length > 120 ? 1.2 : 2, fill: dicsColor((p.iq - 70) * 2) });
  add("path", { d: path("avg7"), fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" });
  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString([], { month: "short", day: "numeric" });
  add("text", { x: padL, y: H - 4, class: "axis" }, fmt(P[0].day));
  add("text", { x: W - padR, y: H - 4, "text-anchor": "end", class: "axis" }, fmt(P[P.length - 1].day));
  const detail = el("div", { class: "hint trend-detail" }, "Tap the chart for a day's details.");
  svg.addEventListener("click", ev => {
    const r = svg.getBoundingClientRect(), vx = ((ev.clientX - r.left) / r.width) * W;
    const p = P.reduce((a, b) => Math.abs(x(b.day) - vx) < Math.abs(x(a.day) - vx) ? b : a);
    const ch = (T.changes || []).find(c => c.day === p.day);
    detail.textContent = `${fmt(p.day)}: Actual IQ ${Math.round(p.iq)}, 7-day trend ${Math.round(p.avg7)} · ${p.n} events · ${Math.round(p.confidence * 100)}% confidence${p.blended ? " · leaned on national" : ""}${ch ? " · ⚙ " + ch.what : ""}`;
  });
  const first = P[0].avg7, last = P[P.length - 1].avg7, delta = Math.round((last - first) * 10) / 10;
  const summary = Math.abs(delta) < 1 ? `Flat over this period (7-day trend ${Math.round(last)}).`
    : `The 7-day trend went from ${Math.round(first)} to ${Math.round(last)} (${delta > 0 ? "+" : ""}${delta}).`;
  fill(box, head, svg,
    el("div", { class: "legend" }, el("span", {}, el("i", { class: "dot" }), " daily"), el("span", {}, el("i", { class: "bar7" }), " 7-day trend"), T.changes?.length ? el("span", {}, "⚙ measuring changed") : null),
    el("p", {}, summary), detail,
    T.changes?.length ? el("div", { class: "hint" }, "Measuring changes: " + T.changes.map(c => `${fmt(c.day)} (${c.what})`).join("; ") + ". Scores either side of a ⚙ aren't strictly comparable.") : null,
    el("div", { class: "hint drift" }, driftNote(T.drift)));
}

// ---------------- "How to read this" guide ----------------
const GUIDE = [
  ["tabs", "World, National, State, My Feeds", `<p>Each tab is a separate forecast. <b>World</b> and <b>National</b> are the same for everyone. <b>State</b> follows the location selected at the top (add more in ⚙︎). <b>My Feeds</b> scores the RSS feeds you added yourself. Custom feeds aren't scored for reasoning, so My Feeds is measured against World: World's normal, starting from World's Actual IQ. If World's Actual IQ is 96 and My Feeds feels like 84, your feeds read 12 points dumber than the world's news.</p>`],
  ["feels", "Feels like (the big number)", `<p>How dumb the <i>headlines</i> sound right now, compared with this area's normal over the last 14 days. It starts from the Actual IQ and moves 15 points for every standard deviation of extra (or less) headline dumbness, the way a weather "feels like" starts from the real temperature.</p><p>Every hour, each of the ~30 newest headlines is scored 0–3 on <b>clickbait</b>, <b>absurdity</b>, <b>outrage</b>, <b>triviality</b> and <b>incoherence</b>. "24h avg" is the day's average; the arrow shows the change over the last 3 hours.</p>`],
  ["actual", "Actual IQ", `<p>Once a day, Claude reads the last 24 hours of news for this area, groups it into events, and scores the <i>reasoning and decision-making</i> in each one: logic, evidence, decision quality, humility and critical thinking. The result is an index from 70 to 120 where 100 is ordinary competent reasoning. It's a fixed scale, so it can rise or fall over months.</p><p>Tap the Actual IQ pill for the full report: every event, its scores, sources, what pulled the day up or down, and the trend chart. It scores reasoning in the news, never anyone's intelligence, and uses the same rubric for every party and group. It's satire with a methodology.</p>`],
  ["calibrating", "Calibrating", `<p>A new area needs about 3 days of hourly readings to learn its own normal. Until then the chip shows progress, Feels like stays close to the Actual IQ, and it may borrow the national or World normal.</p>`],
  ["conditions", "Conditions and advisories", `<p>A weather-style label for the Feels like number:</p><ul><li>🧠 115+ Brilliantly clear</li><li>☀️ 105–114 Mostly lucid</li><li>⛅ 95–104 Seasonal normal</li><li>🌧️ 85–94 Scattered nonsense</li><li>⛈️ 75–84 Stupidity Watch</li><li>🌪️ 65–74 Stupidity Warning</li><li>☄️ under 65 Extreme Stupidity Emergency</li></ul><p>The sky color follows the same scale.</p>`],
  ["tiles", "The four tiles", `<p>All four come from the current headlines for this tab. Tap any tile for a plain-English reading of its number.</p><ul><li><b>Chance of hot takes:</b> share of headlines scoring 2+ (of 3) on outrage or clickbait.</li><li><b>Wind:</b> which kind of dumb is strongest, and how strong. Speed = that kind's average × 15 mph (45 is maxed out).</li><li><b>BS index:</b> average clickbait, 0–10.</li><li><b>Florida Man index:</b> how bizarre the events themselves are, 0–10.</li></ul>`],
  ["chart", "Last 24 hours", `<p>Feels like for each hourly reading over the past day. The dashed line is 100. Peaks are hours when the headlines got dumber than usual.</p>`],
  ["sources", "Sources", `<p>The outlets behind this tab and how dumb their headlines have been over the past week: the average headline score on the same 0–15 scale as the headline list. A bigger, warmer bar means dumber.</p><p>National is the main cable and broadcast newsrooms plus public media. A state tab uses that state's statehouse newsroom plus its local TV newsrooms where they've been set up, or news search where they haven't. A <b>backup</b> is a news search used only when the regular sources come back thin. "Not responding" means the outlet's feed didn't answer on the last hourly run; it's tried again every hour.</p>`],
  ["pulse", "When is news dumbest?", `<p>Each square is one hour of one weekday (US Eastern time). Its color shows how dumb the headlines that first appeared in that hour were, compared with this area's overall average: <b>blue</b> calmer, <b>red</b> dumber.</p><p>Every headline is compared with its own outlet's usual level first, so the map shows <i>when</i> news gets dumber, not just which outlets post at which hours. Squares stay blank until at least 8 headlines have landed in them, and the pattern only means something after about a month of collecting. Thin weekend and overnight newsroom staffing can show up here too.</p>`],
  ["outlook", "5-day outlook", `<p>Not a prediction of events: it's the average Feels like for each weekday over the last 4 weeks. Mondays and election weeks tend to have their own character. It needs about a week of history before it fills in.</p>`],
  ["compare", "Compared to here", `<p>The other tabs' Feels like next to this one. "6 pts dumber" means that tab's headlines currently feel 6 IQ points dumber than this one's.</p>`],
  ["headlines", "Headlines", `<p>The headlines behind the current reading, linked to the original stories. The number on the right is the headline's dumbness score, 0–15 (the five 0–3 scores added up):</p><div class="swatches"><span style="background:#7cc4ff">0–2</span><span style="background:#8fe3b0">3–5</span><span style="background:#ffe27a">6–8</span><span style="background:#ffad5c">9–11</span><span style="background:#ff6b6b">12–15</span></div><p>Colored tags show which kinds of dumb a headline scored 2 or more (of 3) on: <span class="cat" style="--c:#ff7ad9">Clickbait</span> <span class="cat" style="--c:#4fe3f0">Absurd</span> <span class="cat" style="--c:#ff6b5e">Outrage</span> <span class="cat" style="--c:#ffd166">Trivial</span> <span class="cat" style="--c:#b39dff">Incoherent</span>. A headline can carry several, and a bolder tag means it maxed out that category (3 of 3). Use the filter pills to show only one kind, or <b>Just the news</b> to hide everything tagged, and the dashed button to flip between dumbest-first and smartest-first. "+2 sources" means other outlets ran the same story.</p>`],
  ["report", "The Actual IQ report and trend", `<p><b>Biggest contributors</b> carry the most weight in the day's score (weight = importance × confidence). <b>Pulling up / dragging down</b> shows how many IQ points each event moved the day. Events without an identifiable decision-maker (storms, sports, accidents) or with thin reporting are <b>set aside</b> and listed with the reason.</p><p>The <b>trend chart</b> shows daily Actual IQ with a 7-day trend line. A ⚙ marks a change in the model, prompt or formula: scores on either side aren't strictly comparable. The note under the chart reports the latest check of whether the measuring itself has drifted.</p>`],
  ["sources", "Where the news comes from", `<p>National: NPR, CBS News, Fox News, PBS NewsHour and The Hill. States: that state's statehouse newsroom plus news search. World: BBC and NPR World. Google News is added when it responds, but it's left out of Actual IQ to keep that input steady.</p>`],
];
function openGuide(section) {
  if (!$("guideBody").childElementCount) {
    $("guideBody").replaceChildren(...GUIDE.map(([id, title, html]) => {
      const sec = el("section", { id: "g-" + id }, el("h3", {}, title));
      const body = document.createElement("div"); body.innerHTML = html; // fixed, trusted text from this file
      sec.append(body); return sec;
    }));
  }
  openSheetEl("guide", true);
  const target = section && $("g-" + section);
  if (target) {
    setTimeout(() => {
      target.scrollIntoView({ block: "start", behavior: "smooth" });
      target.classList.add("flash"); setTimeout(() => target.classList.remove("flash"), 1600);
    }, 260);
  } else $("guide").scrollTop = 0;
}

// ---------------- settings sheet ----------------
// Settings tabs: Locations, My Feeds, Connection, Devices. Opens on the last one used this session,
// or on Connection while the app is still showing sample data.
let settingsPane = null;
function showPane(p) {
  settingsPane = p;
  for (const b of $("stabs").children) { const on = b.dataset.p === p; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); }
  for (const sec of document.querySelectorAll("#sheet .spane")) sec.hidden = sec.dataset.p !== p;
}
$("stabs").addEventListener("click", e => { const p = e.target.closest("button")?.dataset.p; if (p) showPane(p); });
function openSheet(open, pane) {
  $("sheet").classList.toggle("open", open); $("sheetBg").classList.toggle("open", open);
  if (open) { showPane(pane || settingsPane || (state.demo ? "connection" : "locations")); renderSheet(); }
}
function renderSheet() {
  $("locList").replaceChildren(...state.locations.map((L, i) => el("div", { class: "row" },
    el("div", {}, L.label, el("small", {}, STATES[L.state] || L.state)),
    state.locations.length > 1 ? el("button", { onclick: () => { state.locations.splice(i, 1); state.sel = 0; store.set("locations", state.locations); store.set("sel", 0); renderSheet(); render(); } }, "Remove") : null)));
  $("feedList").replaceChildren(...(state.feeds.length ? state.feeds.map((f, i) => el("div", { class: "row" },
    el("div", {}, f.label, el("small", {}, f.url)),
    el("button", { onclick: () => { state.feeds.splice(i, 1); store.set("feeds", state.feeds); renderSheet(); refresh(); } }, "Remove"))) : [el("div", { class: "hint" }, "No custom feeds yet.")]));
}
function fillCountries() {
  $("fState").replaceChildren(...Object.entries(STATES).map(([cc, n]) => el("option", { value: cc }, n)));
  $("fState").value = "GA";
}
async function addLocation() {
  const msg = $("locMsg"); msg.className = "msg"; msg.textContent = "";
  if (state.locations.length >= MAX_LOCS) { msg.textContent = `Up to ${MAX_LOCS} locations.`; return; }
  const st = $("fState").value;
  const L = { id: Date.now(), label: $("fLabel").value.trim() || STATES[st], state: st };
  $("addLoc").disabled = true;
  try {
    L.stKey = (await register({ kind: "state", state: L.state })).key;
    state.locations.push(L); state.sel = state.locations.length - 1;
    store.set("locations", state.locations); store.set("sel", state.sel);
    msg.className = "msg ok"; msg.textContent = `Added ${L.label}. First reading coming up.`;
    $("fLabel").value = "";
    renderSheet(); refresh(); setTimeout(refresh, 20000);
  } catch (e) { msg.textContent = e.message; }
  $("addLoc").disabled = false;
}
async function addFeed() {
  const msg = $("feedMsg"); msg.className = "msg"; msg.textContent = ""; $("feedPreview").replaceChildren();
  if (state.feeds.length >= MAX_FEEDS) { msg.textContent = `Up to ${MAX_FEEDS} feeds.`; return; }
  const url = $("fFeed").value.trim();
  if (!safeHref(url)) { msg.textContent = "Enter a full http(s) URL."; return; }
  $("addFeed").disabled = true; msg.textContent = "Checking feed…";
  try {
    const r = await register({ kind: "feed", url, label: $("fFeedName").value.trim() });
    if (state.feeds.some(f => f.key === r.key)) { msg.textContent = "You already have that feed."; }
    else {
      state.feeds.push({ key: r.key, url, label: r.label || new URL(url).hostname });
      store.set("feeds", state.feeds);
      msg.className = "msg ok"; msg.textContent = `Added ${r.label}.` + (r.preview ? " Latest headlines:" : "");
      if (r.preview) $("feedPreview").replaceChildren(...r.preview.map(t => el("li", {}, t)));
      $("fFeed").value = ""; $("fFeedName").value = "";
      renderSheet(); refresh(); setTimeout(refresh, 20000);
    }
  } catch (e) { msg.textContent = e.message; }
  $("addFeed").disabled = false;
}

// ---------------- demo backend (used when no Worker is reachable) ----------------
const Demo = (() => {
  const POOL = [
    ["Central bank holds rates steady, signals patience on cuts", 0,0,0,0,0, "Reuters"],
    ["Ceasefire talks resume as aid convoys reach border crossing", 0,0,0,0,0, "AP"],
    ["Scientists map 3D structure of protein linked to antibiotic resistance", 0,0,0,0,0, "Nature"],
    ["City council approves budget for road repairs and new bus routes", 0,0,0,1,0, "Local Ledger"],
    ["Storm system expected to bring heavy rain to Southeast this weekend", 0,0,0,0,0, "Weather Desk"],
    ["Man arrested after riding lawn mower through bank drive-thru", 0,3,0,1,0, "WSB"],
    ["You won't believe what this star wore to the grocery store", 3,0,0,3,0, "Celeb Daily"],
    ["Lawmaker SLAMS opponent in fiery exchange that has internet furious", 2,0,3,1,0, "Politico-ish"],
    ["Fans react as influencer reveals she hasn't blinked in 3 days", 2,2,0,3,1, "ViralHub"],
    ["Officials announce delay of plan to reduce delays", 0,1,0,1,3, "Transit Times"],
    ["Raccoon steals entire tray of cookies from bakery, owner 'not even mad'", 0,3,0,2,0, "WXIA"],
    ["Experts say thing could happen, or might not, according to sources", 1,0,0,2,3, "Newsish"],
    ["This one weird trick will change how you microwave forever", 3,1,0,3,0, "LifeHax"],
    ["Pundit DESTROYS rival in 30 seconds — watch the meltdown", 3,0,3,2,0, "ClipNation"],
    ["Regional hospital opens new pediatric wing after three-year build", 0,0,0,0,0, "Herald"],
    ["Florida man tries to pay for tacos with live alligator", 0,3,0,2,0, "Sun Sentinel"],
    ["Election officials certify county results after routine audit", 0,0,0,0,0, "AJC"],
    ["Is your toaster spying on you? Here's why experts are worried", 3,2,1,1,1, "TechPanic"],
    ["New study finds moderate exercise linked to better sleep", 0,0,0,0,0, "Health News"],
    ["Internet erupts over celebrity's controversial sandwich order", 2,1,2,3,0, "PopWire"],
    ["Goat elected honorary mayor for third consecutive term", 0,3,0,2,0, "Small Town Gazette"],
    ["Shipping costs fall as port congestion eases", 0,0,0,0,0, "FT"],
    ["Man claims he is 'pretty sure' the moon follows his car", 1,3,0,2,1, "Odd News"],
    ["Senator's dog weighs in on infrastructure bill, staff confirm", 1,3,0,2,1, "The Hill-ish"],
  ];
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hashStr = s => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  function scope(key, label, kind, bias) {
    const rep = kind === "mine" ? null : report(key);
    seed = hashStr(key) % 2147483646 + 1;
    const t = Math.floor(Date.now() / 1000);
    const picks = POOL.map(p => ({ p, w: rand() + bias * (p[1] + p[2] + p[3] + p[4] + p[5]) / 15 })).sort((a, b) => b.w - a.w).slice(0, 18);
    const headlines = picks.map(({ p }, i) => {
      const [title, c, a, o, tt, x, source] = p;
      return { title, link: "https://news.google.com/search?q=" + encodeURIComponent(title), source, published: t - Math.floor(rand() * 20000), dupes: rand() > .8 ? 1 + Math.floor(rand() * 3) : 0, c, a, o, t: tt, x, total: c + a + o + tt + x };
    });
    const mean = headlines.reduce((s, h) => s + h.total, 0) / headlines.length;
    let feels = Math.max(55, Math.min(145, Math.round(100 - 15 * (mean - 3) / 1.2)));
    const previewFeels = { "#clear": 118, "#lucid": 108, "#normal": 100, "#scattered": 89, "#watch": 79, "#warning": 69, "#emergency": 60 }[location.hash];
    const history = Array.from({ length: 24 }, (_, i) => ({ ts: t - (23 - i) * 3600, feels: Math.round(feels + 10 * Math.sin(i / 3 + bias * 5) + (rand() - .5) * 6) }));
    history[23].feels = feels;
    const n = headlines.length, avg = k => headlines.reduce((s, h) => s + h[k], 0) / n;
    const actualIQ = rep ? rep.iq : null;
    if (actualIQ) {
      const shift = actualIQ - 100;
      history.forEach(h => h.feels += shift);
      feels += shift;
    }
    if (previewFeels && kind !== "mine") { // demo-only: #watch etc. shows a given condition level
      const d = previewFeels + (key === "world" ? 3 : key === "us" ? 0 : -2) - feels;
      history.forEach(h => h.feels += d); feels += d;
    }
    return {
      key, kind, label, updated: t - 600, raw: +mean.toFixed(2), feels,
      feels24: Math.round(history.reduce((s, h) => s + h.feels, 0) / 24), trend: feels - history[20].feels,
      baseline: { from: key, calibrating: false, progress: 1 }, history,
      actual: actualIQ ? { day: rep.day, iq: actualIQ, dics: rep.dics, n: rep.n, excluded: rep.excluded, confidence: rep.confidence, confidenceLabel: rep.confidenceLabel, blended: false, summary: "", revision: 1, top: [] } : null,
      outlook: [1, 2, 3, 4, 5].map(d => ({ dow: (new Date().getDay() + d) % 7, feels: Math.round(feels + (rand() - .5) * 24) })),
      dims: { c: avg("c"), a: avg("a"), o: avg("o"), t: avg("t"), x: avg("x") },
      hotTakes: Math.round(100 * headlines.filter(h => h.o >= 2 || h.c >= 2).length / n), headlines,
      sources: (DEMO_SOURCES[kind] || []).map(([name, backup]) => ({ name, backup: !!backup, status: backup ? "standby" : "ok",
        n: backup ? 0 : 20 + Math.floor(rand() * 120), avg: backup ? null : Math.round((0.4 + rand() * 2.2 + (/Fox|CNN|MS NOW|FOX 5|Atlanta News|WSB/.test(name) ? .6 : 0)) * 100) / 100 })),
    };
  }
  const DEMO_SOURCES = {
    world: [["BBC News"], ["NPR"], ["Fox News"], ["ABC News"], ["CBS News"], ["NBC News"], ["Google News", true]],
    us: [["Fox News"], ["CNN"], ["MS NOW"], ["ABC News"], ["CBS News"], ["NBC News"], ["NPR"], ["PBS NewsHour"]],
    st: [["Georgia Recorder"], ["FOX 5 Atlanta"], ["Atlanta News First"], ["WSB-TV"], ["Bing News search", true]],
  };
  const EVENTS = [
    ["Legislature passes budget after independent cost review", "State legislature", 78, 74, 76, 62, 72, .8, 4, "Lawmakers cited a nonpartisan fiscal analysis and amended the bill after it flagged a shortfall.", ""],
    ["Agency corrects jobs report after data error", "Labor statistics agency", 80, 85, 75, 88, 74, .85, 3, "The agency identified its own error, published the correction and explained the methodology change.", ""],
    ["Official claims crime 'doubled' without citing data", "City official", 35, 22, 40, 30, 32, .7, 2, "The claim contradicts published police statistics and no source was offered when reporters asked.", "Full remarks not available."],
    ["Council delays vote, citing missing traffic study", "City council", 70, 68, 72, null, 66, .65, 2, "Delaying until the study is done is a defensible process choice; humility not observable from coverage.", "Study timeline unclear."],
    ["Lawmakers trade accusations over shutdown deadline", "Congressional leaders", 42, 45, 38, 25, 40, .75, 5, "Statements from several sides contradicted earlier positions and leaned on claims without figures.", "Negotiations ongoing."],
    ["Court rejects lawsuit over procedural defect", "State court", 82, 80, 78, null, 76, .7, 3, "The ruling followed from the filing deadline; reasoning was laid out in the opinion summary.", ""],
    ["Company recalls heaters after early safety reports", "Manufacturer", 74, 72, 80, 70, 68, .6, 2, "Acting on early reports before injuries is sound risk management.", "Number of units unclear."],
  ];
  function report(key) {
    seed = hashStr("r" + key) % 2147483646 + 1;
    const evs = EVENTS.map(([title, actor, L, F, D, H, C, conf, impact0, explanation, unc], idx) => {
      let impact = impact0;
      const scores = { L, F, D, H, C };
      let s = 0, w = 0; for (const [k, [, wt]] of Object.entries(DIMS5)) if (scores[k] != null) { s += scores[k] * wt; w += wt; }
      const confidence = Math.max(.45, Math.min(.9, conf + (rand() - .5) * .3));
      if (key.startsWith("st:") && idx === 1) impact = 1; if (key === "world" && idx === 4) impact = 2;
      return { idx, title, summary: "", actors: [actor], sources: [{ title, source: "Sample Outlet", link: "https://news.google.com/search?q=" + encodeURIComponent(title) }],
        scores, score: s / w, confidence, impact, weight: Math.log(1 + impact) * confidence, included: true, excludeReason: null, explanation, uncertainties: unc };
    });
    evs.push({ idx: 7, title: "Storm causes power outages across region", summary: "", actors: [], sources: [], scores: {}, score: null, confidence: .9, impact: 3, weight: 0, included: false, excludeReason: "No decision-maker; weather event", explanation: "", uncertainties: "" });
    const inc = evs.filter(e => e.included), W = inc.reduce((a, e) => a + e.weight, 0);
    const dics = inc.reduce((a, e) => a + e.score * e.weight, 0) / W;
    const withC = inc.map(e => ({ idx: e.idx, title: e.title, score: Math.round(e.score), share: e.weight / W, pull: (e.weight / W) * (e.score - 60) * .5 }));
    return { scope: key, day: new Date().toISOString().slice(0, 10), revision: 1, revisions: [{ revision: 1 }], iq: Math.round(70 + dics / 2), dics, rawDics: dics,
      n: inc.length, excluded: 1, confidence: .7, confidenceLabel: "Medium", blendedWith: null, blendShare: 0,
      summary: "A mostly workmanlike day: institutions that showed their work scored well, while a few loud claims without evidence dragged the average down. (Sample data.)",
      top: [...withC].sort((a, b) => b.share - a.share).slice(0, 3), positive: withC.filter(c => c.pull > 0).sort((a, b) => b.pull - a.pull),
      negative: withC.filter(c => c.pull < 0).sort((a, b) => a.pull - b.pull), events: evs,
      method: { model: "demo", promptVersion: "dici-1.0", mappingVersion: "m1", items: 48 } };
  }
  async function handle(path, opts) {
    await new Promise(r => setTimeout(r, 150));
    if (path === "/api/scopes") {
      const b = JSON.parse(opts.body);
      if (b.kind === "state") return { key: `st:${b.state}`, label: STATES[b.state] };
      if (b.kind === "feed") return { key: "feed:" + hashStr(b.url).toString(16).padStart(16, "0").slice(0, 16), label: b.label || new URL(b.url).hostname, preview: ["(Demo) Headlines from this feed would appear here", "(Demo) The live version fetches and validates the feed"] };
    }
    if (path.startsWith("/api/report")) return report(new URLSearchParams(path.split("?")[1]).get("scope"));
    if (path.startsWith("/api/pulse")) {
      const key = new URLSearchParams(path.split("?")[1]).get("scope");
      seed = hashStr("p" + key) % 2147483646 + 1;
      const base = 1.1, cells = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => {
        const n = Math.round((h < 6 ? 6 : 18) * (d > 4 ? .7 : 1) + rand() * 10);
        const lift = (h >= 19 || h <= 1 ? .5 : h >= 6 && h <= 10 ? -.35 : 0) + (d > 4 ? .35 : 0) + (rand() - .5) * .3;
        return n >= 8 ? { n, avg: Math.round((base + lift) * 100) / 100 } : { n };
      }));
      return { scope: key, days: 34, since: Date.now() / 1000 - 34 * 86400, headlines: 2650, avg: base, minN: 8, cells };
    }
    if (path.startsWith("/api/trend")) {
      const qp = new URLSearchParams(path.split("?")[1]), days = Number(qp.get("days")) || 90, key = qp.get("scope");
      seed = hashStr("t" + key) % 2147483646 + 1;
      const points = [];
      for (let k = days - 1; k >= 0; k--) {
        const day = new Date(Date.now() - k * 86400e3).toISOString().slice(0, 10);
        const wave = 3 * Math.sin((days - k) / 9) - (days - k) * (days > 100 ? 0.012 : 0.03);
        points.push({ day, iq: Math.round((98 + wave + (rand() - .5) * 8) * 10) / 10, n: 8 + Math.floor(rand() * 10), confidence: .55 + rand() * .25, blended: key.startsWith("st:") && rand() > .7 });
      }
      points.forEach((p, i) => { const w = points.slice(Math.max(0, i - 6), i + 1); p.avg7 = Math.round(w.reduce((a, b) => a + b.iq, 0) / w.length * 10) / 10; });
      const cut = points[Math.floor(points.length * .6)].day;
      return { scope: key, days, points, changes: [{ day: cut, what: "prompt → dici-1.1" }],
        drift: { ts: Date.now() / 1000 - 5 * 86400, model: "claude-haiku-5-5", promptVersion: "dici-1.1", days: 6, shiftIQ: 0.4, typicalIQ: 0.7 } };
    }
    if (path.startsWith("/api/forecast")) {
      const q = new URLSearchParams(path.split("?")[1]);
      const keys = ["world", ...(q.get("scopes") || "").split(",").filter(Boolean)];
      const scopes = {};
      for (const k of keys) scopes[k] = scope(k, k, k.split(":")[0], k === "world" ? 0.15 : k === "us" ? 0.35 : 0.6);
      const feeds = (q.get("mine") || "").split(",").filter(Boolean);
      const wIQ = scopes.world?.actual?.iq;
      const mine = feeds.length ? { ...scope("mine:" + feeds.join(), "My Feeds", "mine", 0.4), history: [], outlook: [], feels24: null,
        borrowedActual: wIQ ? { from: "world", iq: wIQ } : null, feedStats: feeds.map((k, i) => ({ key: k, n: 15 + i * 9, avg: 1.2 + i * .8 })) } : { empty: true };
      return { now: Date.now() / 1000, scoredBy: "sample data", scopes, mine };
    }
    throw new Error("Not available in demo");
  }
  return { handle };
})();

// ---------------- boot ----------------
function selectTier(t, slide) {
  state.tier = t; store.set("tier", t); state.filter = "all"; state.showAll = false; render();
  if (slide) for (const m of [$("main"), $("side")]) { m.classList.remove("slide-l", "slide-r"); void m.offsetWidth; m.classList.add(slide); }
}
$("tiers").addEventListener("click", e => { const t = e.target.closest("button")?.dataset.t; if (t) selectTier(t); });

// Mobile: swipe left/right to move between tabs. Stops at the first and last tab (no wrap-around).
// Ignored while a sheet is open, and when the swipe starts on something that scrolls sideways or a form field.
const TIERS = ["world", "national", "state", "mine"];
let swipe = null;
document.addEventListener("touchstart", e => {
  swipe = null;
  if (WIDE.matches || e.touches.length !== 1 || document.querySelector(".sheet.open")) return;
  for (let n = e.target; n && n !== document.body; n = n.parentElement) {
    if (n.matches?.("input, select, textarea, .trend, svg")) return;
    if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;
  }
  const t = e.touches[0];
  swipe = { x: t.clientX, y: t.clientY, at: Date.now() };
}, { passive: true });
document.addEventListener("touchend", e => {
  if (!swipe) return;
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, ms = Date.now() - swipe.at;
  swipe = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy) || ms > 800) return; // not a deliberate sideways swipe
  const i = TIERS.indexOf(state.tier), j = Math.max(0, Math.min(TIERS.length - 1, i + (dx < 0 ? 1 : -1)));
  if (j !== i) selectTier(TIERS[j], dx < 0 ? "slide-l" : "slide-r");
}, { passive: true });
$("openSettings").onclick = () => openSheet(true);
$("demo").onclick = () => openSheet(true, "connection");
$("closeSettings").onclick = () => openSheet(false);
$("sheetBg").onclick = () => openSheet(false);
$("addLoc").onclick = addLocation;
$("addFeed").onclick = addFeed;
$("fWorker").value = store.get("workerUrl", "");
$("testWorker").onclick = async () => {
  const m = $("workerMsg"); m.className = "msg"; m.textContent = "Testing…";
  const r = await testWorker($("fWorker").value.trim());
  if (r.ok) { m.className = "msg ok"; m.textContent = "Connected. Save to use it (Save also checks that this site is allowed)."; }
  else m.textContent = r.error;
};
// ---------------- move setup between devices ----------------
// A setup code is "DUMBCAST1:" + base64url(JSON). It only holds what this browser already stores; scope keys
// are left out on purpose, since the other device registers its own with its Worker.
const SETUP_PREFIX = "DUMBCAST1:";
const b64url = str => btoa(unescape(encodeURIComponent(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

function setupCode() {
  return SETUP_PREFIX + b64url(JSON.stringify({
    v: 1,
    locations: state.locations.map(L => ({ label: L.label, state: L.state })),
    feeds: state.feeds.map(f => ({ url: f.url, label: f.label })),
    workerUrl: workerUrl() || undefined,
  }));
}

function readSetup(code) {
  const raw = String(code || "").trim().replace(/\s+/g, "");
  if (!raw.startsWith(SETUP_PREFIX)) throw new Error("That doesn't look like a DumbCast setup code.");
  let d;
  try { d = JSON.parse(unb64url(raw.slice(SETUP_PREFIX.length))); } catch { throw new Error("The setup code is incomplete or damaged. Copy it again."); }
  if (!d || d.v !== 1) throw new Error("Unsupported setup code version.");
  const locations = (Array.isArray(d.locations) ? d.locations : [])
    .filter(L => L && STATES[L.state]).map(L => ({ label: String(L.label || STATES[L.state]).slice(0, 40), state: L.state }));
  const feeds = (Array.isArray(d.feeds) ? d.feeds : [])
    .filter(f => f && safeHref(f.url)).map(f => ({ url: safeHref(f.url), label: String(f.label || "").slice(0, 80) }));
  const worker = d.workerUrl && safeHref(d.workerUrl) ? d.workerUrl.replace(/\/+$/, "") : "";
  return { locations, feeds, worker };
}

$("copySetup").onclick = async () => {
  const m = $("setupMsg"), code = setupCode();
  m.className = "msg";
  try { await navigator.clipboard.writeText(code); m.className = "msg ok"; m.textContent = `Copied: ${state.locations.length} location(s), ${state.feeds.length} feed(s)${workerUrl() ? " and the Worker URL" : ""}. Paste it on the other device.`; }
  catch {
    // Clipboard blocked (e.g. not https): show the code to copy by hand.
    $("pasteBox").hidden = false; $("fSetup").value = code; $("fSetup").select();
    m.textContent = "Couldn't reach the clipboard. The code is selected in the box; copy it from there.";
  }
};
$("showPaste").onclick = () => { $("pasteBox").hidden = !$("pasteBox").hidden; if (!$("pasteBox").hidden) $("fSetup").focus(); };

$("applySetup").onclick = async () => {
  const m = $("setupMsg"); m.className = "msg"; m.textContent = "";
  let s;
  try { s = readSetup($("fSetup").value); } catch (e) { m.textContent = e.message; return; }
  $("applySetup").disabled = true;
  try {
    // Worker URL first, if this device has none yet (never silently replaces one that's set).
    if (s.worker && !workerUrl()) {
      const t = await testWorker(s.worker);
      if (!t.ok) throw new Error(`The code's Worker didn't answer: ${t.error}`);
      store.set("workerUrl", s.worker); $("fWorker").value = s.worker;
      await detect();
    }
    // Locations: add any this device doesn't have (same state + name).
    let addedL = 0;
    for (const L of s.locations) {
      if (state.locations.length >= MAX_LOCS) break;
      if (state.locations.some(x => x.state === L.state && x.label === L.label)) continue;
      state.locations.push({ id: Date.now() + addedL, label: L.label, state: L.state, stKey: null });
      addedL++;
    }
    // Drop the starter "Atlanta, GA" if the code brought real locations and it was never customised.
    if (addedL && state.locations[0]?.id === 1 && s.locations.every(L => !(L.state === "GA" && L.label === "Atlanta, GA"))) state.locations.shift();
    store.set("locations", state.locations);
    // Feeds: register each with this device's Worker (feeds it already tracks cost nothing).
    let addedF = 0, failed = [];
    for (const f of s.feeds) {
      if (state.feeds.length >= MAX_FEEDS) break;
      if (state.feeds.some(x => x.url === f.url)) continue;
      try {
        const r = await register({ kind: "feed", url: f.url, label: f.label });
        if (!state.feeds.some(x => x.key === r.key)) { state.feeds.push({ key: r.key, url: f.url, label: r.label || f.label || new URL(f.url).hostname }); addedF++; }
      } catch (e) { failed.push(`${f.label || f.url}: ${e.message}`); }
    }
    store.set("feeds", state.feeds);
    state.sel = 0; store.set("sel", 0);
    m.className = failed.length ? "msg" : "msg ok";
    m.textContent = `Added ${addedL} location(s) and ${addedF} feed(s).` + (failed.length ? ` Couldn't add: ${failed.join("; ")}` : "");
    $("fSetup").value = ""; if (!failed.length) $("pasteBox").hidden = true;
    renderSheet(); await refresh();
  } catch (e) { m.textContent = e.message; }
  $("applySetup").disabled = false;
};

$("saveWorker").onclick = async () => {
  const m = $("workerMsg"), v = $("fWorker").value.trim().replace(/\/+$/, "");
  m.className = "msg"; m.textContent = "Checking…";
  if (v) {
    const t = await testWorker(v);
    if (!t.ok) { m.textContent = t.error; return; }
    try {
      const r = await fetch(v + "/api/forecast?scopes=us");
      if (r.status === 403) { m.textContent = `The Worker is up, but ${location.origin} isn't in its ALLOWED_ORIGINS.`; return; }
    } catch { m.textContent = `The Worker is up, but it blocked this site. Add ${location.origin} to ALLOWED_ORIGINS.`; return; }
  }
  // Scope keys are per Worker; forget them so they're registered with the new one.
  store.set("workerUrl", v);
  state.locations.forEach(L => { L.stKey = null; }); state.feeds = [];
  store.set("locations", state.locations); store.set("feeds", state.feeds);
  m.className = "msg ok"; m.textContent = v ? "Saved. Custom feeds were cleared; add them again on this Worker." : "Cleared. Showing sample data until a Worker is set.";
  await detect(); await refresh(); renderSheet();
};
fillCountries();
// Demo only: #watch, #warning, etc. switch the previewed condition level without a reload.
window.addEventListener("hashchange", () => { if (state.demo) refresh(); });
$("closeReport").onclick = () => openSheetEl("report", false);
$("closeGuide").onclick = () => openSheetEl("guide", false);
$("guideBg").onclick = () => openSheetEl("guide", false);
$("reportBg").onclick = () => openSheetEl("report", false);

(async () => {
  await detect();
  if (Array.isArray(state.locations)) state.locations = state.locations.filter(L => L && STATES[L.state]);
  if (!Array.isArray(state.locations) || !state.locations.length) {
    state.locations = [{ id: 1, label: "Atlanta, GA", state: "GA" }];
  }
  await refresh();
  setInterval(refresh, 15 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
