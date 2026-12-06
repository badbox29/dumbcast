# DumbCast — the news IQ forecast

> Actual IQ: 96. Feels like: 78. ⛈️ Stupidity Watch in effect.

A weather app for the news, covering the US for now: **World**, **National**, your **state**, and
**My Feeds** (your own RSS links). It reports two numbers:

- **Actual IQ** is computed once a day. Claude clusters the last 24 hours of news into events and
  scores the reasoning and decision-making in each one. The result is rolled up into a 70–120 index
  centered on 100. Tap it for the full report: biggest contributors, what pulled the score up or
  down, every event with its scores and sources, and what was set aside and why. See
  [METHODOLOGY.md](METHODOLOGY.md).
- **Feels like** is computed every hour. It measures how dumb the headlines *sound* compared with
  that area's normal, starting from Actual IQ: `Feels like = Actual IQ − 15 × z`.

**[▶ Try the demo](https://badbox29.github.io/dumbcast)** — it runs on sample data until you connect your own
Worker in ⚙︎ Settings → Connection.

No build tools, no npm, no framework. Static files on GitHub Pages and a Cloudflare Worker, set up
the same way as [Rounds](https://github.com/badbox29/rounds).

---

## Features

- **Saved locations**, each tied to a US state. Switch between World, National, State and My Feeds.
- **Weather-style readout:** Feels like, Actual IQ, condition and advisory, chance of hot takes,
  wind (the dominant kind of dumb), BS index, Florida Man index, a 24-hour chart, a 5-day outlook,
  and comparisons across tiers.
- **Headline aggregator:** the headlines behind each reading, color-coded, linked, and filterable by
  clickbait, absurdity, outrage, trivia or incoherence. Sort dumbest-first or smartest-first.
- **Actual IQ report** for World, US and each state, with the full method shown, plus a **trend chart**
  (30 days / 90 days / 1 year) with a 7-day trend line, ⚙ markers where the model, prompt or formula changed,
  and the latest measuring-stick check.
- **Sources card** on every tab: each outlet with its average headline dumbness over the past week.
- **Custom RSS/Atom feeds**, scored into a personal "My Feeds" reading. They never affect the
  official numbers.
- **Demo mode** with sample data whenever no Worker is connected.
- **Move to another device:** ⚙︎ → Copy setup gives one code with your locations, feeds and Worker URL;
  Paste setup on the other device adds them. Nothing is stored server-side.

---

## File structure

```
dumbcast/
├── index.html          # App shell, settings sheet, report sheet
├── css/styles.css      # All styles
├── js/app.js           # UI, Worker client, demo data
├── worker/worker.js    # Cloudflare Worker (deploy separately)
├── METHODOLOGY.md      # How Actual IQ is scored
└── README.md
```

---

## Setup

### 1. Create the Worker

1. In [dash.cloudflare.com](https://dash.cloudflare.com) open **Workers & Pages → Create → Create
   Worker**. Name it (e.g. `dumbcast`) and **Deploy**.
2. **Edit code**, paste the contents of `worker/worker.js`, and **Deploy** again. Note the URL,
   e.g. `https://dumbcast.your-subdomain.workers.dev`.

### 2. Create the D1 database

1. **Storage & Databases → D1 → Create**, named e.g. `dumbcast`. Leave it empty: the Worker
   creates its own tables on the first request.
2. Worker → **Settings → Bindings → Add → D1 database**. Variable name **exactly** `DB`, pick the
   database, **Deploy**.

### 3. Add Workers AI (recommended)

Worker → **Settings → Bindings → Add → Workers AI**, variable name **exactly** `AI`. This gives free
headline scoring for Feels like. The Worker picks a current model by itself (see `WORKERS_AI_MODEL` below). Without it, a
simple keyword scorer is used.

### 4. Set variables and secrets

Worker → **Settings → Variables and Secrets**:

| Variable | Type | Value |
|---|---|---|
| `ALLOWED_ORIGINS` | Text | `https://badbox29.github.io` |
| `ANTHROPIC_API_KEY` | Secret | A Claude API key from the Console org linked to your Max plan. Enables Actual IQ. |
| `ADMIN_TOKEN` | Secret | Any long random string. Protects `/api/admin/*`. |

`ALLOWED_ORIGINS` is the origin only, no path. Add `http://localhost:8080` (comma-separated) to
test locally.

In the [Claude Console](https://console.anthropic.com), **set a monthly spend limit** on that org.

Optional overrides (Text). The defaults are fine:

| Variable | Default | What it does |
|---|---|---|
| `WORKERS_AI_MODEL` | *(automatic)* | Normally leave unset. The Worker lists the current Workers AI text models through the `AI` binding, skips deprecated, reasoning, vision, code and LoRA models, and picks a mid-size instruct model (Mistral, Llama, Gemma or Granite first). If that model is retired or returns empty answers, it switches to the next one on its own. The choice is saved in D1 and shown in the app footer and admin output. Set this only to force a specific model; if it fails, automatic selection takes over. |
| `SCORER` | `workers-ai` (or `heuristic` without the AI binding) | Feels-like headline scorer: `workers-ai`, `claude` (Haiku, ~$8/mo with all states) or `heuristic` |
| `ACTUAL_MODE` | `batch` | `batch` (50% off, results within the hour), `sync` (instant, full price) or `off` |
| `ACTUAL_MODEL` | `claude-haiku-5-5` | Switch to `claude-sonnet-5-5` if the weekly audit says Haiku is off |
| `AUDIT_MODEL` | `claude-sonnet-5-5` | Model for the weekly audit |
| `ADD_RATE_LIMIT` | `20` | New states or feeds per IP per hour |
| `MAX_SCOPES` | `200` | Total areas and feeds the Worker will track |
| `FETCH_BUDGET` | `40` | Feed fetches per hourly run. Raise it on Workers Paid. |

### 5. Add the Cron Trigger

Worker → **Settings → Triggers → Cron Triggers → Add**, schedule **`7 * * * *`** (hourly, at minute
7). That one trigger drives everything:

- **Every hour:** fetch and score new headlines, and collect any finished Actual IQ batch.
- **From 5 AM Eastern:** submit the day's Actual IQ batch. States someone adds later in the day are
  picked up on the next hour.
- **Sundays:** headline-scorer calibration, plus a Sonnet re-score of three recent days to audit
  Haiku. About every 4 weeks, the locked reference days are re-scored to check for drift.

### 6. Publish the frontend

1. Push these files to a `dumbcast` repo. The `worker/` folder can stay; it isn't served as part of
   the app.
2. **Settings → Pages**: deploy from the `main` branch, root folder. The app will be at
   `https://badbox29.github.io/dumbcast/`.
3. Open the app, **⚙︎ → Worker**, paste your Worker URL, **Test**, then **Save**.

**No Worker URL is built into the code.** Each browser stores its own, so the same GitHub Pages
site can point at any DumbCast Worker. The URL lives in that browser's `localStorage` and is never
sent anywhere except the Worker itself. Until it's set, the app shows sample data. **Save** checks
both that the URL is a DumbCast Worker and that this site is in its `ALLOWED_ORIGINS`.

If someone else runs DumbCast from your Pages site against their own Worker, they add
`https://badbox29.github.io` to *their* Worker's `ALLOWED_ORIGINS`.

> **Shared origin:** apps under `badbox29.github.io` share one `localStorage`. DumbCast prefixes
> every key with `dumbcast:`, so it won't collide with Rounds or Refectory.

### 7. First data

Feels like starts as soon as someone opens the app. The first headline run happens when a state is
added, and then hourly after that. Actual IQ needs about a day of stored headlines, then arrives
after the next 5 AM Eastern run. To kick things off by hand:

```bash
W=https://dumbcast.your-subdomain.workers.dev; T=your-admin-token
curl -X POST $W/api/admin/run -H "Authorization: Bearer $T"          # fetch + score headlines now
curl -X POST $W/api/admin/actual -H "Authorization: Bearer $T" \
     -H 'content-type: application/json' -d '{}'                     # submit today's Actual IQ batch
curl -X POST $W/api/admin/actual -H "Authorization: Bearer $T" \
     -H 'content-type: application/json' -d '{"action":"poll"}'      # collect it (or let the cron do it)
```

For an instant number while testing, set `ACTUAL_MODE` to `sync`. It runs at full price, which is
still pennies.

---

## Cost

| Piece | Model | Estimate |
|---|---|---|
| Actual IQ | Haiku 5.5 via Batch API | about $0.003 per area per day. Roughly $1/mo for a handful of states, about $5/mo for all 50. |
| Weekly audit | Sonnet 5.5 | under $1/mo |
| Feels like | Workers AI | free tier |

Actual IQ only runs for World, US, and states someone has opened in the last 14 days. Check real
spending with `curl $W/api/admin/usage -H "Authorization: Bearer $T"`. If the weekly audit
(`curl $W/api/admin/calibration -H "Authorization: Bearer $T"`) keeps showing Haiku more than ~5
DICS points from Sonnet, set `ACTUAL_MODEL` to `claude-sonnet-5-5`. That costs
roughly $0.06 per area per day.

---

## Security model

- **CORS is locked to `ALLOWED_ORIGINS`.** Every API route except the health check returns `403`
  unless the request comes from a listed origin. Browsers on other sites can't use it. A script can
  forge an Origin header, so the next three items are the real limits.
- **Per-IP rate limit:** `ADD_RATE_LIMIT` brand-new states or feeds per hour. Re-opening an existing
  state is free and isn't counted.
- **Global caps:** `MAX_SCOPES` and `FETCH_BUDGET`. States are a fixed list of 51, so nobody can
  invent new places to bill you for.
- **Minimal public surface:** the open health check only confirms it's a DumbCast Worker; errors that
  aren't the user's fault return a generic message (details go to the Worker logs); the app doesn't show which
  models or services run the backend. Use `/api/admin/status` for that.
- **Admin routes** (`/api/admin/*`) need `Authorization: Bearer ADMIN_TOKEN` and are meant for
  curl, so they don't check Origin.
- **Custom feed URLs are SSRF-checked:** only http(s) on standard ports. IP literals and private
  TLDs are rejected, and every redirect hop is re-checked. Fetches time out after 6 s and responses
  are capped at 2 MB.
- **Feed text is untrusted.** Links must be http(s), text is rendered as text and never HTML, and
  headlines go to the model inside a delimited data block. The model's JSON is checked against a
  strict schema before anything is stored.
- **No accounts and no personal data server-side.** Saved places, feeds and the Worker URL live in
  the browser. If cross-device sync becomes worth having, Rounds' `auth.js` and its Worker routes
  drop in: guest by default, with token or Google as an upgrade.

---

## Worker routes

| Method | Route | Description |
|---|---|---|
| `GET` | `/`, `/ping`, `/api/health` | Health check (open CORS, no auth). Returns only `{ok, app}` |
| `GET` | `/api/forecast?scopes=us,st:GA&mine=feed:…` | Feels like + Actual IQ summary + headlines per area |
| `POST` | `/api/scopes` | Register a state (`{"kind":"state","state":"GA"}`) or feed (`{"kind":"feed","url":"…"}`) |
| `GET` | `/api/report?scope=st:GA[&day=YYYY-MM-DD]` | Full Actual IQ report |
| `GET` | `/api/trend?scope=us&days=30\|90\|365` | Daily Actual IQ, 7-day trend, measuring changes, latest drift check |
| `GET` | `/api/pulse?scope=us` | Timing study: weekday × hour (US Eastern) headline dumbness, last 120 days, each outlet compared with its own average |
| `GET` | `/api/calibration` | Headline-scorer drift + Haiku-vs-Sonnet audits |
| `POST` | `/api/admin/run` | Fetch + score headlines now (admin) |
| `POST` | `/api/admin/actual` | `{}` start today's Actual IQ, `{"action":"poll"}`, `{"action":"audit"}`, `{"action":"drift"}` (re-score the reference days now), or `{"force":true,"scopes":["us"],"reason":"…"}` to re-run (admin) |
| `GET` | `/api/admin/status` | Schedule heartbeat, scorer and chosen model, Actual IQ mode, areas with recent problems (admin) |
| `GET` | `/api/admin/usage` | Tokens and estimated cost, last 30 days (admin) |
| `POST` | `/api/admin/feeds` | Test candidate feeds from the Worker: `{}` (World, National, hand-picked states), `{"scope":"st:TX"}`, or `{"urls":[…]}` (admin) |
| `GET` | `/api/admin/calibration` | Same as `/api/calibration`, for curl (admin) |
| — | Cron `7 * * * *` | Hourly pipeline + daily Actual IQ + weekly audit |

## Data

D1 tables, all created automatically:

| Table | What it holds | Kept |
|---|---|---|
| `scopes` | World, `us`, `st:XX` states and `feed:…` custom feeds, with their feed URLs | Dormant after 14 days unrequested |
| `headlines` | Title, link, outlet, snippet, first/last seen | 7 days |
| `score_cache` | Feels-like scores per normalized headline | 30 days |
| `readings` | Hourly mean headline dumbness per area | 90 days |
| `pulse` | Timing study: new headlines per area, hour and outlet, with summed scores | About 13 months |
| `actual_runs` | Each daily scoring run: exact input, prompt, model, tokens, cost | Kept |
| `actual_events` | Every event: clusters, five dimension scores, confidence, impact, weight, inclusion and reason | Kept |
| `actual_days` | The published numbers. Re-runs add a revision; originals are never overwritten. | Kept |
| `actual_audits`, `calibration` | Weekly quality checks | Kept |
| `actual_reference`, `actual_drift` | Locked reference days and their monthly re-scores (is the measuring stick drifting?) | Kept |
| `settings` | Chosen Workers AI model, models marked unusable, and which candidate feed each source is using | Kept |
| `rate_limits` | Per-IP write timestamps | 1 day |

## News sources

DumbCast measures **mainstream** news, the headlines most people actually see, not the best-behaved news available.

| Area | Sources (fetched hourly) |
|---|---|
| World | BBC News, NPR, and the world desks of Fox News, ABC News, CBS News and NBC News. Google News World is a backup (it rarely answers Cloudflare). |
| National | Fox News, CNN, MS NOW, ABC News, CBS News, NBC News, NPR, PBS NewsHour |
| State, hand-picked (Georgia so far) | The statehouse newsroom, plus local TV newsrooms from different networks (Georgia: FOX 5 Atlanta, Atlanta News First, WSB-TV). News search is only a backup, fetched when those come back thin. |
| Other states | The statehouse newsroom (mostly the nonprofit States Newsroom network; CalMatters, CT Mirror, VTDigger, Civil Beat, Mississippi Today, WyoFile), plus Bing and Google News search |

Each tab's **Sources** card in the app lists its outlets with their average headline dumbness over the past week.

**How sources are defined:** in `worker.js`, each source is a name plus one or more candidate feed addresses
(`WORLD`, `NATIONAL`, `STATE_LOCAL`, `STATE_FEEDS`). Station sites move their feeds around, so the Worker tries
the candidates in order, remembers the first one that returns headlines, and moves on by itself if it stops
working. CNN stopped updating its own RSS feeds in 2024, so CNN comes from news search limited to cnn.com.

**Adding a state's local TV:** pick two or three local newsrooms from different networks (Wikipedia's lists
of ABC, CBS, NBC and Fox affiliates by market are a good start), add them to `STATE_LOCAL` with their candidate
feed URLs, deploy, and test them from the Worker:

```bash
curl -X POST $W/api/admin/feeds -H "Authorization: Bearer $T" -H 'content-type: application/json' -d '{}'
#   → every candidate for World, National and the hand-picked states: working or not, item count, newest story, sample titles
curl -X POST $W/api/admin/feeds -H "Authorization: Bearer $T" -H 'content-type: application/json' -d '{"scope":"st:TX"}'
curl -X POST $W/api/admin/feeds -H "Authorization: Bearer $T" -H 'content-type: application/json' -d '{"urls":["https://example.com/rss"]}'
```

Testing from the Worker matters: some sites block Cloudflare, and Google News often refuses it. A custom
domain doesn't help, because outbound requests still come from Cloudflare's IPs. Headlines that came through
Google are left out of Actual IQ, so its day-to-day input stays stable.

**Balance:** National pairs Fox with CNN and MS NOW and adds the three broadcast networks and public media.
Statehouse newsrooms focus on government decisions, which is what Actual IQ scores; the States Newsroom
network is generally seen as left-leaning, and local TV, the neutrality rules in the prompt, and the weekly
audit are the counterweights.

## Notes

- With many active states, feed fetches exceed the Workers **Free** plan's per-run subrequest
  limit, so states refresh every 2–3 hours instead of hourly. On Workers Paid, raise `FETCH_BUDGET`.
- Actual IQ uses headlines and snippets, not full articles. That's a deliberate tradeoff (paywalls,
  publisher terms, cost), and it shows up as lower confidence. The report says so.
- Bump the `?v=` on the CSS and JS links in `index.html` when you change those files, so browsers
  pick up the new versions.
