import type { Metadata } from 'next'
import BlogIndex from '@/components/BlogIndex'
import { BLOG_POSTS, toBlogCard } from '@/lib/blog'
import { BRAND, COUNTRY, SITE_ORIGIN } from '@/lib/region'

const SITE_URL = SITE_ORIGIN
const BLOG_URL = `${SITE_URL}/blog`

export const metadata: Metadata = {
  title: `The MAPL Journal | ${COUNTRY} Travel Guides`,
  description:
    `Guides to the ${COUNTRY} beyond the resort: airports, beaches, towns, money and how to get around.`,
  alternates: { canonical: BLOG_URL },
  openGraph: {
    title: `The MAPL Tours Journal, ${COUNTRY} Travel Stories & Guides`,
    description: `Stories and guides to the ${COUNTRY}, beyond the resort.`,
    type: 'website',
    url: BLOG_URL,
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `The MAPL Tours Journal, ${COUNTRY} Travel Stories & Guides`,
    description: `Stories and guides to the ${COUNTRY}, beyond the resort.`,
  },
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
    name: 'The MAPL Tours Journal',
    description:
      `Guides to the ${COUNTRY} beyond the resort, written by ${BRAND}.`,
    inLanguage: 'en-US',
    publisher: {
      '@type': 'Organization',
      name: BRAND,
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/brand/mapl-icon-1024.png` },
    },
    blogPost: sorted.map((p) => ({
      '@type': 'BlogPosting',
      headline: p.title,
      description: p.excerpt,
      url: `${SITE_URL}/blog/${p.slug}`,
      image: p.image,
      datePublished: p.publishedAt,
      articleSection: p.category,
      author: { '@type': 'Organization', name: BRAND },
    })),
  }

  const breadcrumbsLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'The MAPL Tours Journal', item: BLOG_URL },
    ],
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
      <BlogIndex posts={sorted.map(toBlogCard)} renderedAt={new Date().toISOString()} />
    </>
  )
}
