import { describe, expect, it } from 'vitest';

import { articleSummaryExportFilename, buildArticleSummaryHtml } from '@/lib/ai/article-summary';

describe('article summary HTML export', () => {
  it('escapes article content and includes reference links', () => {
    const html = buildArticleSummaryHtml({
      title: 'A <Title>',
      sourceName: 'Source & Co',
      tldr: 'Short <summary>.',
      keyPoints: ['Use references.', 'Escape HTML.'],
      referenceLinks: [{ title: 'Original <article>', url: 'https://example.com/story?a=1&b=2' }],
    });

    expect(html).toContain('A &lt;Title&gt;');
    expect(html).toContain('Source &amp; Co');
    expect(html).toContain('Short &lt;summary&gt;.');
    expect(html).toContain('Use references.');
    expect(html).toContain('Original &lt;article&gt;');
    expect(html).toContain('https://example.com/story?a=1&amp;b=2');
  });

  it('escapes reference attributes', () => {
    const html = buildArticleSummaryHtml({
      title: 'Reference safety',
      sourceName: 'Source',
      tldr: 'Short summary.',
      keyPoints: ['Keep exported HTML inert.'],
      referenceLinks: [
        {
          title: 'Quoted link',
          url: 'https://example.com/story?title=\"bad\"&next=`tick`',
        },
      ],
    });

    expect(html).toContain(
      'https://example.com/story?title=&quot;bad&quot;&amp;next=&#96;tick&#96;',
    );
    expect(html).not.toContain('"bad"');
  });

  it('generates stable HTML filenames from article titles', () => {
    expect(articleSummaryExportFilename({ title: 'An AI TLDR: What changed?' })).toBe(
      'an-ai-tldr-what-changed.html',
    );
    expect(articleSummaryExportFilename({ title: '!!!' })).toBe('article-summary.html');
  });
});
