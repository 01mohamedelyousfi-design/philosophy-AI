// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('renders headings, lists, bold, links, tables and inline code', () => {
    const html = renderMarkdown(
      '## عنوان\n\n- نقطة\n\n**غامق** و [رابط](https://example.com)\n\n| أ | ب |\n|---|---|\n| 1 | 2 |\n\n`كود`',
    );
    expect(html).toContain('<h2>');
    expect(html).toContain('<li>');
    expect(html).toContain('<strong>غامق</strong>');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('<table>');
    expect(html).toContain('<code>');
  });

  it('escapes raw HTML tags (no <script> or <img> elements survive)', () => {
    const html = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
  });

  it('neutralizes javascript: URLs in links', () => {
    // markdown-it refuses to create a link for unsafe schemes, so the input
    // stays inert text rather than becoming a clickable anchor.
    const html = renderMarkdown('[خطر](javascript:alert(1))');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('<a');
  });

  it('preserves Arabic text', () => {
    const html = renderMarkdown('مرحبا بالحكمة');
    expect(html).toContain('مرحبا بالحكمة');
  });
});
