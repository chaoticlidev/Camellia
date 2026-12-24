# Daily Log

The Daily Log is the once-a-day record of how you feel and function in
Camellia. You pick your energy, pain, mood, and daily state from fixed
lists, tag any symptoms that apply, add your sleep hours and quality, note
whether you took your medication, and write a short note in your own words.
It suits anyone who tracks a chronic condition across days and wants a
steady record built from the same questions each time.

The form talks back while you fill it in. A guidance line under the fields
reacts to the values you pick, so a hard day reads differently from an easy
one before you save anything.

## What it Does

- Records one Daily Log entry for today by default.
- Loads today's entry when one already exists, so reopening the screen
  edits the same entry instead of starting a second one.
- Stores energy, pain, mood, and daily state as single picks from fixed
  lists.
- Stores symptoms as a multi-pick from a fixed list.
- Stores sleep hours and sleep quality, with both fields optional.
- Stores a medication taken toggle and a free-text notes field.
- Shows a guidance sentence built from your current picks.
- Keeps a History list of past entries with edit and delete actions.
- Marks entries as Logged when you save them through the form, including
  entries that arrived as Auto-Generated placeholders from other parts of
  the app.

## How it Works

### The Fields

Every field except notes comes from the fixed option lists in the data
model. The lists are closed, which keeps entries comparable across days and
keeps reports based on this data consistent.

| Field | Values | Required |
| --- | --- | --- |
| Energy | High Energy, Normal Level of Energy, Normal to Low Energy, Low Energy All Day | One pick, preselected |
| Pain | No Pain, Barely Any Pain, Noticeable Pain, Limiting Pain, Severe Pain | One pick, preselected |
| Mood | Good Mood, I am Okay, Meh Mood, Not That Well, Awful Mood | One pick, preselected |
| Daily State | Baseline, Flare Day, Recovery, Appointment Day, Migraine, Menstrual, High Symptom Burden | One pick, preselected |
| Symptoms Today | Fatigue, Brain Fog, Dizziness, Headache, Nausea, Body Pain, Muscle Weakness, Fast Heart Rate, High Blood Pressure, Toilet Troubles, Nightmare | Zero or more picks |
| Sleep hours | A number from 0 to 24 in half-hour steps | Optional |
| Sleep quality | Poor Sleep, Slept Ok, Good Sleep | Optional |
| Medications Taken | Taken or Not Taken toggle | One state, starts untaken |
| Notes | Free text | Optional |

Energy has four levels. Pain and mood have five each. Daily State has seven
values, mixing ordinary days such as Baseline and Recovery with specific
situations such as Migraine and Appointment Day. Symptoms has eleven
values and accepts several picks at once. Tap a selected symptom again to
clear it.

There is no custom value in any list. A symptom outside the list goes in
Notes, in your own wording.

### Defaults and Saving

A fresh entry starts with Normal Level of Energy, No Pain, I am Okay, and
Baseline preselected, no symptoms picked, sleep left blank, and medication
set to Not Taken. Those defaults mean a quick save records a calm day.
Change every field that does not fit before you save.

Saving writes the entry to the daily log table in the local database. A new
entry gets a fresh id and a creation time; an edited entry keeps its id and
creation time and gains a new update time. The save also sets the entry
status to Logged in every case. History badges an entry Auto-Generated
until you open it and save it through the form, at which point the badge
goes away on the next History load.

After a save, the app broadcasts a database-updated signal so other screens
that read daily logs can reload their data.

### The Guidance Line

The guidance line updates as you change picks. It reads four fields only:
energy, pain, mood, and daily state. Symptoms, sleep, medication, and notes
play no part in it.

| Condition in your picks | Guidance covers |
| --- | --- |
| Pain is Limiting Pain or Severe Pain | A prompt to pace yourself, because pain is elevated |
| Energy is Low Energy All Day | A prompt to rest and cover essential tasks only |
| Daily State is Flare Day | A prompt to treat the day gently |
| Mood is Awful Mood | A slow-day prompt for a tough mood |
| None of the above | A general prompt for an ordinary day |

Several conditions can apply at once, and the guidance line joins the
matching prompts. The line is a fixed set of sentences chosen by these four
fields. It reads no other data and offers no medical direction.

### History

History lists every stored entry with its date and a short summary line:
energy, pain, and mood on the first line, daily state and sleep on the
second. Sleep shows n/a for hours and not rated for quality when those
fields are blank. Notes appear under the summary when present.

The list renders 50 entries at a time. A Show more button adds 50 more and
states how many remain. Edit loads the entry into the form. Delete asks for
confirmation and then removes the entry for good.

## How to Use It

1. Open the Daily Log screen.
2. Select your energy level in the Energy card.
3. Select your pain level in the Pain card.
4. Select your mood in the Mood card.
5. Select the value that fits today in the Daily State card.
6. Tap each symptom that applies in the Symptoms Today card. Tap again to clear one.
7. Enter your sleep hours in the Sleep card, using half hours such as 7.5 when needed.
8. Select a sleep quality value, or leave it unselected.
9. Select the Medications Taken toggle if you took your medication today.
10. Write anything worth remembering in the Notes card.
11. Read the guidance line and adjust your picks if it contradicts how you feel.
12. Select Save Entry. The button reads Saved until you change a field.
13. To fix an earlier day, select History, find the entry, and select Edit.
14. To remove an entry, select History, find the entry, select x, and confirm the deletion.

You can also select New in the header to clear the form back to its
defaults. New starts a fresh entry for today, so use it with care after you
have unsaved changes on screen, because the form holds no restore step.

## Good to Know

- The form has no date picker. A new entry always carries today's date. To
  correct a past day, open that entry from History and edit it; its date
  stays attached to the entry while you edit.
- Preselected values count as answers. Saving without touching a card
  records No Pain, I am Okay, Baseline, and Normal Level of Energy, and
  leaves medication as Not Taken. On a bad day that record understates how
  you felt.
- Sleep is the only numeric field. Leaving it blank stores no value, and
  History renders that blank as n/a. The hours input accepts values from 0
  to 24 in steps of 0.5.
- Saved entries cannot be recovered after deletion. The confirmation dialog
  is the last step before the row leaves the database.
- Editing an Auto-Generated entry changes its status to Logged on save.
  The entry keeps its values otherwise, so review every field before you
  save it as your own record.
- The closed lists keep wording steady across days, at a cost: fine
  differences between two pain levels, or a symptom with no matching label,
  land in Notes or nowhere. Notes carry no structure, so other screens
  treat them as plain text.
- The guidance line covers four fields and nothing else. A day with poor
  sleep and strong symptoms but ordinary picks still gets the general
  prompt.
- Two computed fields exist on the entry model, a sleep pattern and a
  guidance text. The form generates guidance on screen from your picks and
  stores neither computed field.
