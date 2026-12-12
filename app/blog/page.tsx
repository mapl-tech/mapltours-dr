import type { Metadata, ResolvingMetadata } from 'next'
import BlogIndex from '@/components/BlogIndex'
import { BLOG_POSTS, toBlogCard } from '@/lib/blog'
import { BRAND, SITE_ORIGIN } from '@/lib/region'
import { absoluteUrl, pageMetadata, siteShareImage } from '@/lib/page-metadata'
import { BLOG_NAME, BLOG_SUBJECT, BLOG_TITLE, blogDescription } from '@/lib/seo-copy'
import { breadcrumbList, ORGANIZATION_ID } from '@/lib/structured-data'

const SITE_URL = SITE_ORIGIN
const BLOG_URL = `${SITE_URL}/blog`

// The subject first in the title ("Puerto Plata Travel Guides: ..."), the journal's own name in its heading, its
// structured data and its breadcrumb, and the same subject under the name (components/BlogIndex): one name and one
// subject everywhere (the title said "The MAPL Journal" while the heading said "The MAPL Tours Journal"). The share
// image stays the site's own, at its hashed address (it was the unhashed /opengraph-image, cached for a year).
export async function generateMetadata(_: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  return pageMetadata({
    title: BLOG_TITLE,
    description: blogDescription(BLOG_POSTS.length),
    path: '/blog',
    image: await siteShareImage(parent),
  })
}

export default function BlogPage() {
  const sorted = [...BLOG_POSTS].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  )

  const blogLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': BLOG_URL,
    url: BLOG_URL,
    name: BLOG_NAME,
    alternateName: BLOG_TITLE,
    description: blogDescription(BLOG_POSTS.length),
    inLanguage: 'en-US',
    publisher: {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: BRAND,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/brand/mapl-icon-1024.png` },
    },
    blogPost: sorted.map((p) => ({
      '@type': 'BlogPosting',
      headline: p.title,
      description: p.excerpt,
      url: `${SITE_URL}/blog/${p.slug}`,
      // Absolute: a crawler reading the JSON-LD alone has no page to resolve a path against.
      image: absoluteUrl(p.image),
      datePublished: p.publishedAt,
      ...(p.updatedAt ? { dateModified: p.updatedAt } : {}),
      articleSection: p.category,
      author: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: BRAND },
    })),
  }

  const breadcrumbsLd = {
    '@context': 'https://schema.org',
    ...breadcrumbList([['Home', '/'], [BLOG_NAME, '/blog']]),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsLd) }}
      />
      <BlogIndex posts={sorted.map(toBlogCard)} renderedAt={new Date().toISOString()} subject={BLOG_SUBJECT} />
    </>
  )
}
