# Reminders

Reminders fire in-app toasts at the date and time you set. You create
them by hand as medication, appointment, or custom reminders, and the
list keeps upcoming, disabled, and past reminders in separate groups.
The app checks for due reminders once a minute while it stays open.

## What it Does

A reminder carries a type (Medication, Appointment, or Custom), a title,
an optional message, a date and time, a repeat value (None, Daily, or
Weekly), an on/off state, and an optional link to a medication or an
appointment. The list groups your reminders as follows:

- Upcoming: enabled reminders set for now or later.
- Disabled: reminders you switch off, whatever the date.
- Past: reminders whose set time sits behind now. The Past group shows
  the first ten matches.

Each row shows the title, the set time (weekday, month, day, hour, and
minute), the type, and the repeat value when it differs from None. A
search box filters reminders by title.

## How it Works

### Polling and the Fire Window

The toast system checks your enabled reminders at startup and then
aligns each check to the top of the next minute, roughly every 60
seconds. A reminder counts as due only inside a one-sided grace window:
the set time through two minutes after the set time. A reminder never
fires early. A check at 12:26:30 never fires a 12:27 reminder, and the
next aligned check, just past 12:27:00, catches it. The two-minute
window absorbs small timing drift without letting reminders jump the
gun.

Once a reminder fires, the app marks it as notified for the current
session and skips it on later checks inside the window. That guard
resets on a reload, so a reload inside the two-minute window can fire
the same reminder again. A reminder already more than two minutes old
when you open the app does not fire. The checks run only while Camellia
stays open; no background service runs the clock for you.

### Toasts

A fired reminder shows a toast at the top of the window with the title
and message (or a short "<type> reminder" line when the message is
empty). Reminder toasts stay up 15 seconds and close with the x button;
other toasts in the app stay up 8 seconds. Toasts announce through a
live region, so screen readers pick them up. Clicking x dismisses the
toast at once.

### Repeat Values

The form stores a repeat value of None, Daily, or Weekly, and the list
shows the value on the row. The firing check itself reads the set time
only: after a reminder fires, nothing advances its date to the next day
or week, and the reminder moves into the Past group. Treat the repeat
value as a label for your own tracking in this build of the list, and
edit the date when you need the next occurrence. This limit matters most
for daily medication reminders, so check the Past group after a fire
to confirm the toast arrived.

### Linking and Autofill

Linking fields appear only for the matching type, and only when records
of that kind exist:

- Medication type: a link picker lists your medications. Choosing one
  stores the link and, when the title field is still empty, fills the
  title with "Take <medication name>". Choose None to clear the link.
  The link picker does not set the time or the repeat for you.
- Appointment type: a link picker lists your appointments. Choosing
  one stores the link, fills an empty title with the event name, and
  sets the date and time from the appointment. A date-only appointment
  lands at 09:00 local time that day. A stored date with a time keeps
  that time. Choose None to clear the link.

The form defaults new reminders to the Custom type, a repeat of None,
an enabled state, and a set time one hour from now. Starting a reminder
from a medication or appointment elsewhere in the app preselects the
matching type.

### Toggling On and Off

The On and Off buttons on each row flip the enabled state at once. An
enabled reminder joins the Upcoming group and the minute checks. A
disabled reminder leaves the checks, drops into the Disabled group, and
never fires, whatever its set time. Upcoming rows carry Edit and delete
controls. Disabled rows carry the toggle and delete only, so turn a
reminder back On before you edit it. Past rows carry delete only.

### Desktop Notifications and the Ding

Two optional extras live in Settings, under the Appearance card:

- Desktop notifications for reminders: off by default, desktop app
  only. Turning it on asks the operating system for permission. A
  denied request flips the switch back off and shows a message. When
  permission stands, each reminder toast also raises a native OS
  notification. The in-app toast shows regardless of this setting.
- Play a ding when a reminder fires: on by default. The ding is a
  short two-tone chime synthesized in the page, with no audio file and
  no network call. Browsers guard audio behind user gestures, so the
  chime plays best-effort and stays silent when the browser blocks it.

In a browser, Settings notes that desktop notifications belong to the
desktop app and that in-app toasts always show.

## How to Use It

### Create a reminder

1. Open Reminders and click + New.
2. Pick a type chip: Medication, Appointment, or Custom.
3. Type a title that names the action, such as the medication and dose.
4. Add a message when extra detail helps.
5. Set the date and time. The form starts one hour out.
6. Pick a repeat value: None for a single fire, Daily or Weekly as
   your tracking label (see the repeat limit above).
7. Link a medication or an appointment when the type calls for one.
8. Click Add Reminder. New reminders start enabled.

### Link a Medication

1. Set the type to Medication.
2. Open the link picker and choose the medication.
3. Confirm the title filled in, or type your own title.
4. Set the date and time yourself. The medication link carries no
   schedule into the form.

### Link an Appointment

1. Set the type to Appointment.
2. Open the link picker and choose the appointment.
3. Confirm the title and the date and time autofilled from the
   appointment. Adjust the time when you want a lead time instead.
4. Click Add Reminder.

### Turn a Reminder On or Off

1. Find the reminder in Upcoming or Disabled.
2. Click On to enable it, or Off to disable it. The row moves groups
   at once.
3. Leave the reminder enabled and the app open at its set time for
   the toast to fire.

### Edit, Search, or Delete

1. Click Edit on an upcoming reminder to change any field.
2. Type in the search box to filter by title.
3. Click x and confirm to delete a reminder for good.

### Turn on the Extras

1. Open Settings and find the Appearance card.
2. Tick Desktop notifications for reminders and grant permission when
   the operating system asks.
3. Tick or untick Play a ding when a reminder fires to match your
   preference for sound.

## Good to Know

- Reminders fire at or after the set time, never before it. The check
  lands just past the top of the minute, inside the two-minute grace
  window.
- An old reminder more than two minutes past its set time stays quiet
  when you open the app. Check the Past group for anything you missed
  while the app was closed.
- The already-notified guard covers one session. A reload inside the
  grace window can repeat a toast.
- Repeat Daily and Weekly label the record. Nothing in the firing
  check rolls the date forward after a fire.
- Disabled reminders never fire, even at a future set time. Turn a
  reminder Off to park it without deleting it.
- The appointment link sets the reminder time from the appointment
  itself. A date-only appointment counts as 09:00 local time.
- OS notifications and the ding are additions to the toast, never
  replacements. The toast shows in every shell.
