# Camellia Architecture

Camellia is a local-first desktop app with a browser development build. There is no server and no account system. This document describes how the pieces fit together, where data lives, and where the security boundaries sit.

## System Overview

```mermaid
flowchart LR
    UI[React UI<br/>desktop-first shell] -->|storage.ts| DB[(SQLite<br/>camellia.db)]
    UI -->|invoke| Rust[Tauri backend]
    Rust --> DB
    Rust --> Files[(data/ files<br/>journals, models, backups)]
    Rust -->|whisper.cpp| ASR[Local Whisper]
    Rust -->|ureq + feed-rs| RSS[RSS/Atom feeds<br/>user-configured, https]
    UI -->|browser only| IDB[(IndexedDB<br/>sql.js mirror)]
```

The same React code runs in two shells:

- **Desktop (Tauri):** word-for-word in the feature list below, plus native notifications, tray icon, file dialogs, local Whisper, and RSS fetching in Rust.
- **Browser (development):** sql.js (SQLite compiled to WASM) persisted to IndexedDB, journal files held in dedicated IndexedDB stores, live Web Speech recognition instead of Whisper, and direct RSS fetching where CORS allows.

Desktop is the primary target. The layout is desktop-first (sidebar at 1024px and up, 800px content column), with a mobile view (bottom navigation, centered column) below that width. Both views render the same pages from one shared navigation definition.

## Frontend Layout

- `src/App.tsx` - shell, page routing (local state, no router library), first-launch disclaimer gate, DB-backed settings sync at startup. All pages except Dashboard lazy-load as separate chunks behind Suspense.
- `src/components/layout/` - `DesktopNav` (sidebar), `MobileNav` (bottom bar), `Dashboard` (Today card plus quick-link carousel), `navItems.ts` (single source for both navigations).
- `src/components/common/` - primitives: `Card`, `Button`, `ChipGroup`, `FormElements` (Field/Input/Select/TextArea with programmatic labels), `ConfirmModal` (accessible alertdialog with focus trap), `Icon` (Lucide SVG wrapper, stroke width 1.6).
- Feature folders: `daily-log`, `bp-tracker`, `chronic-symptoms`, `medications`, `triggers`, `conditions`, `providers`, `tasks`, `journal`, `reminders`, `resources`, `boredom`, `insights`, `export`, `settings`, `accessibility`, `disclaimers`, `notifications`.
- `src/theme/` - design tokens and theme provider. `tokens.css` defines all three color modes as CSS custom properties scoped by `data-theme`, including CTA gradients, carousel gradients, and scrollbar colors, plus a legacy `--c-*` bridge so older inline styles follow the active theme. `global.css` holds component classes, layout breakpoints (480px / 640px / 800px content), focus rings, print rules, and reduced-motion handling.
- `src/engine/` - pure logic with unit tests: `formulas` (BP staging, task counts, status cycling), `insights` (flags and trends), `reminders` (due-window checks, medication/appointment derivation, local-time conversion), `mia` (inactivity decision + settings sanitization), `boredom` (activity filtering and selection).
- `src/services/` - `appSettings` (DB-backed settings with localStorage mirror), `journalFiles` (audio + Markdown persistence), `speechToText` (Whisper via Tauri, live-recognition fallback), `audioDecode` (WebAudio decode/resample to 16 kHz PCM), `voiceRecorder` (MediaRecorder), `rss` (feed URLs, refresh, browser fallback parser), `desktopNotifications` (OS notification mirror), `reminderSound` (WebAudio ding).
- `src/hooks/` - `useMIACheck` (activity listeners, minute polling, backfill, notifications).

## Data Layer

`src/db/storage.ts` is the single storage API. Every operation branches on runtime: Tauri IPC to Rust generic `query`/`execute` commands, or sql.js in the browser with IndexedDB persistence. All values are bound as SQL parameters; the only interpolated SQL text is static column lists.

Tables (identical schema in TypeScript and Rust):

- Health records: `daily_log`, `blood_pressure`, `chronic_symptoms`, `triggers`, `medications`, `conditions`, `health_providers`, `appointments`, `tasks`, `reminders`, `journals`, plus junction tables.
- `resources` - saved library items (category, tags JSON).
- `rss_articles` - locally cached feed articles (read state preserved across refreshes; id is a hash of the article link).
- `app_settings` - key/value store for theme, MIA, accessibility, feed URLs, custom boredom activities, reminder sound, and desktop-notification preference. This is the durable settings home; localStorage is only a mirror for first paint.

Schema changes are additive (`CREATE TABLE/INDEX IF NOT EXISTS` everywhere). The browser build re-runs the schema against loaded databases for migration; the Rust side runs it at every startup. Clear-all-data drops and recreates everything, including settings.

