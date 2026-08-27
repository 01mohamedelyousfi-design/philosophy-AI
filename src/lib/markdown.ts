// Markdown rendering + XSS sanitization for assistant messages.
//
// markdown-it turns model output into HTML (headings, lists, links, tables,
// code); DOMPurify then strips anything dangerous (javascript: URLs, event
// handlers, injected markup) before the HTML is injected into the DOM.

import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';

// html:false means raw HTML in model output is escaped, not parsed.
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
});

export function renderMarkdown(text: string): string {
  const html = md.render(text);
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}
