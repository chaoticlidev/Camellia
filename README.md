<div align="center">

<img src="src-tauri/icons/camellia-logo.png" alt="Camellia Logo" width="120" height="120">

# Camellia

**Version:** 1.0
**License:** Apache-2.0 (see `LICENSE`)

<img src="assets/camellia-dashboard-dark.png" alt="Camellia Dashboard">

Camellia is a local-first chronic illness and productivity tracker for desktop. You log how you feel each day, track blood pressure, symptoms, medications, conditions, and providers, keep a journal (typed or spoken), set reminders, and generate plain-language reports for appointments. Everything stays on your machine. There is no account, no server, and no telemetry.

This README covers installation and the short tour. For day-to-day use, read the [User Guide](docs/USER_GUIDE.md). For how the pieces fit together, see [Architecture](ARCHITECTURE.md). For sync and backup options, see [Sync Setup](docs/SYNC_SETUP.md). For the security model, see [Security](SECURITY.md).

## Features

- **Daily Log** - energy, sleep, pain, symptoms, mood, and daily state, with a Today card on the home screen and a mood-aware encouragement line.
- **Blood Pressure** - readings with ACC/AHA stage classification, pulse pressure, and derived values.
- **Symptoms, Medications, Triggers, Conditions, Providers, Appointments** - full records with history views, search, and custom entries.
- **Tasks and Task Board** - list and board views over the same tasks. Click a status pill to advance it. Subtasks nest under parents.
- **Journal** - typed entries or voice notes transcribed on your device with a local Whisper model (desktop app). Audio saves next to the transcript and plays back in the editor. Every entry also mirrors to a Markdown file with frontmatter.
- **Reminders** - medication, appointment, and custom reminders with repeat schedules, an optional soft ding, and optional OS notifications.
- **Resource Library and RSS** - save articles and links with categories and tags. Add RSS or Atom feed URLs (https only) and cache articles locally; save any article into your library in one click.
- **Boredom Checker** - random activity suggestions matched to today's energy and pain levels. Add your own ideas to the pool.
- **Insights** - local flags and trends computed from your own records.
- **Reports and Export** - provider report, BP summary, medication list, symptom summary, and visit prep as Markdown downloads, plus print-to-PDF of just the report.
- **MIA protocol (optional)** - if you enable it, Camellia auto-creates a clearly marked daily log entry after a period of inactivity, with sleep-hour exemptions and launch-time backfill of missed days (most recent 30).
- **Accessibility** - three color themes (Dark is default; Light and Dark Pink are opt-in), per-theme scrollbars, font scaling to 150%, high-contrast mode, reduced-motion support, strong focus rings, and full keyboard operation.

## Quick Start

### Installed App (Windows)

Download the current installer from the project releases: `Camellia_1.0.0_x64-setup.exe` (NSIS) or `Camellia_1.0.0_x64_en-US.msi`. Install, launch, and accept the medical disclaimer on first run. Your data lives in the OS app-data folder for Camellia (see [Where your data lives](#where-your-data-lives)).

### From Source

Prerequisites: Node.js LTS and npm. For the desktop build you also need the Rust toolchain; building the native Whisper component additionally needs CMake (the copy bundled with Visual Studio Build Tools works) and a `LIBCLANG_PATH` pointing at a libclang. `docs/SYNC_SETUP.md` covers data locations; the build notes in `ARCHITECTURE.md` cover toolchain details.

```bash
npm install
npm run dev        # browser build at http://localhost:5173
npm run tauri:dev  # desktop app with the native backend
```

| Command | What it does |
|---------|-------------|
| `npm run dev` | Vite development server (browser build) |
| `npm run build` | Production browser build (`dist/`) |
| `npm run test` | Run the test suite (Vitest) |
| `npm run tauri:dev` | Desktop app in development mode |
| `npm run tauri:build` | Release app plus MSI and NSIS installers under `src-tauri/target/release/bundle/` |

The first desktop build compiles the native Whisper engine and can take a while (tens of minutes on a typical machine). Later builds reuse the cache and are much faster.

## Where Your Data Lives

Camellia stores everything locally. The database (`camellia.db`), journal audio and Markdown files (`journals/YYYY/MM/`), Whisper models (`models/`), and backups (`backups/`) sit in one data directory, resolved in this order:

1. `CAMELLIA_DATA_DIR` environment variable, if set (this is how cloud-folder sync works).
2. The OS app-data directory for Camellia, plus a `data` folder.
3. `./data` next to the working directory (development fallback).

In development from the repo root that resolves to `src-tauri/data/`. These folders are gitignored; never commit them. Settings (theme, MIA, accessibility, feeds) persist inside the database itself, so they travel with the data directory. See [Sync Setup](docs/SYNC_SETUP.md) for backup/restore and for pointing Camellia at your own OneDrive, Dropbox, Google Drive, or Syncthing folder.

## Documentation

- [User Guide](docs/USER_GUIDE.md) - first run, daily workflows, settings, troubleshooting.
- [Daily Log](docs/daily-log.md) · [Journal](docs/journal.md) · [Reminders](docs/reminders.md) · [Tasks and Task Board](docs/tasks.md) · [Insights](docs/insights.md) · [RSS Feed](docs/rss-feed.md) · [Boredom Checker](docs/boredom-checker.md)
- [Architecture](ARCHITECTURE.md) - system layout, storage, and security boundaries.
- [Security](SECURITY.md) - threat model and protections in plain terms.
- [Sync Setup](docs/SYNC_SETUP.md) - backups, imports, and cloud-folder sync.

## Known Limitations

- Installers are built per operating system: the Windows MSI and NSIS installers on the release page were built on Windows. macOS (DMG) and Linux (AppImage/deb) bundles require a build on those systems.
- Voice transcription with local Whisper runs in the desktop app. The browser build records audio and uses live speech recognition while you speak; audio still saves on the device.
- RSS feeds must be https URLs. Plain http feeds are refused (see the RSS doc for why).
- Reminders poll once a minute (aligned to the minute), so a reminder fires at its set minute, within about a second.
- MIA auto-logging runs while the app is open. It checks at launch (backfill), on tab return, and every minute; it cannot fire while the app is closed.
- There is no cloud sync operated by Camellia and no account system, by design. Use a backup export or your own synced folder (see Sync Setup).
- There is no auto-updater in v1.0: update by installing a newer release over the old one. Your data directory is preserved across installs.

## License

Licensed under the Apache License, Version 2.0. See `LICENSE` in the repository root for the full terms.
