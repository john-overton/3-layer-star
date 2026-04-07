import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';

export function extractContent(html, url) {
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const article = reader.parse();

  if (!article) {
    // Fallback: strip scripts/styles and grab body
    const doc = dom.window.document;
    for (const el of doc.querySelectorAll('script, style, nav, header, footer')) {
      el.remove();
    }
    const body = doc.querySelector('body');
    return {
      title: doc.title || '',
      content: body ? body.innerHTML : '',
    };
  }

  return {
    title: article.title || '',
    content: article.content || '',
  };
}
