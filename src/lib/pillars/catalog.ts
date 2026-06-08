import { PILLAR_CATEGORIES, type Pillar, type PillarGroup } from '@/lib/pillars/types';

/**
 * The built-in pillar catalog: the source of truth for the topics the curation
 * engine can pull content for. Slugs are stable identifiers and must never be
 * renamed or reused. Integrity (unique kebab-case slugs, valid categories,
 * non-empty keywords) is enforced by `tests/unit/catalog.test.ts`.
 */
export const PILLARS: readonly Pillar[] = [
  // --- Technology ---
  {
    slug: 'artificial-intelligence',
    name: 'Artificial Intelligence',
    category: 'Technology',
    description: 'Frontier AI models, applied AI, tooling, and industry moves.',
    keywords: ['ai', 'artificial intelligence', 'llm', 'genai', 'model'],
  },
  {
    slug: 'machine-learning',
    name: 'Machine Learning',
    category: 'Technology',
    description: 'ML research, MLOps, datasets, and practical model building.',
    keywords: ['machine learning', 'ml', 'training', 'neural network', 'mlops'],
  },
  {
    slug: 'cybersecurity',
    name: 'Cybersecurity',
    category: 'Technology',
    description: 'Threats, breaches, vulnerabilities, and defensive practice.',
    keywords: ['security', 'cybersecurity', 'vulnerability', 'breach', 'ransomware'],
  },
  {
    slug: 'cloud-computing',
    name: 'Cloud Computing',
    category: 'Technology',
    description: 'Cloud platforms, infrastructure, and serverless trends.',
    keywords: ['cloud', 'aws', 'azure', 'serverless', 'infrastructure'],
  },
  {
    slug: 'consumer-tech',
    name: 'Gadgets & Consumer Tech',
    category: 'Technology',
    description: 'Devices, hardware reviews, and consumer electronics.',
    keywords: ['gadget', 'hardware', 'device', 'review', 'electronics'],
  },
  {
    slug: 'mobile-tech',
    name: 'Mobile',
    category: 'Technology',
    description: 'Smartphones, mobile platforms, and app ecosystems.',
    keywords: ['mobile', 'smartphone', 'ios', 'android', 'app'],
  },
  {
    slug: 'gaming',
    name: 'Gaming',
    category: 'Technology',
    description: 'Games industry, releases, hardware, and culture.',
    keywords: ['gaming', 'game', 'console', 'esports', 'pc gaming'],
  },
  {
    slug: 'robotics-automation',
    name: 'Robotics & Automation',
    category: 'Technology',
    description: 'Robots, autonomous systems, and industrial automation.',
    keywords: ['robotics', 'robot', 'automation', 'autonomous', 'drone'],
  },
  {
    slug: 'blockchain-web3',
    name: 'Blockchain & Web3',
    category: 'Technology',
    description: 'Distributed ledgers, protocols, and decentralized apps.',
    keywords: ['blockchain', 'web3', 'crypto', 'ethereum', 'decentralized'],
  },
  {
    slug: 'emerging-tech',
    name: 'Emerging Tech',
    category: 'Technology',
    description: 'Quantum, AR/VR, and other early-stage technologies.',
    keywords: ['quantum', 'ar', 'vr', 'emerging', 'frontier'],
  },

  // --- Software & Engineering ---
  {
    slug: 'software-engineering',
    name: 'Software Engineering',
    category: 'Software & Engineering',
    description: 'Engineering practice, architecture, and craft.',
    keywords: ['software', 'engineering', 'architecture', 'code', 'best practices'],
  },
  {
    slug: 'web-development',
    name: 'Web Development',
    category: 'Software & Engineering',
    description: 'Frameworks, browsers, and the modern web platform.',
    keywords: ['web', 'frontend', 'javascript', 'typescript', 'framework'],
  },
  {
    slug: 'devops-sre',
    name: 'DevOps & SRE',
    category: 'Software & Engineering',
    description: 'CI/CD, reliability, observability, and platform engineering.',
    keywords: ['devops', 'sre', 'ci/cd', 'kubernetes', 'observability'],
  },
  {
    slug: 'data-engineering',
    name: 'Data Engineering',
    category: 'Software & Engineering',
    description: 'Pipelines, warehouses, and large-scale data systems.',
    keywords: ['data engineering', 'pipeline', 'etl', 'warehouse', 'database'],
  },
  {
    slug: 'open-source',
    name: 'Open Source',
    category: 'Software & Engineering',
    description: 'Projects, licensing, governance, and community.',
    keywords: ['open source', 'oss', 'foss', 'license', 'maintainer'],
  },
  {
    slug: 'programming-languages',
    name: 'Programming Languages',
    category: 'Software & Engineering',
    description: 'Language design, releases, and ecosystem news.',
    keywords: ['programming language', 'rust', 'python', 'go', 'compiler'],
  },
  {
    slug: 'engineering-general',
    name: 'Engineering',
    category: 'Software & Engineering',
    description: 'Cross-discipline engineering news and analysis.',
    keywords: ['engineering', 'design', 'systems', 'technical', 'build'],
  },
  {
    slug: 'electrical-engineering',
    name: 'Electrical Engineering',
    category: 'Software & Engineering',
    description: 'Circuits, embedded systems, and electronics design.',
    keywords: ['electrical', 'circuit', 'embedded', 'electronics', 'pcb'],
  },
  {
    slug: 'mechanical-engineering',
    name: 'Mechanical Engineering',
    category: 'Software & Engineering',
    description: 'Mechanical design, materials, and manufacturing methods.',
    keywords: ['mechanical', 'cad', 'materials', 'machining', 'design'],
  },
  {
    slug: 'aerospace-engineering',
    name: 'Aerospace',
    category: 'Software & Engineering',
    description: 'Aviation, spacecraft, and propulsion engineering.',
    keywords: ['aerospace', 'aviation', 'spacecraft', 'rocket', 'propulsion'],
  },

  // --- Business & Industry ---
  {
    slug: 'managed-services',
    name: 'MSP / Managed Services',
    category: 'Business & Industry',
    description: 'Managed service providers, RMM/PSA tooling, and the channel.',
    keywords: ['msp', 'managed services', 'rmm', 'psa', 'it services'],
  },
  {
    slug: 'it-channel',
    name: 'IT Channel & Industry',
    category: 'Business & Industry',
    description: 'Vendors, distributors, VARs, and IT industry moves.',
    keywords: ['it channel', 'var', 'distributor', 'vendor', 'enterprise it'],
  },
  {
    slug: 'startups',
    name: 'Startups',
    category: 'Business & Industry',
    description: 'Funding, launches, and the early-stage ecosystem.',
    keywords: ['startup', 'funding', 'venture', 'seed', 'founder'],
  },
  {
    slug: 'entrepreneurship',
    name: 'Entrepreneurship',
    category: 'Business & Industry',
    description: 'Building and running businesses; bootstrapping and growth.',
    keywords: ['entrepreneur', 'business', 'bootstrapping', 'small business', 'growth'],
  },
  {
    slug: 'product-management',
    name: 'Product Management',
    category: 'Business & Industry',
    description: 'Product strategy, discovery, and delivery.',
    keywords: ['product', 'product management', 'roadmap', 'strategy', 'pm'],
  },
  {
    slug: 'marketing',
    name: 'Marketing',
    category: 'Business & Industry',
    description: 'Brand, content, growth, and digital marketing.',
    keywords: ['marketing', 'brand', 'content', 'seo', 'growth'],
  },
  {
    slug: 'sales',
    name: 'Sales',
    category: 'Business & Industry',
    description: 'Sales strategy, B2B, and revenue operations.',
    keywords: ['sales', 'b2b', 'revops', 'pipeline', 'crm'],
  },
  {
    slug: 'leadership-management',
    name: 'Leadership & Management',
    category: 'Business & Industry',
    description: 'Management practice, org design, and leadership.',
    keywords: ['leadership', 'management', 'team', 'culture', 'org'],
  },
  {
    slug: 'remote-work',
    name: 'Remote Work',
    category: 'Business & Industry',
    description: 'Distributed teams, async work, and the future of work.',
    keywords: ['remote work', 'distributed', 'async', 'hybrid', 'future of work'],
  },
  {
    slug: 'manufacturing-industry',
    name: 'Manufacturing & Industry',
    category: 'Business & Industry',
    description: 'Industrial sector, supply chains, and operations.',
    keywords: ['manufacturing', 'industry', 'supply chain', 'operations', 'logistics'],
  },

  // --- Science ---
  {
    slug: 'science-general',
    name: 'Science',
    category: 'Science',
    description: 'General science discovery and research news.',
    keywords: ['science', 'research', 'study', 'discovery', 'scientific'],
  },
  {
    slug: 'space-astronomy',
    name: 'Space & Astronomy',
    category: 'Science',
    description: 'Spaceflight, astronomy, and planetary science.',
    keywords: ['space', 'astronomy', 'nasa', 'planet', 'telescope'],
  },
  {
    slug: 'physics',
    name: 'Physics',
    category: 'Science',
    description: 'Fundamental physics and applied physics research.',
    keywords: ['physics', 'quantum', 'particle', 'relativity', 'experiment'],
  },
  {
    slug: 'biology-biotech',
    name: 'Biology & Biotech',
    category: 'Science',
    description: 'Life sciences, genomics, and biotechnology.',
    keywords: ['biology', 'biotech', 'genomics', 'crispr', 'cell'],
  },
  {
    slug: 'climate-environment',
    name: 'Climate & Environment',
    category: 'Science',
    description: 'Climate science, sustainability, and the environment.',
    keywords: ['climate', 'environment', 'sustainability', 'emissions', 'renewable'],
  },
  {
    slug: 'neuroscience',
    name: 'Neuroscience',
    category: 'Science',
    description: 'Brain science, cognition, and neural research.',
    keywords: ['neuroscience', 'brain', 'cognition', 'neural', 'neuron'],
  },
  {
    slug: 'chemistry',
    name: 'Chemistry',
    category: 'Science',
    description: 'Chemistry research, materials, and applications.',
    keywords: ['chemistry', 'molecule', 'reaction', 'materials', 'compound'],
  },

  // --- Health & Wellness ---
  {
    slug: 'health-general',
    name: 'Health',
    category: 'Health & Wellness',
    description: 'General health, medicine, and public health.',
    keywords: ['health', 'medicine', 'medical', 'disease', 'treatment'],
  },
  {
    slug: 'fitness-exercise',
    name: 'Fitness & Exercise',
    category: 'Health & Wellness',
    description: 'Training, strength, and physical performance.',
    keywords: ['fitness', 'exercise', 'workout', 'strength', 'training'],
  },
  {
    slug: 'nutrition',
    name: 'Nutrition',
    category: 'Health & Wellness',
    description: 'Diet, food science, and nutritional research.',
    keywords: ['nutrition', 'diet', 'food', 'protein', 'metabolism'],
  },
  {
    slug: 'mental-health',
    name: 'Mental Health',
    category: 'Health & Wellness',
    description: 'Mental well-being, therapy, and psychology.',
    keywords: ['mental health', 'anxiety', 'therapy', 'wellbeing', 'stress'],
  },
  {
    slug: 'sleep',
    name: 'Sleep',
    category: 'Health & Wellness',
    description: 'Sleep science, circadian rhythm, and recovery.',
    keywords: ['sleep', 'circadian', 'rest', 'insomnia', 'recovery'],
  },
  {
    slug: 'longevity',
    name: 'Longevity',
    category: 'Health & Wellness',
    description: 'Aging research, healthspan, and preventive health.',
    keywords: ['longevity', 'aging', 'healthspan', 'lifespan', 'prevention'],
  },

  // --- Personal Growth ---
  {
    slug: 'self-improvement',
    name: 'Self Help & Self Improvement',
    category: 'Personal Growth',
    description: 'Personal development, motivation, and growth strategies.',
    keywords: ['self help', 'self improvement', 'personal development', 'motivation', 'growth'],
  },
  {
    slug: 'productivity',
    name: 'Productivity',
    category: 'Personal Growth',
    description: 'Systems, focus, and getting meaningful work done.',
    keywords: ['productivity', 'focus', 'time management', 'workflow', 'getting things done'],
  },
  {
    slug: 'habits-behavior',
    name: 'Habits & Behavior',
    category: 'Personal Growth',
    description: 'Habit formation and behavior change.',
    keywords: ['habits', 'behavior', 'routine', 'discipline', 'behavior change'],
  },
  {
    slug: 'mindfulness-meditation',
    name: 'Mindfulness & Meditation',
    category: 'Personal Growth',
    description: 'Meditation, presence, and contemplative practice.',
    keywords: ['mindfulness', 'meditation', 'presence', 'breathing', 'calm'],
  },
  {
    slug: 'career-development',
    name: 'Career Development',
    category: 'Personal Growth',
    description: 'Career growth, skills, and professional advancement.',
    keywords: ['career', 'professional', 'job', 'skills', 'advancement'],
  },
  {
    slug: 'learning-skills',
    name: 'Learning & Skills',
    category: 'Personal Growth',
    description: 'Learning techniques, mastery, and skill acquisition.',
    keywords: ['learning', 'skills', 'mastery', 'study', 'education'],
  },

  // --- Finance & Markets ---
  {
    slug: 'personal-finance',
    name: 'Personal Finance',
    category: 'Finance & Markets',
    description: 'Budgeting, saving, and personal money management.',
    keywords: ['personal finance', 'budgeting', 'saving', 'money', 'debt'],
  },
  {
    slug: 'investing-markets',
    name: 'Investing & Markets',
    category: 'Finance & Markets',
    description: 'Equities, bonds, and market analysis.',
    keywords: ['investing', 'stocks', 'markets', 'equities', 'portfolio'],
  },
  {
    slug: 'crypto-markets',
    name: 'Crypto Markets',
    category: 'Finance & Markets',
    description: 'Digital asset markets, prices, and trends.',
    keywords: ['crypto', 'bitcoin', 'ethereum', 'token', 'defi'],
  },
  {
    slug: 'economy',
    name: 'Economy',
    category: 'Finance & Markets',
    description: 'Macroeconomics, policy, and economic indicators.',
    keywords: ['economy', 'inflation', 'gdp', 'macro', 'interest rates'],
  },
  {
    slug: 'real-estate',
    name: 'Real Estate',
    category: 'Finance & Markets',
    description: 'Property markets, housing, and commercial real estate.',
    keywords: ['real estate', 'housing', 'property', 'mortgage', 'commercial'],
  },
  {
    slug: 'fintech',
    name: 'Fintech',
    category: 'Finance & Markets',
    description: 'Financial technology, payments, and banking innovation.',
    keywords: ['fintech', 'payments', 'banking', 'neobank', 'finance'],
  },

  // --- Society & Culture ---
  {
    slug: 'world-news',
    name: 'World News',
    category: 'Society & Culture',
    description: 'Global headlines and international affairs.',
    keywords: ['world', 'global', 'international', 'news', 'affairs'],
  },
  {
    slug: 'politics-policy',
    name: 'Politics & Policy',
    category: 'Society & Culture',
    description: 'Government, policy, and political analysis.',
    keywords: ['politics', 'policy', 'government', 'election', 'legislation'],
  },
  {
    slug: 'education',
    name: 'Education',
    category: 'Society & Culture',
    description: 'Schools, higher education, and edtech.',
    keywords: ['education', 'school', 'university', 'edtech', 'students'],
  },
  {
    slug: 'philosophy',
    name: 'Philosophy',
    category: 'Society & Culture',
    description: 'Ideas, ethics, and philosophical discourse.',
    keywords: ['philosophy', 'ethics', 'ideas', 'epistemology', 'metaphysics'],
  },
  {
    slug: 'history',
    name: 'History',
    category: 'Society & Culture',
    description: 'Historical events, analysis, and perspective.',
    keywords: ['history', 'historical', 'past', 'archive', 'civilization'],
  },
  {
    slug: 'law-justice',
    name: 'Law & Justice',
    category: 'Society & Culture',
    description: 'Legal developments, courts, and justice.',
    keywords: ['law', 'legal', 'court', 'justice', 'ruling'],
  },

  // --- Creative & Media ---
  {
    slug: 'design-ux',
    name: 'Design & UX',
    category: 'Creative & Media',
    description: 'Product design, UX, and visual design.',
    keywords: ['design', 'ux', 'ui', 'typography', 'user experience'],
  },
  {
    slug: 'writing-journalism',
    name: 'Writing & Journalism',
    category: 'Creative & Media',
    description: 'Writing craft, journalism, and the media business.',
    keywords: ['writing', 'journalism', 'media', 'newsroom', 'essay'],
  },
  {
    slug: 'photography',
    name: 'Photography',
    category: 'Creative & Media',
    description: 'Photography craft, gear, and visual storytelling.',
    keywords: ['photography', 'photo', 'camera', 'lens', 'image'],
  },
  {
    slug: 'film-tv',
    name: 'Film & TV',
    category: 'Creative & Media',
    description: 'Movies, television, and streaming.',
    keywords: ['film', 'movie', 'tv', 'streaming', 'cinema'],
  },
  {
    slug: 'music',
    name: 'Music',
    category: 'Creative & Media',
    description: 'Music industry, artists, and culture.',
    keywords: ['music', 'artist', 'album', 'audio', 'streaming'],
  },

  // --- Lifestyle ---
  {
    slug: 'travel',
    name: 'Travel',
    category: 'Lifestyle',
    description: 'Destinations, travel tips, and the travel industry.',
    keywords: ['travel', 'destination', 'trip', 'tourism', 'flights'],
  },
  {
    slug: 'food-cooking',
    name: 'Food & Cooking',
    category: 'Lifestyle',
    description: 'Recipes, cooking technique, and food culture.',
    keywords: ['food', 'cooking', 'recipe', 'cuisine', 'restaurant'],
  },
  {
    slug: 'books-reading',
    name: 'Books & Reading',
    category: 'Lifestyle',
    description: 'Books, authors, and the reading life.',
    keywords: ['books', 'reading', 'author', 'literature', 'review'],
  },
  {
    slug: 'diy-making',
    name: 'DIY & Making',
    category: 'Lifestyle',
    description: 'Maker projects, crafts, and hands-on builds.',
    keywords: ['diy', 'maker', 'craft', 'build', 'project'],
  },
  {
    slug: 'outdoors-adventure',
    name: 'Outdoors & Adventure',
    category: 'Lifestyle',
    description: 'Hiking, camping, and outdoor adventure.',
    keywords: ['outdoors', 'hiking', 'camping', 'adventure', 'nature'],
  },
];

/**
 * Group pillars under their category in canonical {@link PILLAR_CATEGORIES}
 * order, omitting any category that has no pillars.
 */
export function groupPillarsByCategory(
  pillars: readonly Pillar[] = PILLARS,
): readonly PillarGroup[] {
  return PILLAR_CATEGORIES.map<PillarGroup>((category) => ({
    category,
    pillars: pillars.filter((pillar) => pillar.category === category),
  })).filter((group) => group.pillars.length > 0);
}