Journal files sit beside the database: audio recordings and one Markdown file per entry (YAML frontmatter generated in `journalFiles.ts`) under `data/journals/YYYY/MM/`. The database row is the source of truth; files are the portable mirror.

## Rust Backend (`src-tauri/src/`)

- `db.rs` - connection management, schema, generic `query`/`execute`/`export_db`/`clear_data` commands, data-directory resolution and legacy migration, and the SQLite authorizer (below).
- `voice.rs` - Whisper model management (allowlisted models, SHA-256-pinned downloads streamed to `.part` files and atomically renamed), transcription over IPC (16 kHz mono PCM in, text out), and journal audio/Markdown file commands with strict path validation.
- `rss_reader.rs` - feed fetching with SSRF guard: https only, DNS resolution with rejection of loopback/private/link-local/multicast/unique-local addresses, manual redirect following with re-validation on every hop, 10 MB response cap. Parsing via feed-rs (RSS and Atom).
- `sync.rs` - Tier 2 backups: versioned zip export (`camellia.db` snapshot via `VACUUM INTO`, `manifest.json`, journal tree) with optional age passphrase encryption, and import with manifest validation, entry size caps, traversal guards, and a connection swap that replaces the live database file safely.
- `main.rs` - plugin registration (notification, dialog), system tray (Show/Quit menu, click to focus), command registry.

Data directory resolution order: `CAMELLIA_DATA_DIR` environment variable, then the Tauri app-data directory plus `data/`, then `./data` as a fallback. See `docs/SYNC_SETUP.md` for the cloud-folder setup this enables.

## Security Boundaries

- **Content Security Policy:** strict in both shells (`default-src 'self'`, no inline scripts, `object-src 'none'`, `frame-ancestors 'none'`; `connect-src 'self'` plus Tauri IPC; `media-src` allows `blob:` for playback). The browser build carries the same policy in a meta tag; the desktop build sets it in `tauri.conf.json` and adds the IPC sources Tauri requires.
- **SQLite authorizer:** the shared connection denies everything except SELECT/READ/INSERT/UPDATE/DELETE/transactions/savepoints and an allowlist of aggregate/scalar functions. ATTACH, PRAGMA, DROP, CREATE, and VACUUM are denied to generic IPC; dedicated commands (clear-data, backup snapshot, schema re-apply after import) hold a scoped privileged guard while holding the connection lock. `trusted_schema` is OFF.
- **Path safety:** journal and backup file paths are component-validated and canonically contained under the data directory; entry ids, dates, and audio extensions are allowlisted.
- **Archive safety:** backup imports cap per-entry and total extracted bytes and reject traversal entries before writing anything.
- **Network surface:** outbound requests exist only for user-configured RSS feeds (Rust, SSRF-guarded) and the allowlisted Whisper model download (SHA-256 pinned). No telemetry, no analytics, no update checks in v1.0.
- **Report rendering:** the single `dangerouslySetInnerHTML` sink receives output from a renderer that escapes HTML before applying its own markup, with regression tests for attribute breakout.

## Performance Shape

- Page-level code splitting: Dashboard and the shell load eagerly; every other page is a lazy chunk behind Suspense. The entry bundle is about 70 KB gzipped at v1.0; page chunks load on first visit.
- Long lists render incrementally (50 rows at a time with Show more) in Journal, Daily Log history, Resources, and RSS articles, bounding DOM node count for databases with thousands of entries.
- Database queries are indexed on the access paths the UI uses (dates, statuses, reminder times, resource categories, feed ids). Typical local datasets (thousands of rows) are far below SQLite's comfort zone; no query-time issues are expected at this scale. This is an engineering estimate from the indexed access patterns, not a benchmark claim.
- Reminder polling aligns to minute boundaries; MIA checks run at launch, on tab return, and every minute.

## Build Notes

- `npm run dev` - browser build. `npm run tauri:dev` - desktop development. `npm run tauri:build` - release app plus MSI/NSIS installers (Windows). macOS/Linux bundles build on those operating systems from the same config.
- The Whisper component (whisper.cpp via whisper-rs) needs CMake and libclang at build time. Machine-local overrides (libclang path, MSVC linker pin) live in `.cargo/config.toml`, which is gitignored on purpose; see `docs/SYNC_SETUP.md` for the cloud-folder equivalent and keep machine paths out of the repo.
- Tauri version alignment matters: the JS `@tauri-apps/api` and plugin packages must share the Rust crates' major.minor (the CLI refuses mismatched builds). Pins in `package.json` (`~` ranges) hold the JS side steady.
