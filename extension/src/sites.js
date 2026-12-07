// Exact origin matching intentionally excludes sibling domains and subdomains.
export function safeOrigin(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const raw = value.trim();
    const url = new URL(raw.includes("://") ? raw : `https://${raw}`);
    if (url.username || url.password) return null;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return url.origin;
  } catch { return null; }
}

export function canFill(savedUrl, tabUrl) {
  const origin = safeOrigin(savedUrl);
  return origin !== null && origin === safeOrigin(tabUrl);
}

export function filterLogins(items, query, tabUrl, siteOnly) {
  const q = query.trim().toLocaleLowerCase();
  return items.filter((item) => (!siteOnly || canFill(item.url, tabUrl)) &&
    [item.name, item.username, item.url].some((value) => value.toLocaleLowerCase().includes(q)))
    .sort((a, b) => Number(canFill(b.url, tabUrl)) - Number(canFill(a.url, tabUrl)) || a.name.localeCompare(b.name));
}
