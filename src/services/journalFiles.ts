/**
 * Journal file persistence: recorded audio + Markdown with frontmatter.
 *
 * The SQLite database (see db/storage.ts) remains the source of truth for
 * journal entries. This service mirrors each entry to durable files:
 *
 *  - Desktop (Tauri): Rust commands write under `data/journals/YYYY/MM/`
 *    next to the database — `<entryId>.<ext>` audio and `<entryId>.md`
 *    Markdown with YAML frontmatter. `audio_file_name` in the DB stores
 *    that relative path (e.g. `2026/12/<uuid>.webm`).
 *  - Browser (dev): no filesystem access, so audio blobs and the Markdown
 *    text are kept in a dedicated IndexedDB database and `audio_file_name`
 *    stores `idb:<entryId>`. Playback/export read from the same place.
 *
 * The previous implementation stored an ephemeral `blob:` URL in the DB
 * and revoked it immediately after saving, so audio references were dead
 * on arrival. References handled here are durable in both shells; legacy
 * `blob:` references load as unavailable rather than crashing.
 */
import { invoke } from "@tauri-apps/api/core";
import type { JournalEntry } from "../db/models";

export function isTauriRuntime(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      (window as unknown as { __TAURI_INTERNALS__?: unknown })
        .__TAURI_INTERNALS__ !== undefined
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Base64 helpers
// ---------------------------------------------------------------------------

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBlob(data: string, mimeType: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes("webm")) return "webm";
  if (mimeType.includes("mp4")) return "mp4";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("mpeg")) return "mp3";
  return "webm";
}

function mimeForExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case "webm":
      return "audio/webm";
    case "mp4":
    case "m4a":
      return "audio/mp4";
    case "ogg":
      return "audio/ogg";
    case "wav":
      return "audio/wav";
    case "mp3":
      return "audio/mpeg";
    default:
      return "audio/webm";
  }
}

/** Returned reference for browser-stored audio. */
const IDB_AUDIO_PREFIX = "idb:";

// ---------------------------------------------------------------------------
// Browser IndexedDB store (dev fallback)
// ---------------------------------------------------------------------------

