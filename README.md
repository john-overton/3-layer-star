# 3-Layer Star

A recursive web scraper that captures website content as locally browsable Markdown files, up to 3 links deep.

Uses a real headless browser (Playwright + Chromium) to render pages, then extracts the main body content using Mozilla's Readability algorithm — the same one behind Firefox Reader Mode. Scripts, styles, navigation, ads, and other chrome are stripped out, leaving just the article content.

## Quick Start

```bash
npm install
npx playwright install chromium
```

Add URLs to `urls.txt` (one per line):

```
https://example.com
https://docs.somesite.com/getting-started
# Lines starting with # are ignored
```

Run:

```bash
npm run scrape
```

Results go to `output/`. Open `output/index.md` to start browsing.

## How It Works

1. Reads seed URLs from `urls.txt`
2. Visits each URL in a headless Chromium browser
3. Extracts the main content (Readability) and converts to Markdown (Turndown)
4. Follows same-domain links via BFS, up to 3 levels deep
5. Saves each page as `output/<domain>/<url-path>/page.md`
6. Rewrites internal links to relative file paths for local navigation
7. Generates index files per domain and a master index

Only links within the same domain are followed — external links are left as absolute URLs in the Markdown.

## Output Structure

```
output/
├── index.md                    # Master index with links to all domains
├── example.com/
│   ├── _index.md               # All pages for this domain
│   ├── _root/
│   │   └── page.md             # https://example.com/
│   ├── about/
│   │   └── page.md             # https://example.com/about
│   └── docs/
│       └── api/
│           └── page.md         # https://example.com/docs/api
└── another-site.org/
    ├── _index.md
    └── ...
```

Each `page.md` includes YAML frontmatter with the source URL, page title, scrape timestamp, and crawl depth.

## Configuration

Edit the constants at the top of `lib/crawler.mjs`:

| Setting | Default | Description |
|---|---|---|
| `MAX_DEPTH` | `3` | How many links deep to follow |
| `CONCURRENCY` | `5` | Parallel browser tabs |
| `DELAY_MS` | `500` | Milliseconds between requests (rate limiting) |
| `NAV_TIMEOUT` | `30000` | Page load timeout in milliseconds |

## URL Input

You can also pass a different URL file as an argument:

```bash
node scrape.mjs my-urls.txt
```

## What Gets Filtered

- **Removed:** scripts, styles, navigation, headers, footers, sidebars, ads, cookie banners, images
- **Kept:** article/main body text, headings, links, lists, tables, code blocks
- **URL cleanup:** tracking parameters (`utm_*`, `fbclid`, etc.) are stripped, fragments are removed, and URLs are normalized to avoid duplicate crawls
