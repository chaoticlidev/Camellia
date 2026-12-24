# Boredom Checker

The Boredom Checker suggests one activity at a time when you want something
to do and deciding feels like too much work. It holds 20 built-in ideas,
filters them against today's energy and pain from your Daily Log, and picks
one at random from whatever fits. It suits low-energy moments in
particular: you open the screen, take the suggestion or ask for another,
and skip the browsing.

The checker runs entirely on this device. It makes no network requests and
uses no recommendation service. The pick is plain random selection over a
short local list.

## What it Does

- Shows a first suggestion as soon as the screen opens.
- Matches suggestions to today's energy and pain when a Daily Log entry
  exists for today.
- Falls back to a general mix when no entry exists for today.
- Serves a new pick each time you select Another one, avoiding an immediate
  repeat of the current suggestion when other options fit.
- Accepts your own activities into the suggestion pool.
- Lets you remove built-in suggestions you dislike, all at once or one at a
  time.
- Restores every built-in suggestion with one button after removals.
- Blocks duplicate entries by comparing normalized text.

Each suggestion shows its text and its category. Your own entries carry an
extra Yours marker.

## How it Works

### The Built-In List

The built-in list holds 20 activities across eight categories: Rest,
Music, Creative, Home, Movement, Social, Play, and Learn. Every activity
carries two tags that drive the filtering:

| Tag | Values | Meaning |
| --- | --- | --- |
| Energy | low, medium, high | How much the activity asks of you |
| Pain | any, avoid-severe, avoid-all | How the activity treats pain on the day |

Built-in activities use all three energy values and all three pain values.
Low-energy ideas include making a warm drink or listening to one favorite
song. High-energy ideas include dancing to three songs in a row and
rearranging a corner of your room.

### Matching to Your Daily Log

On open, the checker reads today's Daily Log entry. The header line then
names that entry's energy and pain values. With no entry for today, the
header says so and the checker works from default ranks instead of your
actual state.

Energy converts to a rank from 1 to 4, and pain converts to a rank from 1
to 5:

| Daily Log value | Rank |
| --- | --- |
| Energy: Low Energy All Day | 1 |
| Energy: Normal to Low Energy | 2 |
| Energy: Normal Level of Energy | 3 |
| Energy: High Energy | 4 |
| Pain: No Pain | 1 |
| Pain: Barely Any Pain | 2 |
| Pain: Noticeable Pain | 3 |
| Pain: Limiting Pain | 4 |
| Pain: Severe Pain | 5 |

Unknown or missing energy counts as rank 3. Unknown or missing pain counts
as rank 1. That pairing matters on a day with no log entry: the checker
acts as if energy is normal and pain is absent, which admits medium and
high energy activities and every pain tag except avoid-all at rank 3 or
below. The header warns you that no log exists for today. Logging today
first gives a tighter match.

An activity passes the filter when both tags allow it:

| Tag | Rule |
| --- | --- |
| Energy low | Always allowed |
| Energy medium | Allowed at energy rank 2 or higher |
| Energy high | Allowed at energy rank 3 or higher |
| Pain any | Always allowed |
| Pain avoid-severe | Allowed at pain rank 3 or lower |
| Pain avoid-all | Allowed at pain rank 2 or lower |

In plain terms, a Low Energy All Day with Severe Pain leaves only low
energy activities tagged any. A Normal Level of Energy day with No Pain
admits the full visible list. Your own activities always pass, because they
enter the pool as low energy and any pain.

### Picking a Suggestion

The picker filters the visible pool, drops the current suggestion when at
least one other activity fits, and selects at random from what remains.
Random picks repeat over time. With a small pool, the same few ideas
surface often, and a run of Another one selections can feel repetitive even
though each pick comes from the full filtered pool.

When nothing fits, the card shows a rest message instead of an activity,
and the button reads Suggest something. Resting counts as a valid outcome
in the checker, not as an error.

### Your Own Ideas and Removals

Your own activities store in the `camellia-boredom-custom` setting as a
JSON list, with a localStorage mirror beside the database value. Removed
built-in suggestions store their ids in the `camellia-boredom-hidden`
setting. Both settings stay on this device.

Adding an idea checks it against every visible activity, built-in and
custom alike. The comparison lowercases the text, removes punctuation, and
collapses runs of whitespace, so case and spacing differences still count
as duplicates. A match shows a warning and adds nothing.

Removal works differently for the two groups. Removing one of your ideas
deletes it from your list for good. Removing a built-in suggestion hides
its id, and the Restore removed suggestions button clears the whole hidden
list at once. No per-item restore exists. If the current suggestion leaves
the pool through either path, the card clears until you ask for another
suggestion.

## How to Use It

1. Open the Boredom Checker.
2. Read the header line. Note whether it names today's energy and pain, or
   tells you to log today first.
3. Read the first suggestion on the card.
4. Select Another one to draw a different suggestion from the fitting pool.
5. Select Suggest something when the card shows the rest message.
6. To add your own idea, type it in the Your own ideas field and select Add.
7. To remove one of your ideas, select x beside its text in that list.
8. To drop a built-in suggestion, select x beside it under All built-in
   suggestions.
9. To bring built-in suggestions back, select Restore removed suggestions.
10. To tighten the match on a given day, open the Daily Log, save today's
    entry, then reopen the Boredom Checker.

Step 10 matters. The checker reads the Daily Log once when the screen
opens. Saving a log entry while the checker stays open does not update the
header line or the pool until you reopen the screen.

## Good to Know

- The match reads energy and pain only. Mood, symptoms, daily state, and
  sleep from today's entry play no part in the filter.
- A missing log entry defaults to normal energy and no pain. On a bad day
  with no entry saved, the pool stays wide and can include activities that
  demand more than you have. Save today's log first when that risk matters.
- Your own ideas always pass the filter. An idea with a high physical cost
  still appears on a severe pain day, because custom entries carry fixed
  low and any tags with no editing path for those tags. Keep custom ideas
  gentle, or remove the ones that mislead you on hard days.
- Duplicate checks cover visible activities only. A built-in suggestion you
  hid no longer blocks a custom entry with the same normalized text, and
  restoring built-ins afterwards brings both copies into the pool.
- Hiding built-ins is reversible in bulk only. Restore clears every hidden
  id together, including ones you meant to keep hidden.
- Removing your own idea has no undo. Type it again to bring it back.
- The picker avoids repeating the current suggestion only when the pool
  holds more than one fitting activity. A pool of one repeats that single
  activity on every draw.
- The random pick draws from the whole filtered pool each time. Short runs
  of similar results are normal with a pool of 20.
- Custom text is stored as typed, apart from the trimmed copy at add time.
  Long entries display in full in the suggestion card and in the Your own
  ideas list.
