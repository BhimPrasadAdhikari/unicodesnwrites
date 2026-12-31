/**
 * Pages that ship with the repository as finished HTML, with their own design,
 * instead of living in the database. next.config.ts rewrites their public
 * addresses to the files in public/; the entries here put them in the lists.
 */
const robin = {
  title: 'Robin uses your PC for you',
  summary:
    'A small voice and text assistant that clicks, types, searches and draws on a Windows PC. What it can do, how it was tested, and where it still fails.',
  cover: '/robin/cover.jpg',
  tags: ['AI agents', 'Computer use', 'Voice', 'Windows', 'Claude', 'Evaluation'],
  date: new Date('2026-12-27T00:00:00Z'),
  updated: new Date('2026-12-30T00:00:00Z'),
};

export const pagePosts = [
  {
    _id: 'page-robin',
    slug: 'introducing-robin',
    title: robin.title,
    excerpt: robin.summary,
    category: 'Technical Writing',
    tags: robin.tags,
    coverImage: robin.cover,
    readingTime: 30,
    publishedAt: robin.date,
    createdAt: robin.date,
    updatedAt: robin.updated,
    author: { name: 'Bhim Prasad Adhikari' },
  },
];

export const pageProjects = [
  {
    _id: 'page-robin',
    slug: 'robin',
    title: 'Robin',
    shortDescription: robin.summary,
    category: 'AI/ML',
    techStack: ['Claude', 'Saaras', 'Windows'],
    thumbnailImage: robin.cover,
    status: 'In Progress',
    featured: false,
    createdAt: robin.date.toISOString(),
    updatedAt: robin.updated.toISOString(),
  },
];

/** Shown in the shop until a product with the same slug is published from the dashboard. */
export const comingSoonProducts = [
  {
    _id: 'page-robin',
    slug: 'robin',
    href: '/projects/robin',
    comingSoon: true,
    title: 'Robin',
    shortDescription: robin.summary,
    price: 0,
    currency: 'INR',
    productType: 'App',
    licenseType: 'Personal',
    category: 'AI apps',
    tags: robin.tags,
    thumbnailImage: robin.cover,
    featured: false,
    createdAt: robin.date.toISOString(),
  },
];

const has = (term: string, values: string[]) => values.some((value) => value.toLowerCase().includes(term.toLowerCase()));

export function findPagePosts({ category, term }: { category?: string; term?: string } = {}) {
  return pagePosts.filter(
    (post) => (!category || post.category === category) && (!term || has(term, [post.title, post.excerpt, post.category, ...post.tags])),
  );
}

export function findPageProjects(term: string) {
  return pageProjects.filter((project) => has(term, [project.title, project.shortDescription, ...project.techStack]));
}
