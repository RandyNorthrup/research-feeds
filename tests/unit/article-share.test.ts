import { describe, expect, it } from 'vitest';

import { buildArticleShareEmail } from '@/lib/ai/article-share';

describe('article share email', () => {
  it('builds a mailto email that reads like a feed item with an AI summary', () => {
    const email = buildArticleShareEmail({
      summary: {
        itemId: 'item-1',
        title: 'Shareable Article',
        tldr: 'Concise AI summary.',
        referenceLinks: [
          { title: 'Original article', url: 'https://example.com/article' },
          { title: 'Reference', url: 'https://example.com/reference' },
        ],
        sourceUrl: 'https://example.com/article',
        generatedAt: '2026-06-19T00:00:00.000Z',
      },
      metadata: {
        sourceName: 'Example Source',
      },
    });

    expect(email.subject).toBe('Research Feeds: Shareable Article');
    expect(email.mailtoHref).toContain('mailto:?subject=');
    expect(email.body).toBe(`Research Feeds

Example Source
Shareable Article
https://example.com/article

TLDR
Concise AI summary.

Referenced links
Reference
https://example.com/reference
`);
    expect(decodeURIComponent(email.mailtoHref)).toContain(
      'Shareable Article\nhttps://example.com/article',
    );
    expect(email.body.indexOf('Example Source')).toBeLessThan(email.body.indexOf('TLDR'));
    expect(email.body.indexOf('Shareable Article')).toBeLessThan(email.body.indexOf('TLDR'));
    expect(email.body.indexOf('https://example.com/article')).toBeLessThan(
      email.body.indexOf('TLDR'),
    );
    expect(email.body).not.toContain('Title:');
    expect(email.body).not.toContain('Labels:');
    expect(email.body).not.toContain('Article Link:');
  });

  it('omits reference boilerplate when there are no extra reference links', () => {
    const email = buildArticleShareEmail({
      summary: {
        itemId: 'item-2',
        title: 'No references',
        tldr: 'Summary.',
        referenceLinks: [],
        sourceUrl: 'https://example.com/no-references',
        generatedAt: '2026-06-19T00:00:00.000Z',
      },
      metadata: {
        sourceName: 'Example Source',
      },
    });

    expect(email.body).toContain('No references\nhttps://example.com/no-references');
    expect(email.body).toContain('TLDR\nSummary.');
    expect(email.body).not.toContain('Referenced links');
    expect(email.body).not.toContain('None captured');
  });
});
