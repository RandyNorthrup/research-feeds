import type { PillarSlug } from '@/lib/pillars/types';

export type SourceKind =
  | 'rss'
  | 'atom'
  | 'reddit'
  | 'bluesky'
  | 'github'
  | 'youtube'
  | 'arxiv'
  | 'hacker-news';

export type SeedSource = {
  id: string;
  name: string;
  url: string;
  homepageUrl?: string;
  kind: SourceKind;
  description: string;
  pillarSlugs: readonly PillarSlug[];
};

export const SEED_SOURCES: readonly SeedSource[] = [
  {
    id: 'hacker-news-main',
    name: 'Hacker News',
    url: 'https://news.ycombinator.com/rss',
    homepageUrl: 'https://news.ycombinator.com',
    kind: 'hacker-news',
    description: 'Technology, startups, software, and engineering links from Hacker News.',
    pillarSlugs: [
      'artificial-intelligence',
      'software-engineering',
      'web-development',
      'startups',
      'open-source',
    ],
  },
  {
    id: 'arxiv-cs-ai',
    name: 'arXiv cs.AI',
    url: 'https://rss.arxiv.org/rss/cs.AI',
    homepageUrl: 'https://arxiv.org/list/cs.AI/recent',
    kind: 'arxiv',
    description: 'Artificial intelligence research papers from arXiv.',
    pillarSlugs: ['artificial-intelligence', 'machine-learning', 'science-general'],
  },
  {
    id: 'arxiv-cs-lg',
    name: 'arXiv cs.LG',
    url: 'https://rss.arxiv.org/rss/cs.LG',
    homepageUrl: 'https://arxiv.org/list/cs.LG/recent',
    kind: 'arxiv',
    description: 'Machine learning research papers from arXiv.',
    pillarSlugs: ['machine-learning', 'artificial-intelligence'],
  },
  {
    id: 'arxiv-cs-cr',
    name: 'arXiv cs.CR',
    url: 'https://rss.arxiv.org/rss/cs.CR',
    homepageUrl: 'https://arxiv.org/list/cs.CR/recent',
    kind: 'arxiv',
    description: 'Cryptography and security research papers from arXiv.',
    pillarSlugs: ['cybersecurity', 'software-engineering'],
  },
  {
    id: 'reddit-machine-learning',
    name: 'Reddit Machine Learning',
    url: 'https://old.reddit.com/r/MachineLearning/.rss',
    homepageUrl: 'https://old.reddit.com/r/MachineLearning/',
    kind: 'reddit',
    description: 'Machine learning papers, tooling, and discussion from Reddit.',
    pillarSlugs: ['machine-learning', 'artificial-intelligence'],
  },
  {
    id: 'reddit-programming',
    name: 'Reddit Programming',
    url: 'https://old.reddit.com/r/programming/.rss',
    homepageUrl: 'https://old.reddit.com/r/programming/',
    kind: 'reddit',
    description: 'Programming and software engineering submissions from Reddit.',
    pillarSlugs: ['software-engineering', 'programming-languages', 'open-source'],
  },
  {
    id: 'reddit-cybersecurity',
    name: 'Reddit Cybersecurity',
    url: 'https://old.reddit.com/r/cybersecurity/.rss',
    homepageUrl: 'https://old.reddit.com/r/cybersecurity/',
    kind: 'reddit',
    description: 'Cybersecurity news and practitioner discussion from Reddit.',
    pillarSlugs: ['cybersecurity'],
  },
  {
    id: 'reddit-selfhosted',
    name: 'Reddit Self-Hosted',
    url: 'https://old.reddit.com/r/selfhosted/.rss',
    homepageUrl: 'https://old.reddit.com/r/selfhosted/',
    kind: 'reddit',
    description: 'Self-hosted apps, homelab projects, and local-first tooling.',
    pillarSlugs: ['software-engineering', 'devops-sre', 'open-source'],
  },
  {
    id: 'reddit-science',
    name: 'Reddit Science',
    url: 'https://old.reddit.com/r/science/.rss',
    homepageUrl: 'https://old.reddit.com/r/science/',
    kind: 'reddit',
    description: 'Broad science submissions and discussion from Reddit.',
    pillarSlugs: ['science-general', 'health-general', 'climate-environment'],
  },
  {
    id: 'bluesky-official',
    name: 'Bluesky Official',
    url: 'https://bsky.app/profile/bsky.app/rss',
    homepageUrl: 'https://bsky.app/profile/bsky.app',
    kind: 'bluesky',
    description: 'Public Bluesky platform updates through profile RSS.',
    pillarSlugs: ['consumer-tech', 'emerging-tech'],
  },
  {
    id: 'github-blog',
    name: 'GitHub Blog',
    url: 'https://github.blog/feed/',
    homepageUrl: 'https://github.blog',
    kind: 'rss',
    description: 'GitHub product, open source, security, and developer workflow updates.',
    pillarSlugs: ['software-engineering', 'open-source', 'cybersecurity'],
  },
  {
    id: 'vercel-blog',
    name: 'Vercel Blog',
    url: 'https://vercel.com/blog/rss.xml',
    homepageUrl: 'https://vercel.com/blog',
    kind: 'rss',
    description: 'Frontend, AI app, and cloud platform updates from Vercel.',
    pillarSlugs: ['web-development', 'cloud-computing', 'artificial-intelligence'],
  },
  {
    id: 'openai-news',
    name: 'OpenAI News',
    url: 'https://openai.com/news/rss.xml',
    homepageUrl: 'https://openai.com/news',
    kind: 'rss',
    description: 'OpenAI announcements, research, and product updates.',
    pillarSlugs: ['artificial-intelligence', 'machine-learning'],
  },
  {
    id: 'techcrunch-ai',
    name: 'TechCrunch AI',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    homepageUrl: 'https://techcrunch.com/category/artificial-intelligence/',
    kind: 'rss',
    description: 'AI startup, product, and industry coverage from TechCrunch.',
    pillarSlugs: ['artificial-intelligence', 'startups', 'entrepreneurship'],
  },
  {
    id: 'the-verge',
    name: 'The Verge',
    url: 'https://www.theverge.com/rss/index.xml',
    homepageUrl: 'https://www.theverge.com',
    kind: 'rss',
    description: 'Consumer technology, platforms, gadgets, and culture.',
    pillarSlugs: ['consumer-tech', 'mobile-tech', 'world-news'],
  },
  {
    id: 'ars-technica',
    name: 'Ars Technica',
    url: 'https://feeds.arstechnica.com/arstechnica/index',
    homepageUrl: 'https://arstechnica.com',
    kind: 'rss',
    description: 'Technology, science, policy, and security reporting.',
    pillarSlugs: ['emerging-tech', 'cybersecurity', 'science-general'],
  },
  {
    id: 'nasa-news',
    name: 'NASA News',
    url: 'https://www.nasa.gov/feed/',
    homepageUrl: 'https://www.nasa.gov/news/',
    kind: 'rss',
    description: 'NASA missions, astronomy, and space exploration news.',
    pillarSlugs: ['space-astronomy', 'science-general', 'aerospace-engineering'],
  },
  {
    id: 'youtube-google-developers',
    name: 'Google Developers YouTube',
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw',
    homepageUrl: 'https://www.youtube.com/@GoogleDevelopers',
    kind: 'youtube',
    description: 'Developer videos from the public Google Developers YouTube feed.',
    pillarSlugs: ['software-engineering', 'web-development', 'cloud-computing'],
  },
];
