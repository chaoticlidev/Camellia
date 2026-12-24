/**
 * RSS feed management and refresh (Phase 10, Step 10.2).
 *
 * Desktop: fetching/parsing happens in the Rust backend (`fetch_rss_feed`,
 * ureq + feed-rs) because the app CSP blocks arbitrary webview fetches and
 * many hosts block browser CORS. Browser dev: direct fetch with a small
 * DOMParser-based RSS/Atom extractor as fallback (may fail on CORS —
 * surfaced per-feed, never silently).
 *
 * Feed URLs persist in DB-backed settings (`camellia-rss-feeds`); fetched
 * articles cache into the `rss_articles` table via the storage layer.
 */
import { invoke } from "@tauri-apps/api/core";
import {
  getRssArticles,
  upsertRssArticles,
  rssArticleId,
} from "../db/storage";
import type { RssArticle } from "../db/models";
import { SETTING_KEYS, persistSetting, loadSetting } from "./appSettings";
import { isTauriRuntime } from "./journalFiles";

export interface FetchedArticle {
  title: string;
  link: string;
  summary: string;
  published_at: string | null;
}

export interface RefreshResult {
  fetched: number;
  errors: { url: string; message: string }[];
}

const FEEDS_KEY = SETTING_KEYS.rssFeeds;

export function getFeedUrls(): string[] {
  try {
    const raw = localStorage.getItem(FEEDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function loadFeedUrls(): Promise<string[]> {
  const fromDb = await loadSetting(FEEDS_KEY);
  if (fromDb) {
    try {
      const parsed = JSON.parse(fromDb);
      if (Array.isArray(parsed)) {
        return parsed.filter((u): u is string => typeof u === "string" && u.trim().length > 0);
      }
    } catch {
      // fall through to mirror
    }
  }
  return getFeedUrls();
}

export function saveFeedUrls(urls: string[]): void {
  persistSetting(FEEDS_KEY, JSON.stringify(urls));
}

function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Minimal RSS 2.0 / Atom extraction for the browser fallback path. */
export function parseFeedXmlBrowser(xml: string): FetchedArticle[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const items = doc.querySelectorAll("item");
  if (items.length > 0) {
    return [...items].map((item) => ({
      title: item.querySelector("title")?.textContent?.trim() ?? "",
      link: item.querySelector("link")?.textContent?.trim() ?? "",
      summary: stripHtml(item.querySelector("description")?.textContent ?? ""),
      published_at: item.querySelector("pubDate")?.textContent?.trim() || null,
    }));
  }
  const entries = doc.querySelectorAll("entry");
  return [...entries].map((entry) => ({
    title: entry.querySelector("title")?.textContent?.trim() ?? "",
    link: entry.querySelector("link")?.getAttribute("href") ?? "",
    summary: stripHtml(
      entry.querySelector("summary")?.textContent ??
        entry.querySelector("content")?.textContent ??
        "",
    ),
    published_at:
      entry.querySelector("published")?.textContent?.trim() ||
      entry.querySelector("updated")?.textContent?.trim() ||
      null,
  }));
}

async function fetchFeedBrowser(url: string): Promise<FetchedArticle[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${url}`);
  }
  const xml = await response.text();
  return parseFeedXmlBrowser(xml);
}

async function fetchFeed(url: string): Promise<FetchedArticle[]> {
  if (isTauriRuntime()) {
    return invoke<FetchedArticle[]>("fetch_rss_feed", { url });
  }
  return fetchFeedBrowser(url);
}

/**
 * Refresh every configured feed: fetch, parse, cache locally (preserving
 * read state), and report per-feed errors without failing the whole run.
 */
export async function refreshFeeds(urls: string[]): Promise<RefreshResult> {
  const errors: RefreshResult["errors"] = [];
  let fetched = 0;
  const nowIso = new Date().toISOString();

  const existing = await getRssArticles();
  const readById = new Map(existing.map((a) => [a.id, a.is_read]));

  for (const url of urls) {
    try {
      const articles = await fetchFeed(url);
      const mapped: RssArticle[] = articles
        .filter((a) => a.link || a.title)
        .map((a) => {
          const id = rssArticleId(a.link || `${url}#${a.title}`);
          return {
            id,
            feed_url: url,
            title: a.title || a.link,
            link: a.link,
            summary: a.summary.slice(0, 500),
            published_at: a.published_at,
            fetched_at: nowIso,
            is_read: readById.get(id) ?? false,
          };
        });
      await upsertRssArticles(mapped);
      fetched += mapped.length;
    } catch (err) {
      errors.push({
        url,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return { fetched, errors };
}
