# DumbCast Actual IQ — Daily Intellectual Climate Index (DICI)

**Prompt version `dici-1.0` · Mapping `m1`**

DumbCast IQ is a satirical index of the reasoning quality reflected in the day's news. It does not
measure human intelligence, any individual's IQ, or the intelligence of a population. The scale is
fictional and isn't calibrated against any psychometric test.

The goal is a score that is consistent, explainable, and grounded in evidence. It should evaluate
the reasoning and decisions in reported events, not the political, ideological, or cultural
positions involved.

## Intake

- **Window:** the last ~24 hours of headlines that the hourly pipeline stored for the scope (World,
  US, or a state). That's up to 60 items, with widely covered stories first.
- **Stable inputs:** Google News items are left out of Actual IQ, since Google answers Cloudflare only
  intermittently and would change the input mix from day to day. When a story arrives from both Google and a
  direct feed, the direct copy is kept. Google still counts toward Feels like.
- **Sources:** mainstream outlets. National: Fox News, CNN, MS NOW, ABC, CBS, NBC, NPR and PBS NewsHour.
  States: a statehouse newsroom plus local TV newsrooms where they've been hand-picked, or news search
  where they haven't. Sports, weather and crime-blotter items rarely qualify as reasoning events, so
  mainstream feeds don't drag Actual IQ around; they show up in Feels like, where they belong. See the README.
- **Per item:** outlet, headline, and snippet. Search-feed snippets often list related coverage from
  other outlets, which helps show corroboration.
- **Full article text is not used.** That's a deliberate tradeoff for paywalls, publisher terms, and
  cost. The model is told to lower its confidence and to exclude events it can't evaluate.
- A scope with fewer than 8 items is skipped for the day and recorded as skipped.

## Event processing (Claude Haiku 5.5)

1. **Cluster** items into underlying events, one per real-world happening. Each item belongs to at
   most one event.
2. **Qualify.** An event qualifies only if identifiable actors made documented statements, claims,
   decisions, or actions that can be evaluated. Disasters, accidents, sports, obituaries, weather,
   and crime-blotter items are excluded unless the reporting documents an actor's response. When it
   does, the response is what gets scored.
3. **Score** each qualifying event from 0 to 100 on five dimensions:

| Dimension | Weight | What it looks at |
|---|---|---|
| L: Logical coherence | 25% | consistency; conclusions follow from premises; actions match stated aims |
| F: Evidence & factual integrity | 25% | grounding in evidence; no distortion; appropriate qualification |
| D: Decision quality | 20% | consequences, risks, tradeoffs, and alternatives, judged on the *process* with the information available at the time, not the outcome |
| H: Intellectual humility | 15% | acknowledging uncertainty and error; responsiveness to contrary evidence |
| C: Critical thinking | 15% | context, alternative explanations, avoiding oversimplification |

Scale: 90–100 exceptional · 80–89 very good · 70–79 good · 60–69 reasonable with deficiencies ·
50–59 mixed · 40–49 weak · 30–39 poor · 20–29 very poor · 10–19 exceptionally poor · 0–9
indefensible. Scores below 30 or above 90 need documented support in the explanation.

**Not assessable:** a dimension the reporting gives no observable basis for is scored `null`, which
is common for humility. Its weight is spread over the remaining dimensions. If under 50% of the
total weight is assessable, the event is set aside.

4. **Confidence (0–1)** reflects reporting quality, independent corroboration, attribution, and
   completeness. Headline-and-snippet evidence rarely justifies more than 0.8.
5. **Impact (1–5)** is significance, judged independently of reasoning quality.

## Math

```
Event score   = Σ(dimension × weight) over assessable dimensions ÷ Σ(their weights)
Event weight  = ln(1 + impact) × confidence
Included if   qualifies, score is assessable, and confidence ≥ 0.40
DICS          = Σ(event score × event weight) ÷ Σ(event weight)      (included events only)
DumbCast IQ   = 70 + 0.5 × DICS                                     (DICS 60 → IQ 100; range 70–120)
```

**State days are steadied toward national.** A state with only a few qualifying events can swing
wildly on one silly zoning fight. To prevent that, state DICS is blended with the same day's US
DICS using a fixed pseudo-weight of 2.0:

```
State DICS = (Σ(score × weight) + 2.0 × US DICS) ÷ (Σ weight + 2.0)
```

On a busy day the blend barely matters. On a thin day it matters a lot. The report shows both the
blend share and the raw state score.

**Contributors.** An event's pull on the IQ is `(weight ÷ Σweight) × (score − 60) × 0.5`, in IQ
points relative to 100. Positive contributors pull the score up and negative ones drag it down. The
"biggest contributors" are the events with the largest share of the day's weight.

## Neutrality controls (in the prompt)

- Evaluate reasoning, not positions. Apply the identical rubric to every party, nation, religion,
  group, institution, and person.
- Don't penalize controversial or unpopular positions, and don't reward mainstream ones.
- Distinguish factual error from reasonable disagreement, bad outcomes from bad decisions, and
  documented actions from speculation about motives.
- Never infer the intelligence, personality, or mental traits of individuals.
- Every score comes with a short explanation and its uncertainties, and these are shown to users.

## Quality checks

- **Weekly audit:** Claude Sonnet 5.5 re-scores three recent days from the identical stored input.
  The DICS gaps are published at `/api/calibration`. Consistent gaps over about 5 points mean the
  daily model should be upgraded.
- **Planned:** a paired calibration set of mirrored events across political sides, to detect
  asymmetric scoring.

## Is the measuring stick drifting?

Actual IQ is an absolute scale. A 100 always means DICS 60 under the rubric, so if the reasoning in the news
improves over a year, the number should rise. That's the point. What must not change silently is the
*measurement*. The model, prompt, formula and source mix can all shift scores for identical news.

- **Version markers:** every day records its model, prompt version and mapping version. The trend chart puts a
  ⚙ wherever one changes. Scores on either side of a marker aren't strictly comparable.
- **Reference set:** the first three World and US days scored from 20+ headlines are locked in as reference
  days. Their exact inputs are stored. About every four weeks, they're re-scored with the current model and
  prompt. A consistent shift means the measuring changed, not the news. The trend chart and
  `/api/admin/calibration` show the latest check (e.g. "reference days within 0.7 IQ of their original
  scores").
- **What to do about a shift:** if it's more than about 1–2 IQ, note it and consider starting a new mapping
  version, or apply a documented offset. Never rewrite old days.

## Reproducibility

Each run stores:
- the exact input items and the full user prompt
- the model, prompt version, and mapping version
- every event with its clusters, dimension scores, confidence, impact, weight, inclusion decision
  and reason, explanation, and sources
- token usage and estimated cost

Day results are versioned. A re-run adds a new revision with a reason, and the original is
preserved.

## Known limitations and planned tuning

- LLM ratings tend to cluster in the 55–70 range, which would keep the IQ near 98–105 on most days.
  After 2–4 weeks of data, the mapping (`m1`) may be widened so ordinary days visibly differ. Any
  change gets a new mapping version.
- Haiku is the cheapest capable model. The weekly audit decides whether it's good enough.
- Snippet-level input limits depth. Confidence is capped in practice, and borderline events are set
  aside rather than guessed at.
