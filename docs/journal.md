# Journal

The journal holds two kinds of entries: entries you type and entries you
speak. A voice entry transcribes your speech into editable text and keeps
the recording with the entry, so you listen back later and read, edit,
or search the words. Every entry also lands on disk as a Markdown file,
which keeps your writing readable outside the app.

## What it Does

- Typed entries: a title, a date, a mood, Markdown text, and tags.
- Voice entries: spoken audio, a transcript you review before saving,
  and the same title, date, mood, and tag fields as a typed entry.
- Inline audio playback on voice entries, with play, pause, and seek.
- Search across titles, entry text, and tags.
- A Markdown mirror for every saved entry.

Each list card shows the title (or "Untitled"), the date, a Voice marker
for voice entries, the mood when you set one, and a source badge that
reads Typed or Voice-to-Text. The card previews the first 150 characters
of the text and shows tag chips under the preview.

## How it Works

### Typed Entries

New Entry opens the entry form. You set a title, a date (today by
default), and a mood from Good Mood, I am Okay, Meh Mood, Not That Well,
or Awful Mood. The content box accepts Markdown and renders in a
monospaced font. Tags live in one field as comma-separated text; saving
trims each tag and drops empty pieces. Save writes the entry to the
database as the source of truth.

### Voice Transcription on the Desktop

In the desktop app, transcription runs on your device with a local
Whisper model. Three models are available:

| Model | Size | Character |
| --- | --- | --- |
| Tiny | 75 MB | Fastest, the default |
| Base | 151 MB | Balanced |
| Small | 488 MB | Most accurate |

The selected model downloads once, on first use, from the whisper.cpp
project, and the app caches it under data/models/. Until the download
finishes, the recorder prompts you to download the model and keeps Start
Recording disabled. After the download, a status line confirms the model
is ready, and transcription needs no network: the recording decodes to
16 kHz audio and transcribes on-device. You pick a language (Auto-detect
is the default) before you record. The recorder shows a running timer,
a Stop Recording button, and a Discard button that throws the take away.
Errors surface as error text under the recorder. Error sentences never
land inside your transcript.

### Voice Transcription in the Browser

In a browser, voice journaling uses live speech recognition instead.
Recognition runs while you speak, because the browser API accepts a live
microphone stream and rejects finished recording files. The audio still
records and saves locally. If the browser offers no live recognition,
the recorder warns you and points you at the desktop app. If a take
comes back with no recognized speech, the recorder reports the failure
and does not save the recording, so you speak again and try once more.
Desktop transcription catches the same case with its own message when
no speech appears in the audio.

### From Recording to Saved Entry

Stopping a recording sends the transcript into the entry form with the
audio attached. On save, the app writes the audio first, stores the
returned reference on the entry, and then saves the entry. You review
and edit the transcript in the form before you save, so corrections to
names or words take seconds. Cancelling from that form deletes the
just-saved audio, which leaves no orphan recording behind. If the audio
write fails, a warning banner tells you, the transcript stays open, and
you save it as a typed entry without audio.

### Playback

Voice entries carry an inline player with a play and pause button, a
seek bar, and current and total time labels. The player loads the
recording through the same file store that saved it. A recording whose
file is missing, or an old entry that carries a dead reference, shows
a quiet note: "Recording audio is unavailable for this entry." The text
of the entry still opens and edits normally.

### Files on Disk

On the desktop, each entry mirrors to durable files next to the
database:

- Audio at `data/journals/YYYY/MM/<entryId>.<ext>`, where the extension
  follows the recording format (webm, mp4, ogg, wav, or mp3).
- Markdown at `data/journals/YYYY/MM/<entryId>.md`, with YAML frontmatter
  holding id, title, date, source, mood, tags, audio_file_name,
  created_at, and updated_at, followed by the entry text.

The database row stays the source of truth. The Markdown write runs
after the database save and reports failure to the console without
blocking your entry, so a failed mirror costs you the file copy, not
the entry. Deleting an entry removes the database row and cleans up its
audio and Markdown files.

In a browser there is no file access, so the app keeps audio blobs and
Markdown text in an IndexedDB store instead, and the entry stores an
idb: reference. Playback, editing, and search work the same way.

### Search and Listing

The search box matches entry titles, entry text, and tags, ignoring
case. Mood, date, and source do not join the search, so a mood word
matches only when it appears in the title, the text, or a tag. The list
renders 50 entries at a time and offers a Show more button with the
remaining count for long histories.

## How to Use It

### Write a Typed Entry

1. Open the Journal and click New Entry.
2. Type a title and confirm the date.
3. Pick a mood, or leave the mood unset.
4. Write the entry text. Markdown is fine.
5. Add tags in the tags field, separated by commas.
6. Click Save Entry.

### Record a Voice Entry on the Desktop

1. Open the Journal and click Voice Entry.
2. Pick a Whisper model and a language.
3. If the model asks for a download, click Download model and wait
   for the ready status.
4. Click Start Recording and speak. Watch the timer while you talk.
5. Click Stop Recording. The app transcribes the audio on-device.
6. Edit the transcript, title, date, mood, and tags in the form that
   opens.
7. Click Save Entry, or Cancel to discard the take and its audio.

### Record a Voice Entry in the Browser

1. Open the Journal and click Voice Entry.
2. Click Start Recording and speak. Keep speaking until you finish,
   since recognition only captures live speech.
3. Click Stop Recording to end the take and collect the transcript.
4. Review the transcript in the editor, then save the entry.

### Play Back Audio

1. Find the voice entry in the list, or open it with Edit.
2. Click the play button in the Recording player.
3. Drag the seek bar to move through the recording. The time labels
   show your position and the total length.

### Search, Edit, and Delete

1. Type in the search box to filter by title, text, or tag.
2. Click Show more when the list caps at 50 entries.
3. Click Edit on a card to change any field the form offers.
4. Click Delete and confirm. Deletion removes the entry, its audio,
   and its Markdown file.

## Good to Know

- Tiny is the default model and the fastest choice. Pick Small when
  names, medical terms, or quiet speech turn up wrong in the text.
- The transcript opens editable after every recording. Treat it as a
  draft and fix recognition errors before you save.
- A fresh voice entry starts with no title, no tags, and no mood. The
  editor gives you a clean pass to fill those in.
- Browser voice entries depend on live recognition during the take.
  Desktop voice entries transcribe after you stop, and work with the
  microphone alone.
- Tags follow you into search and into the Markdown frontmatter, so
  pick words here that you recognize later.
- Long histories render in pages of 50. Search narrows the list faster
  than scrolling through pages.
