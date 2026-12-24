/**
 * Resource Library (Phase 10): saved resources with category filtering
 * and search, plus RSS feed management and the cached article list.
 * Articles can be saved into the library or marked read/deleted.
 */
import { useCallback, useEffect, useState } from "react";
import { v4 as uuid } from "uuid";
import {
  RESOURCE_CATEGORIES,
  type Resource,
  type RssArticle,
} from "../../db/models";
import {
  getResources,
  deleteResource,
  upsertResource,
  getRssArticles,
  markRssArticleRead,
  deleteRssArticle,
} from "../../db/storage";
import {
  getFeedUrls,
  loadFeedUrls,
  saveFeedUrls,
  refreshFeeds,
} from "../../services/rss";
import { Card } from "../common/Card";
import { Button } from "../common/Button";
import { Input } from "../common/FormElements";
import { ChipGroup } from "../common/ChipGroup";
import { ConfirmModal } from "../common/ConfirmModal";
import { Icon } from "../common/Icon";
import { ResourceForm, type ResourcePrefill } from "./ResourceForm";
import { isSafeHttpUrl } from "../../services/urlSafety";

const ALL_CATEGORY = "All";

export function ResourceList() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [articles, setArticles] = useState<RssArticle[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_CATEGORY);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Resource | null>(null);
  const [prefill, setPrefill] = useState<ResourcePrefill | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Resource | null>(null);
  const [feedUrls, setFeedUrls] = useState<string[]>([]);
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [feedMessage, setFeedMessage] = useState<string | null>(null);
  const [savedArticleIds, setSavedArticleIds] = useState<Set<string>>(new Set());
  // Incremental rendering for long lists (1000+ entries stay fast).
  const PAGE_SIZE = 50;
  const [visibleResourceCount, setVisibleResourceCount] = useState(PAGE_SIZE);
  const [visibleArticleCount, setVisibleArticleCount] = useState(PAGE_SIZE);

  const loadAll = useCallback(async () => {
    const [resourceList, articleList, urls] = await Promise.all([
      getResources(),
      getRssArticles(),
      loadFeedUrls(),
    ]);
    setResources(resourceList);
    setArticles(articleList);
    setFeedUrls(urls);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setVisibleResourceCount(PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, categoryFilter]);

  const filteredResources = resources.filter((r) => {
    const matchesCategory =
      categoryFilter === ALL_CATEGORY || r.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.tags.some((t) => t.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  const categories = [ALL_CATEGORY, ...RESOURCE_CATEGORIES];

  const handleSaveArticleToLibrary = async (article: RssArticle) => {
    const now = new Date().toISOString();
    await upsertResource({
      id: uuid(),
      title: article.title,
      url: article.link,
      description: article.summary,
      category: "Article",
      tags: ["rss"],
      created_at: now,
      updated_at: now,
    });
    setSavedArticleIds((prev) => new Set(prev).add(article.id));
    await loadAll();
  };

  const handleRefreshFeeds = async () => {
    setFeedMessage(null);
    setRefreshing(true);
    try {
      const result = await refreshFeeds(feedUrls);
      await loadAll();
      if (result.errors.length > 0) {
        setFeedMessage(
          `Fetched ${result.fetched} article(s). ${result.errors.length} feed(s) failed: ` +
            result.errors.map((e) => e.message).join(" "),
        );
      } else {
        setFeedMessage(`Refreshed: ${result.fetched} article(s) cached locally.`);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleAddFeed = () => {
    const url = newFeedUrl.trim();
    if (!url) return;
    if (!/^https:\/\//i.test(url) || !isSafeHttpUrl(url)) {
      setFeedMessage("Feed URL must be a valid https:// URL (plain http is not accepted).");
      return;
    }
    if (feedUrls.includes(url)) {
      setFeedMessage("That feed is already configured.");
      return;
    }
    const next = [...feedUrls, url];
    setFeedUrls(next);
    saveFeedUrls(next);
    setNewFeedUrl("");
    setFeedMessage(null);
  };

  const handleRemoveFeed = (url: string) => {
    const next = feedUrls.filter((u) => u !== url);
    setFeedUrls(next);
    saveFeedUrls(next);
  };

  if (showForm) {
    return (
      <div style={{ padding: "20px 16px" }}>
        <ResourceForm
          editingResource={editing}
          prefill={prefill}
          onSaved={() => {
            setShowForm(false);
            setEditing(null);
            setPrefill(null);
            void loadAll();
          }}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
            setPrefill(null);
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ padding: "20px 16px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <h2 className="page-title" style={{ marginBottom: 0 }}>
          Resource Library
        </h2>
        <Button
          onClick={() => {
            setEditing(null);
            setPrefill(null);
            setShowForm(true);
          }}
        >
          + New
        </Button>
      </div>

      <Input
        placeholder="Search resources..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search resources"
        style={{ marginBottom: "12px" }}
      />
      <div style={{ marginBottom: "16px" }}>
        <ChipGroup
          options={categories}
          selected={categoryFilter}
          onChange={(v) => setCategoryFilter(v as string)}
        />
      </div>

      {filteredResources.length === 0 ? (
        <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "16px" }}>
          {resources.length === 0
            ? 'No saved resources yet. Tap "+ New" or save an article from your feeds below.'
            : "No resources match your search and filter."}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "20px" }}>
          {filteredResources.slice(0, visibleResourceCount).map((r) => (
            <Card key={r.id}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "15px", fontWeight: 500, color: "var(--text-primary)", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    {r.url && isSafeHttpUrl(r.url) ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        {r.title || r.url}
                      </a>
                    ) : (
                      r.title || "Untitled"
                    )}
                    <span className="badge-success">{r.category}</span>
                  </div>
                  {r.description && (
                    <p style={{ fontSize: "13px", color: "var(--text-tertiary)", marginTop: "4px", lineHeight: 1.5 }}>
                      {r.description}
                    </p>
                  )}
                  {r.tags.length > 0 && (
                    <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                      {r.tags.map((t) => `#${t}`).join(" ")}
                    </p>
                  )}
                </div>
                <div style={{ display: "flex", gap: "4px", flexShrink: 0 }}>
                  <button
                    onClick={() => {
                      setEditing(r);
                      setPrefill(null);
                      setShowForm(true);
                    }}
                    style={rowActionStyle}
                    aria-label={`Edit resource "${r.title}"`}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setDeleteTarget(r)}
                    style={{ ...rowActionStyle, color: "var(--text-muted)" }}
                    aria-label={`Delete resource "${r.title}"`}
                  >
                    x
                  </button>
                </div>
              </div>
            </Card>
          ))}
          {filteredResources.length > visibleResourceCount && (
            <Button
              variant="ghost"
              onClick={() => setVisibleResourceCount((c) => c + PAGE_SIZE)}
              style={{ alignSelf: "center" }}
            >
              Show more ({filteredResources.length - visibleResourceCount} remaining)
            </Button>
          )}
        </div>
      )}

      <Card title="RSS Feeds">
        <p style={{ fontSize: "13px", color: "var(--text-tertiary)", marginBottom: "12px", lineHeight: 1.5 }}>
          Add feed URLs (RSS or Atom) and refresh to cache articles locally
          on this device. Refreshing works in the desktop app even where
          browser CORS would block the feed.
        </p>
        {feedUrls.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
            {feedUrls.map((url) => (
              <div
                key={url}
                style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text-tertiary)" }}
              >
                <Icon name="rss" size={14} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {url}
                </span>
                <button
                  onClick={() => handleRemoveFeed(url)}
                  style={{ ...rowActionStyle, color: "var(--text-muted)" }}
                  aria-label={`Remove feed ${url}`}
                >
                  x
                </button>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
          <Input
            placeholder="https://example.com/feed.xml"
            value={newFeedUrl}
            onChange={(e) => setNewFeedUrl(e.target.value)}
            aria-label="New feed URL"
            style={{ flex: 1 }}
          />
          <Button variant="ghost" onClick={handleAddFeed}>
            Add Feed
          </Button>
        </div>
        <Button onClick={handleRefreshFeeds} disabled={refreshing || feedUrls.length === 0}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="refresh" size={14} />
            {refreshing ? "Refreshing..." : "Refresh Feeds"}
          </span>
        </Button>
        {feedMessage && (
          <p role="status" style={{ fontSize: "12px", color: "var(--text-tertiary)", marginTop: "10px", lineHeight: 1.5 }}>
            {feedMessage}
          </p>
        )}
      </Card>

      {articles.length > 0 && (
        <Card title="Feed Articles">
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {articles.slice(0, visibleArticleCount).map((a) => (
              <div key={a.id} style={{ border: "1px solid var(--border-default)", padding: "10px", marginBottom: "-1px" }}>
                <div style={{ fontSize: "13px", fontWeight: 500, color: a.is_read ? "var(--text-muted)" : "var(--text-primary)" }}>
                  {a.link && isSafeHttpUrl(a.link) ? (
                    <a href={a.link} target="_blank" rel="noopener noreferrer">
                      {a.title || a.link}
                    </a>
                  ) : (
                    a.title || "Untitled"
                  )}
                </div>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                  {a.feed_url}
                  {a.published_at ? ` | ${a.published_at.slice(0, 10)}` : ""}
                  {a.is_read ? " | Read" : ""}
                </p>
                {a.summary && (
                  <p style={{ fontSize: "12px", color: "var(--text-tertiary)", marginTop: "4px", lineHeight: 1.5 }}>
                    {a.summary}
                  </p>
                )}
                <div style={{ display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap" }}>
                  <Button
                    variant="ghost"
                    onClick={() => void handleSaveArticleToLibrary(a)}
                    disabled={savedArticleIds.has(a.id)}
                    aria-label={`Save article "${a.title}" to library`}
                  >
                    {savedArticleIds.has(a.id) ? "Saved to Library" : "Save to Library"}
                  </Button>
                  {!a.is_read && (
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        await markRssArticleRead(a.id);
                        void loadAll();
                      }}
                      aria-label={`Mark article "${a.title}" as read`}
                    >
                      Mark Read
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await deleteRssArticle(a.id);
                      void loadAll();
                    }}
                    aria-label={`Remove article "${a.title}" from cache`}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
            {articles.length > visibleArticleCount && (
              <Button
                variant="ghost"
                onClick={() => setVisibleArticleCount((c) => c + PAGE_SIZE)}
                style={{ alignSelf: "center" }}
              >
                Show more ({articles.length - visibleArticleCount} remaining)
              </Button>
            )}
          </div>
        </Card>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title="Delete Resource?"
        message={`Are you sure you want to delete "${deleteTarget?.title || "Untitled"}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteResource(deleteTarget.id);
            setDeleteTarget(null);
            void loadAll();
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

const rowActionStyle: React.CSSProperties = {
  background: "none",
  border: "none",
  color: "var(--brand-pink)",
  cursor: "pointer",
  fontSize: "12px",
  padding: "6px 6px",
  minHeight: "32px",
  fontFamily: "inherit",
};
