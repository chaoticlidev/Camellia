/**
 * Camellia RSS reader backend (Phase 10, Step 10.2).
 *
 * Fetching happens here, not in the webview, for two reasons:
 *  - The app CSP (`connect-src 'self'`) deliberately blocks arbitrary
 *    webview fetches; feed URLs are user-configured and must not require
 *    weakening it.
 *  - Many feed hosts block browser CORS but serve plain GETs fine.
 *
 * This module only fetches + parses. Caching into the `rss_articles`
 * table is done by the frontend through the normal storage layer, which
 * keeps one write path for both shells and lets the browser dev build
 * fall back to direct fetch when Tauri is unavailable.
 */
use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct FetchedArticle {
    pub title: String,
    pub link: String,
    pub summary: String,
    pub published_at: Option<String>,
}

/// Parse RSS 2.0 / Atom bytes into articles. Pure; unit-tested.
fn parse_feed(bytes: &[u8]) -> Result<Vec<FetchedArticle>, String> {
    let feed = feed_rs::parser::parse(bytes).map_err(|e| format!("parse feed: {e}"))?;
    Ok(feed
        .entries
        .iter()
        .map(|entry| {
            let title = entry
                .title
                .as_ref()
                .map(|t| t.content.trim().to_string())
                .unwrap_or_default();
            let link = entry
                .links
                .first()
                .map(|l| l.href.clone())
                .unwrap_or_default();
            let summary = entry
                .summary
                .as_ref()
                .map(|s| s.content.clone())
                .or_else(|| {
                    entry
                        .content
                        .as_ref()
                        .and_then(|c| c.body.clone())
                })
                .unwrap_or_default();
            let published_at = entry
                .published
                .or(entry.updated)
                .map(|d| d.to_rfc3339());
            FetchedArticle {
                title,
                link,
                summary,
                published_at,
            }
        })
        .collect())
}

/// True only for globally routable unicast addresses. Loopback,
/// RFC1918 private, link-local (incl. cloud metadata 169.254.169.254),
/// multicast, unspecified, and IPv6 unique-local are all rejected.
fn is_public_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            !(v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_multicast()
                || v4.is_unspecified()
                || v4.is_broadcast())
        }
        std::net::IpAddr::V6(v6) => {
            let first = v6.segments()[0];
            !(v6.is_loopback()
                || v6.is_multicast()
                || v6.is_unspecified()
                || (first & 0xffc0) == 0xfe80 // fe80::/10 link-local
                || (first & 0xfe00) == 0xfc00) // fc00::/7 unique-local
        }
    }
}

/// SSRF guard (audit H1): parse the URL, require https, and verify every
/// resolved address is public before connecting. Note the residual
/// DNS-rebinding TOCTOU: ureq re-resolves at connect time; validating
/// the resolution we just performed blocks direct and DNS-based
/// loopback/LAN/metadata targets in practice, and manual redirect
/// handling re-validates every hop.
fn validate_feed_url(url: &str) -> Result<url::Url, String> {
    use std::net::ToSocketAddrs;
    let trimmed = url.trim();
    let parsed = url::Url::parse(trimmed)
        .map_err(|e| format!("invalid feed URL '{url}': {e}"))?;
    if parsed.scheme() != "https" {
        return Err(format!(
            "invalid feed URL '{url}' (expected an https:// URL)"
        ));
    }
    let host = parsed
        .host()
        .ok_or_else(|| format!("invalid feed URL '{url}': missing host"))?;
    let port = parsed.port().unwrap_or(443);
    let ips: Vec<std::net::IpAddr> = match host {
        url::Host::Ipv4(ip) => vec![std::net::IpAddr::V4(ip)],
        url::Host::Ipv6(ip) => vec![std::net::IpAddr::V6(ip)],
        url::Host::Domain(domain) => (domain, port)
            .to_socket_addrs()
            .map_err(|e| format!("cannot resolve feed host '{domain}': {e}"))?
            .map(|addr| addr.ip())
            .collect(),
    };
    if ips.is_empty() {
        return Err(format!("cannot resolve feed host for '{url}'"));
    }
    if ips.iter().any(|ip| !is_public_ip(*ip)) {
        return Err(format!(
            "feed URL '{url}' resolves to a non-public address; refusing to fetch"
        ));
    }
    Ok(parsed)
}

