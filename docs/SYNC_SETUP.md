# Camellia Sync Setup

Camellia is local-first: there is no Camellia server and no account. You
have four increasingly portable ways to keep your data safe and available
across machines.

## Tier 1 - Local data (default)

With no configuration, everything lives in the app's data directory:

- **Database:** `camellia.db` (SQLite)
- **Journal audio + Markdown:** `journals/YYYY/MM/`
- **Whisper models:** `models/`
- **Versioned backups:** `backups/`

Location resolution order (first match wins):

1. `CAMELLIA_DATA_DIR` environment variable (Tier 3, below)
2. The OS app-data directory for Camellia (`%APPDATA%\com.camellia.app\data`
   on Windows, `~/Library/Application Support/com.camellia.app/data` on
   macOS, `~/.local/share/com.camellia.app/data` on Linux)
3. `./data` next to the working directory (development fallback)

On first launch at a new location, Camellia copies any existing legacy
`data/` folder (database, journals, models) into the resolved location.
Settings (theme, MIA, accessibility, feeds) persist in the database
itself, so they travel with the data directory.

## Tier 2 - Export / Import backups (recommended baseline)

Settings → **Backup & Restore**:

- **Export Backup (.zip)** (desktop app) writes a timestamped archive to
  `backups/` containing a consistent database snapshot (`VACUUM INTO`),
  `manifest.json` (app name + version + export time + file inventory),
  and every journal Markdown/audio file.
- **Import Backup...** validates the manifest, restores journal files,
  swaps the database, and prompts a reload.

In the browser build, use **Export Database** to download a `.db` file and
**Import .db Backup** to restore one. Keep copies of these backups
somewhere you control (external drive, your own cloud folder).

## Tier 3 - Your own cloud folder (OneDrive / Dropbox / Google Drive / Syncthing)

Point Camellia at a folder you already sync, and the provider keeps
every machine's data identical. There is no Camellia server involved.

Setup:

1. Create/select a folder in your sync client, e.g.
   `OneDrive\CamelliaData` or `~/Dropbox/CamelliaData`.
2. Set the environment variable before launching Camellia:

   ```powershell
   # Windows (PowerShell, persistent user variable)
   setx CAMELLIA_DATA_DIR "%USERPROFILE%\OneDrive\CamelliaData"
   ```

   ```bash
   # macOS / Linux
   export CAMELLIA_DATA_DIR="$HOME/Dropbox/CamelliaData"
   ```

3. Launch Camellia. It creates `camellia.db`, `journals/`, `models/`, and
   `backups/` inside that folder on first run (migrating any legacy
   `./data` content it finds).
4. On other machines, install your sync client, sync the same folder,
   set the same variable, and launch Camellia.

Provider notes:

- **OneDrive / Dropbox / Google Drive:** turn **Files On-Demand /
  online-only files OFF** for the Camellia folder so the database is
  always a real local file, never a cloud placeholder. Placeholder files
  will corrupt or lock SQLite access.
- **Syncthing:** works well; set the folder to always sync and avoid
  editing on two machines at the same time.
- **All providers:** run Camellia on **one machine at a time** per data
  folder. SQLite (WAL mode) is not designed for concurrent multi-writer
  access over a network filesystem; simultaneous use can corrupt the
  database. Let sync finish between switching machines.
- Large folders sync too: Whisper models are ~75–490 MB depending on the
  model you picked. Exclude `models/` from sync if you prefer re-download
  per machine (models re-download on demand; the database and journals
  are what matter).
- Take Tier 2 `.zip` backups periodically even with cloud sync - sync
  replicates mistakes (deletions, corruption) instantly; backups undo them.
