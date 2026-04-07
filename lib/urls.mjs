const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'ref', 'mc_cid', 'mc_eid', 'msclkid', 'dclid',
  '_ga', '_gl', 'yclid', 'twclid',
]);

export function normalizeUrl(href, baseUrl) {
  let url;
  try {
    url = new URL(href, baseUrl);
  } catch {
    return null;
  }

  // Only http(s)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  // Strip fragment
  url.hash = '';

  // Remove tracking params
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.has(key)) {
      url.searchParams.delete(key);
    }
  }

  // Sort remaining params for consistent dedup
  url.searchParams.sort();

  // Normalize trailing slash (keep root /)
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  return url.toString();
}

export function isSameDomain(candidateUrl, seedUrl) {
  try {
    const candidate = new URL(candidateUrl);
    const seed = new URL(seedUrl);
    return candidate.hostname === seed.hostname;
  } catch {
    return false;
  }
}

export function extractLinks(html, pageUrl) {
  const links = [];
  // Match href attributes in anchor tags
  const regex = /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const normalized = normalizeUrl(match[1], pageUrl);
    if (normalized) links.push(normalized);
  }
  return [...new Set(links)];
}
