import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crawl } from './lib/crawler.mjs';
import { urlToFilePath, relativePath, OUTPUT_DIR } from './lib/files.mjs';

// Read seed URLs from urls.txt
const urlsFile = process.argv[2] || 'urls.txt';
const raw = await readFile(urlsFile, 'utf-8');
const seedUrls = raw
  .split('\n')
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('#'));

if (seedUrls.length === 0) {
  console.error('No URLs found in', urlsFile);
  process.exit(1);
}

console.log(`\n🕷  Starting scrape of ${seedUrls.length} seed URL(s)...\n`);

let pageCount = 0;
const visited = await crawl(seedUrls, {
  onPage: () => { pageCount++; },
});

// Collect pages by domain
const domains = new Map();
for (const [url, info] of visited) {
  if (!info) continue;
  const { domain } = urlToFilePath(url);
  if (!domains.has(domain)) domains.set(domain, []);
  // Avoid duplicate entries (same page might be stored under original + final URL)
  const existing = domains.get(domain);
  if (!existing.some(p => p.filePath === info.filePath)) {
    existing.push({ ...info, normalizedUrl: url });
  }
}

// Rewrite internal links in saved pages
console.log('\n📝 Rewriting internal links...');
for (const [url, info] of visited) {
  if (!info) continue;
  try {
    let content = await readFile(info.filePath, 'utf-8');
    let changed = false;

    for (const [otherUrl, otherInfo] of visited) {
      if (!otherInfo || otherUrl === url) continue;
      // Replace absolute URLs with relative paths
      if (content.includes(otherUrl)) {
        const rel = relativePath(url, otherUrl);
        content = content.replaceAll(otherUrl, rel);
        changed = true;
      }
    }

    if (changed) {
      await writeFile(info.filePath, content, 'utf-8');
    }
  } catch {
    // Skip files that can't be read
  }
}

// Generate per-domain indexes
for (const [domain, pages] of domains) {
  pages.sort((a, b) => a.filePath.localeCompare(b.filePath));

  const domainDir = path.join(OUTPUT_DIR, domain);
  await mkdir(domainDir, { recursive: true });

  const lines = [`# ${domain}\n`, `Pages: ${pages.length}\n`];

  for (const page of pages) {
    const rel = path.relative(domainDir, page.filePath);
    const indent = '  '.repeat(page.depth);
    lines.push(`${indent}- [${page.title}](${rel}) (depth ${page.depth})`);
  }

  await writeFile(path.join(domainDir, '_index.md'), lines.join('\n') + '\n', 'utf-8');
}

// Generate master index
const now = new Date().toISOString();
const masterLines = [
  `# Scrape Results\n`,
  `Completed: ${now} | Pages: ${pageCount}\n`,
  `## Sites\n`,
];

for (const [domain, pages] of domains) {
  masterLines.push(`- [${domain}](./${domain}/_index.md) (${pages.length} pages)`);
}

await mkdir(OUTPUT_DIR, { recursive: true });
await writeFile(path.join(OUTPUT_DIR, 'index.md'), masterLines.join('\n') + '\n', 'utf-8');

console.log(`\n✅ Done! ${pageCount} pages saved to ${OUTPUT_DIR}/`);
console.log(`   Open output/index.md to browse results.\n`);
