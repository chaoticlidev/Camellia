# Camellia Security

Camellia is a local-first desktop app. It has no server, no accounts, and no telemetry. This document explains how your data is protected, what the app will never do with it, and how to report a problem.

## How Your Data is Handled

- Everything you enter is stored on your device: a SQLite database plus journal files (audio and Markdown) in one data directory. See [Sync Setup](docs/SYNC_SETUP.md) for exact locations.
- Nothing is uploaded anywhere by Camellia. The only outbound network requests are the ones you trigger: fetching RSS feeds you configured, and downloading a Whisper speech model the first time you use voice journaling.
- There are no accounts, passwords, or sign-ins to protect. Device access is the security boundary, the same as any other local file.
- Optional backup encryption: when you set a passphrase in Settings > Backup & Restore, exports are encrypted with age (scrypt passphrase mode) before they leave the app. The passphrase itself is never saved anywhere. Lose it and that backup cannot be recovered, by design.

## Protections Built In

- **Strict Content Security Policy** in both the desktop and browser builds: scripts run only from the app itself, no inline script execution, no framing, no plugins (`object-src 'none'`).
- **Parameterized SQL everywhere.** User input is never spliced into SQL strings.
- **SQLite authorizer** on the desktop database connection: the generic query surface can only read and write rows (SELECT/INSERT/UPDATE/DELETE plus a small allowlist of aggregate and scalar functions). ATTACH, PRAGMA changes, DROP, CREATE, and VACUUM are denied outside the dedicated backup/clear/import commands. `trusted_schema` is OFF, so a restored database cannot smuggle privileged views or triggers.
- **Path traversal guards** on every file command: journal audio/Markdown paths are component-checked and canonically contained under the data directory; dates, entry ids, and file extensions are allowlisted.
- **Backup import guards:** manifest validation before anything is restored, per-entry and total size caps on extraction, and rejection of absolute or `..` entry paths.
- **RSS fetch guard:** feeds must be https URLs. Hostnames are resolved and rejected if they point at loopback, private, link-local (including cloud metadata addresses), multicast, or unique-local IPs. Redirects are followed manually, at most five hops, with the same checks on every hop. Responses are capped at 10 MB with a 20-second timeout.
- **Model integrity:** Whisper model downloads are pinned to known SHA-256 digests and verified before the file is accepted; a mismatch deletes the download and reports an error.
- **Report rendering:** generated reports escape HTML before any markup is produced, including inside attributes.
- **Least-privilege desktop permissions:** the Tauri capability file grants only core window access, desktop notifications, and the file dialog used for backup import. No filesystem plugin, no shell plugin, no HTTP plugin.

## Dependency Hygiene

Dependencies are checked with `npm audit` before releases and the Rust lockfile is kept current. The JavaScript Tauri packages are minor-pinned to match the Rust crates, which the desktop build enforces.

## Reporting a Vulnerability

If you find a security problem, please report it privately through the project's public issue tracker contact listed with the source code, with enough detail to reproduce it: affected area, steps, and impact. Do not include your personal health data in a report. Reports about copies of Camellia data must be reproducible without anyone's real records.

Because Camellia has no server, there is no incident response involving other users' accounts. Fixes ship as new installers; your data directory is preserved across upgrades.

## Supported Versions

Security fixes target the current 1.0 series. Older installers do not receive fixes; upgrading in place keeps your data directory intact.
