# Tasks and Task Board

Camellia gives you two views of the same task list: a grouped list for
scanning and sorting, and a board with one column per status for moving
work along. Both screens read and write the same records, so a change in
one screen shows up in the other the next time it loads. Each task carries
a category and an energy cost, which lets you filter the day by what kind
of effort it asks from you.

## What it Does

The task list and the task board share one task form and four statuses:

| Status | Meaning on the list | Meaning on the board |
| --- | --- | --- |
| Not Started | Grouped under its own heading | Card sits in the Not Started column |
| In Progress | Grouped under its own heading | Card sits in the In Progress column |
| Waiting On Someone Else | Grouped under its own heading | Card sits in the Waiting column |
| Done | Struck through, grouped at the end | Struck through in the Done column |

Every task also carries:

- A category: For Current Me, For Future Me, or Ask for Help.
- An energy cost: Little Energy Needed, Decent Amount of Energy, or
  Lots of Energy Needed.
- An optional due date.
- An optional parent task, which turns the task into a subtask.

A banner at the top of both screens reacts to the day. On the list, the
banner reads your daily log for today (energy, mood, and pain) and shows
a matching line of encouragement. With no log for today, the list banner
reads: "Log today's daily entry to see mood-aware encouragement." On the
board, the same banner appears only when a log for today exists. The list
also shows a small stats line with active, overdue, and done counts.
Overdue means a due date in the past on a task that is not Done and not
archived.

## How it Works

### The status pill cycles

On the list, the status pill is a button. One click advances the task one
step: Not Started to In Progress, In Progress to Waiting On Someone Else,
Waiting On Someone Else to Done, and Done back around to Not Started. The
cycle wraps, so a click on a Done pill reopens the task instead of
leaving it stuck. The pill click saves immediately. To set an exact
status in one step, use Edit and pick from the status list there.

### List Groupings

The list offers four views above the tasks:

- All: active tasks grouped by status, with a Done group at the end when
  any done tasks exist.
- By Category: active tasks grouped under For Current Me, For Future Me,
  and Ask for Help. Empty groups stay hidden.
- By Energy: active tasks grouped by energy cost, in the order Little
  Energy Needed, Decent Amount of Energy, Lots of Energy Needed. Empty
  groups stay hidden.
- Active Only: a flat list of active tasks with no group headings.

Active means not archived and not Done. The By Category, By Energy, and
Active Only views therefore hide Done tasks. Use All when you need to see
finished work.

### Search

The list search box matches task names only, ignoring case. Search runs
against top-level tasks: a parent that matches shows all of its
subtasks under it, even subtasks whose own names do not match. A subtask
whose name matches while its parent does not match stays hidden, because
the parent row filters out. The board has no search box.

### Subtasks

Click + Subtask on a top-level row (or + Sub on the board) and the task
form opens with that task preselected as the parent. On the list,
subtasks render indented under their parent. The parent picker in the
form lists only top-level, non-archived tasks and excludes the task
itself, so nesting stops at one level: a subtask appears under a parent,
and a subtask has no subtask row of its own. You can set or change a
parent from the form while you edit any task.

### The Board and the Move Button

The board stacks four columns in status order: Not Started, In Progress,
Waiting, and Done. The Waiting column label is short; the status behind
it is Waiting On Someone Else. Each column header shows a task count,
and an empty column reads "No tasks."

The > button on a board card moves the task to the next column. Done
cards show no move button. The button moves forward only. To move a task
backward, open Edit and set the status directly, or use the status pill
on the list and let the cycle wrap around. Board cards show the category
and due date, and subtasks appear as ordinary cards in their own status
column instead of nesting under a parent.

### Archive and Restore

Archived tasks drop out of every list view and off the board entirely.
They collect in an Archived card at the bottom of the list, which shows
the first five archived tasks. Each archived row has a Restore button
that clears the archive flag and returns the task to the active views.

One limit deserves plain words: neither screen draws an Archive button
on a task row. The archived card and the Restore button work, but you
have no button here to send a task into the archive. For a task you no
longer need on these screens, use the x button, which asks for
confirmation before deleting the task for good.

## How to Use It

### Add a Task

1. Open Tasks or Task Board and click + New.
2. Type the task name.
3. Pick a category chip: For Current Me, For Future Me, or Ask for Help.
4. Pick an energy cost chip.
5. Set the status if the default Not Started does not fit.
6. Add a due date if the task has one. The field is optional.
7. Click Add Task.

### Change a Status on the List

1. Find the task row.
2. Click the status pill. Each click advances the status one step.
3. Keep clicking to cycle through the remaining states. Past Done,
   the cycle wraps back to Not Started.

### Change a Status on the Board

1. Find the card in its column.
2. Click the > button to move it one column forward.
3. Repeat to keep moving it forward, or open Edit to set a
   specific status, including one behind the current column.

### Switch List Views

1. Open Tasks.
2. Click All, By Category, By Energy, or Active Only above the list.
3. Use By Energy on low-energy days to surface Little Energy Needed
   tasks first.

### Search the List

1. Open Tasks.
2. Type in the search box at the top of the list.
3. Read the matches. Parents keep their subtasks attached, so check
   under a matching parent for the details.

### Add a Subtask

1. Click + Subtask on a top-level task row, or + Sub on a board card.
2. Fill in the subtask name, category, and energy cost.
3. Click Add Task. The subtask nests under its parent on the list.

### Edit, Restore, or Delete

1. Click Edit on a row or card to change the name, category, energy
   cost, status, due date, or parent task.
2. Click Restore in the Archived card to return an archived task to
   the active views.
3. Click x to delete a task. Confirm in the dialog. Deletion removes
   the task record permanently.

## Good to Know

- The encouragement banner reads today's daily log only. Yesterday's
  log gives you no banner text on the board and the log prompt on
  the list.
- Done tasks stay visible in the All view and on the board, struck
  through and faded. The other list views hide them.
- The stats line counts active, overdue, and done tasks at a glance.
  Overdue counts tasks past their due date that are not Done.
- Subtask rows carry their own status pill on the list. You update a
  subtask status the same way you update a parent status.
- Deleting a task from the x button asks first. Status pill clicks and
  board move clicks save at once, with no confirmation step.
- Archived tasks leave the board and the grouped views. Restore brings
  a task back with its status, category, energy cost, and due date
  untouched.
- The form defaults new tasks to For Current Me, Little Energy Needed,
  and Not Started, so a quick entry takes one name and one click.
