import { AUTO_POSTS } from './blog-auto'
import { RIDE_POSTS } from './blog-posts-rides'
import { TOUR_POSTS } from './blog-posts-tours'
import { GUIDE_POSTS } from './blog-posts-guides'

export type BlogCategory = 'Stories' | 'Guides' | 'Food' | 'Culture' | 'Adventure'

export type BlogBlock =
  | { type: 'p'; text: string }
  | { type: 'h2'; text: string }
  | { type: 'quote'; text: string; attribution?: string }
  | { type: 'image'; src: string; caption?: string }
  | { type: 'list'; items: string[] }
  /** Questions people actually search; rendered open on the page and emitted as FAQPage schema. */
  | { type: 'faq'; items: { q: string; a: string }[] }
  /**
   * A real table (Dec 12 2026): fares and drive times read best, and are quoted most exactly by AI answers, as rows.
   * The first cell of each row is its header. Cells take the same [text](/path) links as a paragraph.
   */
  | { type: 'table'; caption: string; head: string[]; rows: string[][] }
  /**
   * Where a guide's outside facts come from (Dec 12 2026): official pages, linked out. Post copy itself links
   * internally only (the page's withLinks), so a source is listed here, and every url must be https.
   */
  | { type: 'sources'; items: { label: string; url: string }[] }

export interface BlogAuthor {
  name: string
  role: string
  initials: string
}

export interface BlogPost {
  slug: string
  title: string
  /** The <title> when the headline is longer than a search result shows (the layout adds " | MAPL Tours Dominican Republic"). */
  seoTitle?: string
  excerpt: string
  category: BlogCategory
  image: string
  /** Where a crop of the photo keeps its subject ("30% 50%"), as a tour card's imagePosition: the index card is portrait. */
  imagePosition?: string
  readTime: number
  publishedAt: string
  author: BlogAuthor
  featured?: boolean
  body: BlogBlock[]
  relatedSlugs?: string[]
  /** Set when a post is substantially rewritten; feeds dateModified. */
  updatedAt?: string
}

/**
 * A post as a list shows it: everything but the article. The /blog index is a
 * client component, so whatever it is handed is written into the page's HTML;
 * handing it whole posts put every article's body there (508 KB of HTML,
 * Oct 6 2026).
 */
export type BlogCard = Pick<BlogPost, 'slug' | 'title' | 'excerpt' | 'category' | 'image' | 'imagePosition' | 'readTime' | 'publishedAt' | 'author' | 'featured'>

/** The words a reader reads in a block, as strings: what word counts, price checks and copy checks read. */
export function blockStrings(b: BlogBlock): string[] {
  switch (b.type) {
    case 'list': return b.items
    case 'faq': return b.items.flatMap((x) => [x.q, x.a])
    case 'image': return b.caption ? [b.caption] : []
    case 'table': return [b.caption, ...b.head, ...b.rows.flat()]
    case 'sources': return b.items.map((x) => x.label)
    default: return [b.text]
  }
}

export function toBlogCard(p: BlogPost): BlogCard {
  return {
    slug: p.slug, title: p.title, excerpt: p.excerpt, category: p.category, image: p.image, imagePosition: p.imagePosition,
    readTime: p.readTime, publishedAt: p.publishedAt, author: p.author, featured: p.featured,
  }
}

export { MAPL_AUTHOR } from './blog-author'

/**
 * Posts written for this site. MAPL Tours Jamaica's posts are all about Jamaica, so none came
 * across with the fork (Dec 5 2026); these are about the Dominican Republic, its airports and our
 * partners' tours, with every price read from the rate cards (lib/blog-prices), never typed.
 */
const HAND_POSTS: BlogPost[] = [...RIDE_POSTS, ...TOUR_POSTS, ...GUIDE_POSTS]

export const BLOG_POSTS: BlogPost[] = [...HAND_POSTS, ...AUTO_POSTS]

export { BLOG_ROUTE_CARDS } from './blog-posts-rides'
export { BLOG_TOUR_CARDS } from './blog-posts-tours'

export const BLOG_CATEGORIES: (BlogCategory | 'All')[] = [
  'All',
  'Stories',
  'Guides',
  'Food',
  'Culture',
  'Adventure',
]

export function getPostBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug)
}

export function getRelatedPosts(post: BlogPost, limit = 3): BlogPost[] {
  const explicit = (post.relatedSlugs ?? [])
    .map((s) => BLOG_POSTS.find((p) => p.slug === s))
    .filter((p): p is BlogPost => !!p)

  if (explicit.length >= limit) return explicit.slice(0, limit)

  const rest = BLOG_POSTS.filter(
    (p) => p.slug !== post.slug && !explicit.some((e) => e.slug === p.slug),
  )
  return [...explicit, ...rest].slice(0, limit)
}

export function formatPostDate(iso: string): string {
  const d = new Date(iso)
  // UTC on both sides: a date-only ISO string is UTC midnight, so the visitor's own zone
  // showed the day before west of UTC and the page failed to hydrate.
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
