import { PILLAR_CATEGORIES, type Pillar, type PillarGroup } from '@/lib/pillars/types';

/**
 * Canonical discipline catalog for official publications. Slugs are stable
 * identifiers and must never be renamed or reused without a migration plan.
 * Integrity is enforced by `tests/unit/catalog.test.ts`.
 */
export const PILLARS: readonly Pillar[] = [
  // --- Scientific Foundations ---
  {
    slug: 'science-general',
    name: 'General Science',
    category: 'Scientific Foundations',
    description: 'Multidisciplinary journals, preprints, and research proceedings.',
    keywords: ['science', 'research', 'journal', 'paper', 'preprint', 'proceedings'],
  },
  {
    slug: 'physics',
    name: 'Physics',
    category: 'Scientific Foundations',
    description: 'Fundamental physics, applied physics, and physical review literature.',
    keywords: ['physics', 'quantum', 'particle', 'condensed matter', 'plasma', 'optics'],
  },
  {
    slug: 'space-astronomy',
    name: 'Space & Astronomy',
    category: 'Scientific Foundations',
    description: 'Astronomy, astrophysics, planetary science, and space research.',
    keywords: ['astronomy', 'astrophysics', 'space', 'planetary', 'cosmology', 'telescope'],
  },
  {
    slug: 'mathematics-statistics',
    name: 'Mathematics & Statistics',
    category: 'Scientific Foundations',
    description: 'Mathematics, statistics, probability, and quantitative methods.',
    keywords: ['mathematics', 'statistics', 'probability', 'theorem', 'model', 'inference'],
  },

  // --- Life Sciences ---
  {
    slug: 'biology-biotech',
    name: 'Biology & Biotechnology',
    category: 'Life Sciences',
    description: 'Life-science journals, biotechnology research, and biological methods.',
    keywords: ['biology', 'biotechnology', 'biotech', 'life science', 'organism', 'assay'],
  },
  {
    slug: 'molecular-cell-biology',
    name: 'Molecular & Cell Biology',
    category: 'Life Sciences',
    description: 'Molecular biology, cell biology, biochemistry, and cellular mechanisms.',
    keywords: ['molecular', 'cell', 'protein', 'rna', 'biochemistry', 'signaling'],
  },
  {
    slug: 'genetics-genomics',
    name: 'Genetics & Genomics',
    category: 'Life Sciences',
    description: 'Genetics, genomics, sequencing, gene regulation, and genomic medicine.',
    keywords: ['genetics', 'genomics', 'gene', 'genome', 'sequencing', 'variant'],
  },
  {
    slug: 'microbiology-immunology',
    name: 'Microbiology & Immunology',
    category: 'Life Sciences',
    description: 'Microbiology, virology, pathogens, host response, and immunology.',
    keywords: ['microbiology', 'immunology', 'virus', 'bacteria', 'pathogen', 'immune'],
  },
  {
    slug: 'neuroscience',
    name: 'Neuroscience',
    category: 'Life Sciences',
    description: 'Brain, neural systems, cognition, neurobiology, and neurotechnology.',
    keywords: ['neuroscience', 'brain', 'neuron', 'cognition', 'synapse', 'neural'],
  },
  {
    slug: 'ecology-evolution',
    name: 'Ecology & Evolution',
    category: 'Life Sciences',
    description: 'Ecology, evolution, biodiversity, population biology, and conservation science.',
    keywords: ['ecology', 'evolution', 'biodiversity', 'population', 'species', 'ecosystem'],
  },
  {
    slug: 'biotechnology-bioengineering',
    name: 'Bioengineering & Synthetic Biology',
    category: 'Life Sciences',
    description: 'Bioengineering, synthetic biology, biomaterials, and biological design.',
    keywords: ['bioengineering', 'synthetic biology', 'biomaterial', 'tissue', 'biosensor'],
  },

  // --- Medicine & Public Health ---
  {
    slug: 'health-general',
    name: 'Medical Research',
    category: 'Medicine & Public Health',
    description: 'General medical journals, clinical research, and health-science literature.',
    keywords: ['medicine', 'medical', 'clinical', 'patient', 'disease', 'treatment'],
  },
  {
    slug: 'clinical-medicine',
    name: 'Clinical Medicine',
    category: 'Medicine & Public Health',
    description: 'Clinical trials, therapeutics, diagnostics, and practice-changing studies.',
    keywords: ['clinical trial', 'diagnosis', 'therapy', 'outcome', 'guideline', 'cohort'],
  },
  {
    slug: 'public-health-epidemiology',
    name: 'Public Health & Epidemiology',
    category: 'Medicine & Public Health',
    description: 'Epidemiology, population health, surveillance, and global health evidence.',
    keywords: ['public health', 'epidemiology', 'surveillance', 'population', 'outbreak'],
  },
  {
    slug: 'oncology',
    name: 'Oncology',
    category: 'Medicine & Public Health',
    description: 'Cancer biology, oncology trials, diagnostics, and cancer therapeutics.',
    keywords: ['oncology', 'cancer', 'tumor', 'tumour', 'neoplasm', 'carcinoma'],
  },
  {
    slug: 'mental-health',
    name: 'Psychiatry & Clinical Psychology',
    category: 'Medicine & Public Health',
    description: 'Psychiatry, clinical psychology, behavioral health, and mental-health trials.',
    keywords: ['psychiatry', 'psychology', 'mental health', 'depression', 'anxiety'],
  },
  {
    slug: 'nutrition',
    name: 'Nutrition & Metabolism',
    category: 'Medicine & Public Health',
    description: 'Nutrition science, metabolism, diet, obesity, and cardiometabolic research.',
    keywords: ['nutrition', 'metabolism', 'diet', 'obesity', 'diabetes', 'cardiometabolic'],
  },
  {
    slug: 'pharmacology-toxicology',
    name: 'Pharmacology & Toxicology',
    category: 'Medicine & Public Health',
    description: 'Drug discovery, therapeutics, pharmacology, toxicology, and safety studies.',
    keywords: ['pharmacology', 'toxicology', 'drug', 'therapeutic', 'compound', 'safety'],
  },

  // --- Engineering & Applied Science ---
  {
    slug: 'engineering-general',
    name: 'Engineering Research',
    category: 'Engineering & Applied Science',
    description: 'Cross-discipline engineering papers, applied systems, and design methods.',
    keywords: ['engineering', 'design', 'systems', 'prototype', 'modeling', 'simulation'],
  },
  {
    slug: 'software-engineering',
    name: 'Software Engineering Research',
    category: 'Engineering & Applied Science',
    description: 'Software engineering, programming languages, verification, and systems research.',
    keywords: ['software engineering', 'programming', 'verification', 'compiler', 'systems'],
  },
  {
    slug: 'artificial-intelligence',
    name: 'Artificial Intelligence',
    category: 'Engineering & Applied Science',
    description: 'AI research papers, intelligent systems, planning, and applied AI methods.',
    keywords: ['artificial intelligence', 'ai', 'agent', 'planning', 'reasoning', 'llm'],
  },
  {
    slug: 'machine-learning',
    name: 'Machine Learning',
    category: 'Engineering & Applied Science',
    description: 'Machine learning, statistical learning, neural networks, and model evaluation.',
    keywords: ['machine learning', 'ml', 'neural network', 'training', 'dataset', 'model'],
  },
  {
    slug: 'data-engineering',
    name: 'Data Science & Data Engineering',
    category: 'Engineering & Applied Science',
    description: 'Data systems, databases, scientific computing, and applied analytics research.',
    keywords: ['data', 'database', 'analytics', 'pipeline', 'scientific computing'],
  },
  {
    slug: 'cybersecurity',
    name: 'Cybersecurity & Cryptography',
    category: 'Engineering & Applied Science',
    description: 'Security, cryptography, privacy, and trustworthy-computing research.',
    keywords: ['security', 'cryptography', 'privacy', 'vulnerability', 'authentication'],
  },
  {
    slug: 'robotics-automation',
    name: 'Robotics, Automation & Control',
    category: 'Engineering & Applied Science',
    description: 'Robotics, autonomous systems, controls, sensing, and cyber-physical systems.',
    keywords: ['robotics', 'automation', 'control', 'autonomous', 'sensor', 'actuator'],
  },
  {
    slug: 'electrical-engineering',
    name: 'Electrical & Computer Engineering',
    category: 'Engineering & Applied Science',
    description:
      'Electrical engineering, signal processing, circuits, communications, and devices.',
    keywords: ['electrical', 'signal processing', 'circuit', 'semiconductor', 'communication'],
  },
  {
    slug: 'mechanical-engineering',
    name: 'Mechanical & Manufacturing Engineering',
    category: 'Engineering & Applied Science',
    description: 'Mechanical systems, manufacturing, mechanics, fluids, heat transfer, and design.',
    keywords: ['mechanical', 'manufacturing', 'mechanics', 'fluid', 'thermal', 'machining'],
  },
  {
    slug: 'aerospace-engineering',
    name: 'Aerospace Engineering',
    category: 'Engineering & Applied Science',
    description: 'Aerospace systems, flight, propulsion, spacecraft, and astrodynamics.',
    keywords: ['aerospace', 'aircraft', 'spacecraft', 'propulsion', 'flight', 'orbit'],
  },

  // --- Chemistry & Materials ---
  {
    slug: 'chemistry',
    name: 'Chemistry',
    category: 'Chemistry & Materials',
    description: 'Chemistry journals, chemical biology, synthesis, catalysis, and analysis.',
    keywords: ['chemistry', 'chemical', 'molecule', 'synthesis', 'catalysis', 'reaction'],
  },
  {
    slug: 'chemical-engineering',
    name: 'Chemical Engineering',
    category: 'Chemistry & Materials',
    description: 'Chemical processes, reaction engineering, separations, and process systems.',
    keywords: ['chemical engineering', 'process', 'reactor', 'separation', 'catalyst'],
  },
  {
    slug: 'materials-science',
    name: 'Materials Science',
    category: 'Chemistry & Materials',
    description: 'Materials, polymers, nanoscience, condensed matter, and characterization.',
    keywords: ['materials', 'polymer', 'nanomaterial', 'nanoscience', 'thin film', 'crystal'],
  },

  // --- Environment & Earth Systems ---
  {
    slug: 'climate-environment',
    name: 'Climate Science',
    category: 'Environment & Earth Systems',
    description: 'Climate systems, climate impacts, mitigation, and climate modeling.',
    keywords: ['climate', 'warming', 'emissions', 'carbon', 'model', 'mitigation'],
  },
  {
    slug: 'environmental-science',
    name: 'Environmental Science',
    category: 'Environment & Earth Systems',
    description: 'Environmental chemistry, pollution, exposure, water, air, and soil systems.',
    keywords: ['environmental', 'pollution', 'water', 'air quality', 'contaminant', 'exposure'],
  },
  {
    slug: 'earth-geoscience',
    name: 'Earth & Geoscience',
    category: 'Environment & Earth Systems',
    description: 'Geoscience, geophysics, hydrology, oceans, cryosphere, and Earth systems.',
    keywords: ['geoscience', 'geophysics', 'hydrology', 'ocean', 'cryosphere', 'earth'],
  },
  {
    slug: 'energy-sustainability',
    name: 'Energy & Sustainability',
    category: 'Environment & Earth Systems',
    description: 'Energy systems, sustainability, renewable energy, and decarbonization research.',
    keywords: ['energy', 'sustainability', 'renewable', 'battery', 'solar', 'decarbonization'],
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
