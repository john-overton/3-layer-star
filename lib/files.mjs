import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUTPUT_DIR = path.resolve('output');
const MAX_SEGMENT_LEN = 80;

function sanitizeSegment(seg) {
  return seg
    .toLowerCase()
    .replace(/[^a-z0-9\-_]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, MAX_SEGMENT_LEN) || '_empty';
}

export function urlToFilePath(urlStr) {
  const url = new URL(urlStr);
  const domain = url.hostname;

  let segments;
  if (url.pathname === '/' || url.pathname === '') {
    segments = ['_root'];
  } else {
    segments = url.pathname
      .replace(/^\//, '')
      .replace(/\/$/, '')
      .split('/')
      .map(sanitizeSegment);
  }

  // Append meaningful query params to last segment
  const params = [...url.searchParams.entries()];
  if (params.length > 0) {
    const paramStr = params.map(([k, v]) => `${k}-${v}`).join('--');
    segments[segments.length - 1] += '--' + sanitizeSegment(paramStr);
  }

  const dirPath = path.join(OUTPUT_DIR, domain, ...segments);
  const filePath = path.join(dirPath, 'page.md');
  return { dirPath, filePath, domain };
}

export function relativePath(fromUrl, toUrl) {
  const from = urlToFilePath(fromUrl).filePath;
  const to = urlToFilePath(toUrl).filePath;
  return path.relative(path.dirname(from), to);
}

export async function writePage(urlStr, markdown) {
  const { dirPath, filePath } = urlToFilePath(urlStr);
  await mkdir(dirPath, { recursive: true });
  await writeFile(filePath, markdown, 'utf-8');
  return filePath;
}

export { OUTPUT_DIR };
