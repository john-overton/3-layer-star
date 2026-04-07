import { chromium } from 'playwright';
import { normalizeUrl, isSameDomain, extractLinks } from './urls.mjs';
import { extractContent } from './extractor.mjs';
import { toMarkdown, formatPage } from './markdown.mjs';
import { writePage } from './files.mjs';

const MAX_DEPTH = 3;
const CONCURRENCY = 5;
const NAV_TIMEOUT = 30_000;
const DELAY_MS = 500;

function createSemaphore(limit) {
  let active = 0;
  const waiting = [];
  return {
    async acquire() {
      if (active < limit) { active++; return; }
      await new Promise(resolve => waiting.push(resolve));
      active++;
    },
    release() {
      active--;
      if (waiting.length > 0) waiting.shift()();
    },
  };
}

export async function crawl(seedUrls, { onPage } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });
  const visited = new Map(); // normalized url -> { url, title, depth, filePath }
  const queue = [];
  const sem = createSemaphore(CONCURRENCY);

  // Map each seed URL to its domain for same-domain checks
  const seedDomains = new Map();
  for (const seed of seedUrls) {
    const normalized = normalizeUrl(seed);
    if (!normalized) continue;
    seedDomains.set(normalized, seed);
    queue.push({ url: normalized, seedUrl: seed, depth: 0 });
  }

  let idx = 0;
  const inFlight = [];

  while (idx < queue.length || inFlight.length > 0) {
    // Launch tasks up to concurrency limit
    while (idx < queue.length) {
      const item = queue[idx];
      idx++;

      if (visited.has(item.url)) continue;
      visited.set(item.url, null); // mark as in-progress

      const task = processPage(context, item, visited, queue, seedDomains, sem, onPage);
      inFlight.push(task);

      // If we've hit concurrency, wait for one to finish
      if (inFlight.length >= CONCURRENCY) {
        await Promise.race(inFlight);
        // Remove settled promises
        for (let i = inFlight.length - 1; i >= 0; i--) {
          const status = await Promise.race([inFlight[i].then(() => 'done'), Promise.resolve('pending')]);
          if (status === 'done') inFlight.splice(i, 1);
        }
      }
    }

    // Wait for all remaining in-flight
    if (inFlight.length > 0) {
      await Promise.race(inFlight);
      for (let i = inFlight.length - 1; i >= 0; i--) {
        const status = await Promise.race([inFlight[i].then(() => 'done'), Promise.resolve('pending')]);
        if (status === 'done') inFlight.splice(i, 1);
      }
    }
  }

  await context.close();
  await browser.close();

  return visited;
}

async function processPage(context, item, visited, queue, seedDomains, sem, onPage) {
  await sem.acquire();
  const page = await context.newPage();

  try {
    const { url, seedUrl, depth } = item;
    console.log(`[depth:${depth}] ${url}`);

    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: NAV_TIMEOUT,
    });

    if (!response) {
      console.log(`  ⚠ No response for ${url}`);
      return;
    }

    // Check content type
    const contentType = response.headers()['content-type'] || '';
    if (!contentType.includes('text/html')) {
      console.log(`  ⚠ Skipping non-HTML: ${contentType}`);
      return;
    }

    // Use the final URL after redirects
    const finalUrl = page.url();
    const normalizedFinal = normalizeUrl(finalUrl);

    // Wait a moment for dynamic content
    await page.waitForTimeout(1000);

    const html = await page.content();
    const { title, content } = extractContent(html, finalUrl);
    const markdown = toMarkdown(content);
    const scraped = new Date().toISOString();

    const formatted = formatPage({
      url: finalUrl,
      title: title || finalUrl,
      depth,
      content: markdown,
      scraped,
    });

    const filePath = await writePage(normalizedFinal || url, formatted);

    const pageInfo = { url: finalUrl, title: title || finalUrl, depth, filePath };
    visited.set(url, pageInfo);
    if (normalizedFinal && normalizedFinal !== url) {
      visited.set(normalizedFinal, pageInfo);
    }

    if (onPage) onPage(pageInfo);

    // Extract and enqueue links if within depth limit
    if (depth < MAX_DEPTH) {
      const links = extractLinks(html, finalUrl);
      for (const link of links) {
        if (!visited.has(link) && isSameDomain(link, seedUrl)) {
          queue.push({ url: link, seedUrl, depth: depth + 1 });
        }
      }
    }

    // Rate limit
    await new Promise(r => setTimeout(r, DELAY_MS));
  } catch (err) {
    console.log(`  ✗ Error: ${err.message}`);
  } finally {
    await page.close();
    sem.release();
  }
}
