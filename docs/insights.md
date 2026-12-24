# Insights

Insights reads the health data you log and reports three kinds of
findings: alerts and warnings that need attention now, a weekly summary
of the last seven days, and trend lines that compare one stretch of
your data against an earlier stretch. The dashboard computes everything
from records already on your device, at the moment you open the page.

## What it Does

The dashboard shows, from top to bottom:

- Alerts: red cards for the most serious flags.
- Warnings: warm-toned cards for flags that call for a look soon.
- A calm "No active alerts or warnings" card when no flags fire.
- A Weekly Summary card with entry count, average sleep, flare days,
  and average pain level for the last seven days.
- A Trends card with BP trend, sleep trend, and per-medication BP
  effect insights, when enough data exists.
- A hint card when neither flags nor trends exist, telling you to log
  more BP readings and add medication start dates.

Trend cards in the warning range carry a small Warning badge beside the
title. Info-range trends carry no badge and use the standard card tone.

## How it Works

### Data Sources

On load, the dashboard fetches four sets of records in parallel: blood
pressure readings, medications, daily logs, and chronic symptoms. It
enriches each BP reading with a stage (Normal, Elevated, Stage 1 HTN,
Stage 2 HTN, or Hypertensive Crisis), a pulse pressure, a mean arterial
pressure, a positional note, and a suggestion. The insights engine then
runs on the enriched readings. The dashboard itself loads no conditions
list; a separate formula helper formats active condition names for
callers that supply them, and a guidance helper builds a short daily
note from energy, pain, mood, and daily state (pacing for high pain,
rest for low energy, a gentle line for a flare day). Neither helper
runs inside this dashboard.

### Alerts and Warnings (Flags)

Four checks produce flags, each with a severity of alert or warning:

- BP crisis (alert): the latest BP reading alone decides this check.
  Systolic over 180 or diastolic over 120 raises a BP CRISIS alert.
  An older crisis reading raises nothing once a newer reading exists,
  because only the newest reading feeds this check.
- Refill needed: active medications carry a "runs out" date. Zero or
  fewer days left raises an alert. Seven or fewer days left raises a
  warning. More than seven days, or no date, raises nothing.
- Flaring symptoms (warning): chronic symptoms with the status Active
  and Flaring raise a warning naming the severity and frequency.
- Review overdue (warning): symptoms other than Resolved raise a
  warning when the last review sits more than three months back, or
  when no review date exists at all.

Alerts sit in their own card above Warnings. Dismissed flags stay out
of view, and the dashboard draws no dismiss button, so a flag clears
when the underlying data changes: a new BP reading under the crisis
line, a refill recorded, a symptom restatus, a review date entered.

### Trends

Three trend checks compare averages over time:

- BP trend: needs at least four BP readings. The engine splits the
  readings, sorted by measurement time, into two halves and compares
  average systolic values. An increase over 5 percent carries the
  Warning badge. A decrease over 5 percent reads as an info trend.
- Sleep trend: needs at least eight daily logs with sleep hours
  recorded. The engine compares the average of the seven most recent
  sleep entries against the entries before them. A drop over 5 percent
  carries the Warning badge.
- Medication effect: for each active medication with a start date, the
  engine needs at least two BP readings before that date and two
  after. It reports the percent change in average systolic and
  diastolic values since you started the medication. Rising systolic
  values carry the Warning badge; falling values read as info.

### Weekly Summary

The summary counts daily logs from the last seven days and reports the
entry count, average sleep hours across entries that record sleep,
the number of Flare Day entries, and an average pain level on a 0-to-4
scale (No Pain 0 through Severe Pain 4). With no logs in the window,
the card states: "No data logged in the past 7 days."

### Why the Page Sits Empty on a Fresh Install

Every check above needs records before it can speak. A fresh install
has no BP readings for the crisis check or the trends, no medications
with run-out or start dates, no daily logs for the summary or the sleep
trend, and no chronic symptoms for the flare and review checks. The
page then shows the calm no-flags card, the empty Weekly Summary line,
and the hint card. That emptiness is the correct reading of an empty
record set, not a broken page. Each trend also enforces its own
minimum count, so a handful of readings still leaves Trends empty
until the count clears its bar.

## How to Use It

### Read the Dashboard

1. Open Insights.
2. Read Alerts first. An alert names the reading or medication behind
   it and the threshold involved.
3. Read Warnings next, and Trends for the longer pattern behind them.
4. Check the Weekly Summary for the shape of your last seven days.
5. Treat the page as a snapshot: it recomputes from stored records
   each time you open it.

### Feed the BP Trend

1. Log BP readings over time in the blood pressure section.
2. Record at least four readings. The trend compares the first half
   of the readings against the second half.
3. Reopen Insights to see the percent change in average systolic
   values.

### Feed the Sleep Trend

1. Log daily entries with sleep hours on as many days as you can.
2. Clear eight entries with sleep hours recorded.
3. Reopen Insights. The trend compares the latest seven sleep entries
   against the ones before them.

### Feed the Medication Effect Trend

1. Add each medication with its start date and Active status.
2. Keep logging BP readings before and after that start date.
3. Clear two readings on each side of the start date. The insight
   then reports systolic and diastolic percent changes.

### Clear a Flag at Its Source

1. BP crisis alert: take a fresh reading. The check reads the newest
   reading only.
2. Refill alert or warning: set a run-out date further out, or record
   the refill so the math moves past the threshold.
3. Flare warning: restatus the symptom when the flare settles.
4. Review warning: enter a current review date on the symptom.

## Good to Know

- Insights need logged data first. Empty Trends on a new install means
  the minimum counts stay unmet, not that the dashboard fails.
- The crisis check reads the latest BP reading only. A crisis reading
  followed by a normal one leaves no alert behind.
- Warning badges mark trend cards, not flag cards. Flags separate by
  card instead: Alerts in red, Warnings in warm tones.
- Thresholds are fixed in the engine: BP crisis at systolic over 180
  or diastolic over 120, refill warnings inside seven days, review
  warnings past three months, trend warnings past a 5 percent move.
- The page recomputes on open and holds no live feed. Data you add in
  another section appears here the next time you open Insights.
- The Weekly Summary always renders, even with an empty window. Its
  empty line is your cue to log the current week.
- Medication effect insights need an Active medication with a start
  date and readings on both sides. Paused or dateless medications
  produce no trend.