const IDB_NAME = "camellia-journal-files";
const IDB_AUDIO_STORE = "audio";
const IDB_MARKDOWN_STORE = "markdown";

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_AUDIO_STORE)) {
        db.createObjectStore(IDB_AUDIO_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(IDB_MARKDOWN_STORE)) {
        db.createObjectStore(IDB_MARKDOWN_STORE, { keyPath: "id" });
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function idbPut(store: string, value: unknown): Promise<void> {
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function idbGet<T>(store: string, key: string): Promise<T | null> {
  const db = await openIdb();
  const result = await new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const request = tx.objectStore(store).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

async function idbDelete(store: string, key: string): Promise<void> {
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

// ---------------------------------------------------------------------------
// Audio persistence
// ---------------------------------------------------------------------------

/**
 * Persist a recorded audio blob for an entry and return the durable
 * reference to store in `audio_file_name` (relative journals path on
 * desktop, `idb:<entryId>` in the browser).
 */
export async function saveJournalAudio(
  entryId: string,
  date: string,
  blob: Blob,
): Promise<string> {
  if (isTauriRuntime()) {
    const dataBase64 = await blobToBase64(blob);
    return invoke<string>("save_journal_audio", {
      entryId,
      date,
      ext: extensionForMime(blob.type),
      dataBase64,
    });
  }
  await idbPut(IDB_AUDIO_STORE, { id: entryId, blob });
  return `${IDB_AUDIO_PREFIX}${entryId}`;
}

/** Load the audio blob for a stored reference, or null when the reference
 *  is a dead legacy `blob:` URL or the file/record no longer exists. */
export async function loadJournalAudioBlob(
  audioRef: string | null | undefined,
): Promise<Blob | null> {
  if (!audioRef) return null;
  if (audioRef.startsWith("blob:")) return null;
  if (audioRef.startsWith(IDB_AUDIO_PREFIX)) {
    const entryId = audioRef.slice(IDB_AUDIO_PREFIX.length);
    const record = await idbGet<{ id: string; blob: Blob }>(IDB_AUDIO_STORE, entryId);
    return record?.blob ?? null;
  }
  if (isTauriRuntime()) {
    const ext = audioRef.split(".").pop() ?? "webm";
    const dataBase64 = await invoke<string>("read_journal_file", {
      relPath: audioRef,
    }).catch(() => null);
    if (!dataBase64) return null;
    return base64ToBlob(dataBase64, mimeForExtension(ext));
  }
  return null;
}

export async function deleteJournalAudio(
  audioRef: string | null | undefined,
): Promise<void> {
  if (!audioRef || audioRef.startsWith("blob:")) return;
  if (audioRef.startsWith(IDB_AUDIO_PREFIX)) {
    await idbDelete(IDB_AUDIO_STORE, audioRef.slice(IDB_AUDIO_PREFIX.length)).catch(
      () => undefined,
    );
    return;
  }
  if (isTauriRuntime()) {
    await invoke("delete_journal_file", { relPath: audioRef }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Markdown with frontmatter
// ---------------------------------------------------------------------------

function yamlScalar(value: string | null | undefined): string {
  if (value === null || value === undefined) return "null";
  // JSON string escaping is valid YAML double-quoted style for our scalars
  // and safely neutralizes quotes, backslashes, and newlines.
  return JSON.stringify(value);
}

/**
 * Render a journal entry as Markdown with YAML frontmatter. Pure function
 * (unit-tested); the body is the entry content verbatim.
 */
export function buildJournalMarkdown(entry: JournalEntry): string {
  const tags = entry.tags.map((tag) => JSON.stringify(tag)).join(", ");
  const frontmatter = [
    "---",
    `id: ${yamlScalar(entry.id)}`,
    `title: ${yamlScalar(entry.title)}`,
    `date: ${yamlScalar(entry.date)}`,
    `source: ${yamlScalar(entry.source)}`,
    `mood: ${yamlScalar(entry.mood)}`,
    `tags: [${tags}]`,
    `audio_file_name: ${yamlScalar(entry.audioFileName)}`,
    `created_at: ${yamlScalar(entry.created_at)}`,
    `updated_at: ${yamlScalar(entry.updated_at)}`,
    "---",
    "",
  ].join("\n");
  const body = entry.content ?? "";
  return body ? `${frontmatter}\n${body}\n` : frontmatter;
}

/** Write the entry's Markdown mirror. Desktop writes the .md file;
 *  browser keeps the text in IndexedDB alongside the audio. */
export async function saveJournalMarkdown(entry: JournalEntry): Promise<string> {
  const markdown = buildJournalMarkdown(entry);
  if (isTauriRuntime()) {
    return invoke<string>("save_journal_markdown", {
      entryId: entry.id,
      date: entry.date,
      content: markdown,
    });
  }
  await idbPut(IDB_MARKDOWN_STORE, { id: entry.id, content: markdown });
  return `idb:${entry.id}`;
}

export async function loadJournalMarkdown(entryId: string): Promise<string | null> {
  if (isTauriRuntime()) {
    return null; // Desktop reads the .md file directly from data/journals/.
  }
  const record = await idbGet<{ id: string; content: string }>(
    IDB_MARKDOWN_STORE,
    entryId,
  );
  return record?.content ?? null;
}

/** Remove audio + Markdown mirrors for an entry (best-effort). */
export async function deleteJournalFiles(entry: JournalEntry): Promise<void> {
  await deleteJournalAudio(entry.audioFileName);
  if (isTauriRuntime()) {
    const [yyyy, mm] = entry.date.split("-");
    if (yyyy && mm) {
      await invoke("delete_journal_file", {
        relPath: `${yyyy}/${mm}/${entry.id}.md`,
      }).catch(() => undefined);
    }
  } else {
    await idbDelete(IDB_MARKDOWN_STORE, entry.id).catch(() => undefined);
  }
}