fn fetch_feed_blocking(url: &str) -> Result<Vec<FetchedArticle>, String> {
    use std::io::Read;
    // Automatic redirects disabled: hops are followed manually so every
    // redirect target passes the same SSRF validation.
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .max_redirects(0)
        .build()
        .into();

    let mut current = url.trim().to_string();
    for _ in 0..=5 {
        let parsed = validate_feed_url(&current)?;
        let mut response = agent
            .get(parsed.as_str())
            .header("User-Agent", "Camellia/1.0 RSS reader")
            .call()
            .map_err(|e| format!("fetch feed: {e}"))?;
        let status = response.status().as_u16();
        if [301, 302, 307, 308].contains(&status) {
            let location = response
                .headers()
                .get("location")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string())
                .ok_or("feed redirect without a Location header")?;
            current = parsed
                .join(&location)
                .map_err(|e| format!("invalid redirect target: {e}"))?
                .to_string();
            continue;
        }
        if !(200..300).contains(&status) {
            return Err(format!("fetch feed: HTTP {status}"));
        }
        // Stream to EOF (read_to_vec is capped at 10MB in ureq 3).
        let mut bytes = Vec::new();
        response
            .body_mut()
            .as_reader()
            .read_to_end(&mut bytes)
            .map_err(|e| format!("read feed body: {e}"))?;
        if bytes.len() > 10 * 1024 * 1024 {
            return Err("feed response too large (>10MB)".to_string());
        }
        return parse_feed(&bytes);
    }
    Err("feed redirected too many times".to_string())
}

#[tauri::command]
pub async fn fetch_rss_feed(url: String) -> Result<Vec<FetchedArticle>, String> {
    tauri::async_runtime::spawn_blocking(move || fetch_feed_blocking(&url))
        .await
        .map_err(|e| format!("feed fetch task: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_RSS: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Example Feed</title><link>https://example.com</link>
<item>
  <title>First Post</title>
  <link>https://example.com/first</link>
  <description>A summary of the first post.</description>
  <pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>
</item>
<item>
  <title>Second Post</title>
  <link>https://example.com/second</link>
  <description>Second summary.</description>
</item>
</channel></rss>"#;

    const SAMPLE_ATOM: &str = r#"<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Example</title>
  <entry>
    <title>Atom Entry</title>
    <link href="https://example.com/atom-entry"/>
    <summary>Atom summary text.</summary>
    <published>2026-12-21T09:00:00Z</published>
  </entry>
</feed>"#;

    #[test]
    fn parses_rss_items() {
        let articles = parse_feed(SAMPLE_RSS.as_bytes()).expect("parse rss");
        assert_eq!(articles.len(), 2);
        assert_eq!(articles[0].title, "First Post");
        assert_eq!(articles[0].link, "https://example.com/first");
        assert!(articles[0].summary.contains("first post"));
        assert!(articles[0].published_at.is_some());
        assert_eq!(articles[1].title, "Second Post");
    }

    #[test]
    fn parses_atom_entries() {
        let articles = parse_feed(SAMPLE_ATOM.as_bytes()).expect("parse atom");
        assert_eq!(articles.len(), 1);
        assert_eq!(articles[0].title, "Atom Entry");
        assert_eq!(articles[0].link, "https://example.com/atom-entry");
        assert!(articles[0].published_at.is_some());
    }

    #[test]
    fn rejects_garbage_and_bad_urls() {
        assert!(parse_feed(b"not xml at all").is_err());
        assert!(validate_feed_url("ftp://example.com/feed").is_err());
        assert!(validate_feed_url("example.com/feed").is_err());
        // Public IP literal needs no DNS and must pass.
        assert!(validate_feed_url("https://93.184.216.34/feed.xml").is_ok());
    }

    #[test]
    fn ssrf_guard_rejects_non_public_targets() {
        // Plain HTTP is refused outright (https-only policy).
        assert!(validate_feed_url("http://93.184.216.34/feed.xml").is_err());
        // Loopback / private / link-local / metadata literals.
        assert!(validate_feed_url("https://127.0.0.1/feed.xml").is_err());
        assert!(validate_feed_url("https://169.254.169.254/feed.xml").is_err());
        assert!(validate_feed_url("https://192.168.1.1/feed.xml").is_err());
        assert!(validate_feed_url("https://10.0.0.5/feed.xml").is_err());
        assert!(validate_feed_url("https://172.16.0.9/feed.xml").is_err());
        assert!(validate_feed_url("https://[::1]/feed.xml").is_err());
        assert!(validate_feed_url("https://[fe80::1]/feed.xml").is_err());
        assert!(validate_feed_url("https://[fd00::1]/feed.xml").is_err());
        // Hostnames resolving to loopback are rejected too.
        assert!(validate_feed_url("https://localhost/feed.xml").is_err());
    }
}
