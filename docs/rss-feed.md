# RSS Feeds in the Resource Library

The RSS feature sits inside the Resource Library in Camellia. You add feed
addresses for sites and blogs you follow, press Refresh Feeds, and Camellia
caches the incoming articles on your device so you can scan them in one place.
It suits readers who save articles for later, keep a small set of trusted
sources, and want those sources to live next to the resources they already
save by hand.

Articles stay as short cached entries, not as a built-in reader. You read the
full story in your browser. The saved copy in Camellia holds the title, the
source link, a short summary, and the publish date when the feed provides one.

## What it Does

- Holds a list of feed URLs that you add and remove yourself.
- Accepts RSS and Atom feeds over https.
- Fetches every configured feed in one refresh run.
- Caches fetched articles locally in the `rss_articles` table.
- Shows each cached article with its feed address, publish date, and summary.
- Marks articles as read, removes single articles from the cache, and saves
  an article into the Resource Library as an Article resource.
- Reports failures per feed instead of stopping the whole refresh run when
  one feed fails.

The screen has two parts. The RSS Feeds card holds the URL list, the add
field, and the refresh button. The Feed Articles card appears below it only
after a refresh stores at least one article.

## How it Works

### Where the Data Lives

| Item | Stored as |
| --- | --- |
| Feed URLs | The `camellia-rss-feeds` setting, held as a JSON list of strings |
| Cached articles | Rows in the `rss_articles` table |
| Read state | The `is_read` flag on each cached article row |
| Saved articles | Rows in the resources list, with category Article and the tag `rss` |

Feed URLs go through the app settings layer. The setting writes to a
database-backed store and to a localStorage mirror. On load, Camellia reads
the database value first and falls back to the mirror when the database
value is missing or unreadable. A malformed stored value returns an empty
list rather than an error screen.

Each cached article stores a stable id. The id comes from a hash of the
article link, with a fallback that combines the feed address and the title
when a link is missing. The same link gives the same id on every refresh, so
an article keeps its identity across runs. Refresh also reads the current
read state before writing, so an article you marked read stays read after
the next refresh.

### What a Refresh Does

1. Camellia reads the configured feed URLs.
2. It loads the cached articles and records which ids are already read.
3. It fetches each feed one at a time and parses the entries it finds.
4. It drops entries with neither a link nor a title.
5. It trims each summary to 500 characters.
6. It writes the articles to the cache with the current time as the fetch time.
7. It counts the articles written and collects one error entry per failed feed.

One failed feed does not cancel the others. The count in the status line
covers the feeds that succeed, and the failure messages name the problem for
the feeds that do not.

### Fetching on the Desktop App

In the desktop app, fetching runs outside the webview. The backend makes the
request, parses the feed, and hands the parsed articles back to the
interface. Two limits shape that choice:

- The app content security policy blocks arbitrary webview requests, and the
  RSS reader leaves that policy as it stands.
- Many feed hosts refuse browser cross-origin requests but answer a plain
  server request without trouble.

The desktop fetch path applies these rules:

| Rule | Detail |
| --- | --- |
| Scheme | https only. Plain http and other schemes are refused. |
| Address check | The host resolves first, and every resolved address must be a public address. Loopback, private network, link-local, multicast, broadcast, and unspecified addresses are refused. The cloud metadata address at 169.254.169.254 falls under link-local and is refused. |
| Redirects | Redirects are followed by hand, up to five hops. Each new address passes the scheme and address checks again. |
| Time limit | A feed request times out after 20 seconds. |
| Size limit | A response larger than 10 MB is refused. |
| Status codes | Redirect codes 301, 302, 307, and 308 are followed. Other non-2xx responses return an error for that feed. |

The address check leaves one residual risk worth stating plainly. The host
resolves once for the check and the HTTP client resolves again when it
connects. A hostile server could change its answer between the two lookups.
The check still blocks direct private addresses, literal local addresses,
and hostnames that resolve to local addresses at check time.

### Fetching in a Browser

Outside the desktop app, the browser path fetches the feed URL directly and
parses RSS items and Atom entries with a small built-in extractor. This path
strips HTML tags from summaries, while the desktop path returns the summary
text from the feed parser and the interface trims it to 500 characters.

Browser fetching depends on the feed host. A host that blocks cross-origin
browser requests causes that feed to fail in the browser path, with the
error shown in the status line. The same feed often works in the desktop
app. Treat a browser failure as a host restriction first, not as proof that
the feed address is wrong.

### Reading the Cached List

Articles sort in the order the storage layer returns them. Each entry shows
the title as a link when the link passes the app URL safety check, plus the
feed address, the first 10 characters of the publish date when one exists,
and a Read marker for read entries.

The list renders 50 articles at a time. A Show more button adds 50 more and
states how many remain. The same 50-at-a-time rule applies to saved
resources above the feed section.

## How to Use It

1. Open Resource Library.
2. Scroll to the RSS Feeds card.
3. Paste a feed address that starts with https:// into the feed field.
4. Select Add Feed.
5. Repeat steps 3 and 4 for each feed you want to follow.
6. Select Refresh Feeds and wait for the status line to report a count.
7. Scroll to Feed Articles and scan the cached entries.
8. Select an article title to open the full story in your browser.
9. Select Mark Read on entries you finish, or Remove on entries you do not want.
10. Select Save to Library on entries you want to keep as saved resources.
11. Select the x beside a feed address to remove that feed from your list.

Adding a feed checks three things before it accepts the address: the address
starts with `https://`, it passes the app URL safety check, and it is not
already in your list. A rejected address shows a short message in the RSS
Feeds card. The add step does not contact the feed, so a mistyped address
that passes these checks stays in your list until a refresh reports the
failure.

Saving an article to the library copies its title, link, and summary into a
new saved resource. The copy keeps the summary text as its description and
carries only the `rss` tag. Edit the saved resource later if you want more
tags or a different category.

## Good to Know

- Refresh runs only when you select Refresh Feeds. The button stays disabled
  while a refresh runs and while your feed list is empty. Feeds never update
  on a schedule.
- Removing a feed address deletes the address from your list. It leaves the
  already cached articles from that feed in place. Remove those articles one
  by one from the Feed Articles list if you want them gone.
- Removing an article deletes that cached entry. It does not delete a copy
  you saved to the library, and a later refresh can fetch the same article
  again from a feed that still lists it.
- Mark Read changes the cached entry only. Opening an article in your
  browser does not mark it read for you.
- The Save to Library button disables itself for the rest of the current
  screen session after a successful save. That guard lives in screen state,
  not in storage. Reload the screen and the button returns, and a second
  save creates a second library entry for the same article.
- Summaries stop at 500 characters. Long descriptions in a feed appear cut
  off in the cache and in any library copy made from them.
- Publish dates come from the feed. Some feeds omit them, and those entries
  show no date. The date shown is the first 10 characters of the stored
  value, so entries carry a day but no time of day in the list.
- An entry needs a link or a title to enter the cache. Entries with neither
  are skipped without a warning.
- Local and private network feeds do not work on the desktop path. An
  address that points at your own machine or your home network is refused
  before any request leaves the app, and the refusal appears as a per-feed
  error.
- Redirect chains stop after five hops. A feed that hops more than five
  times returns an error for that refresh run.
- A feed larger than 10 MB, a response slower than 20 seconds, and a
  non-2xx status each fail that feed for the run. Other feeds in the same
  run still cache their articles.
