import TurndownService from 'turndown';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
});

// Remove images to keep output text-only
turndown.addRule('removeImages', {
  filter: 'img',
  replacement: () => '',
});

export function toMarkdown(html) {
  return turndown.turndown(html);
}

export function formatPage({ url, title, depth, content, scraped }) {
  const frontmatter = [
    '---',
    `url: ${url}`,
    `title: "${title.replace(/"/g, '\\"')}"`,
    `scraped: ${scraped}`,
    `depth: ${depth}`,
    '---',
  ].join('\n');

  return `${frontmatter}\n\n# ${title}\n\n${content}\n`;
}
