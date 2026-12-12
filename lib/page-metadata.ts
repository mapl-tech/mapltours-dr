import type { Metadata, ResolvingMetadata } from 'next'
import { BRAND, SITE_ORIGIN } from './region'

/**
 * One page's head, said the same way on every surface that reads it: the <title>, the meta description, the
 * canonical, the Open Graph card (Facebook, WhatsApp, iMessage, LinkedIn) and the X card.
 *
 * Why one helper (Dec 12 2026): Next merges `openGraph` and `twitter` per key, shallowly. A page that set its own
 * `openGraph` and no `twitter` kept the home page's twitter:title and twitter:description (the ride pages, /partner);
 * a page that set `openGraph` without `siteName` or `locale` lost them (hotel, area, tour and blog pages); a page that
 * set no `openGraph` at all kept the home page's og:title, og:description and no og:url (/explore). Every field here
 * is set every time, from one title and one description.
 *
 * `image`: leave it out to keep the share image the page's own folder provides by file convention (an
 * opengraph-image.tsx in the route's folder, or the root one for the home page). Next applies that file only while
 * the page's `openGraph` has no `images` key, so none is written then. A path is made absolute on this site's own
 * address: a social crawler has no page to resolve it against.
 */
export interface ShareImage {
  url: string
  width?: number
  height?: number
  alt?: string
}

export interface PageMetadataInput {
  /** The page's part of the <title>, before the layout's " | MAPL Tours Dominican Republic"; or { absolute } for the whole title. */
  title: string | { absolute: string }
  description: string
  /** The page's own path ("/explore", "/blog/x"): the canonical and og:url. "/" for the home page. */
  path: string
  image?: ShareImage
  type?: 'website' | 'article'
  /** Out of search results, links still followed: noindex,follow. */
  noindex?: boolean
  /** Extra Open Graph fields for an article (publishedTime, modifiedTime, section, authors). */
  article?: { publishedTime?: string; modifiedTime?: string; section?: string; authors?: string[] }
  keywords?: string[]
}

/** The layout's title template appends this to every page's own title (app/layout.tsx `title.template`). */
export const TITLE_SUFFIX = ` | ${BRAND}`

/** A site path or an outside address, as an absolute URL on this site's own address. */
export function absoluteUrl(pathOrUrl: string): string {
  return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : new URL(pathOrUrl, SITE_ORIGIN).toString()
}

/** The page's canonical address: the origin alone for "/", never a trailing slash. */
export function canonicalUrl(path: string): string {
  return path === '/' || path === '' ? SITE_ORIGIN : `${SITE_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`
}

/**
 * The site's own share image (app/opengraph-image.tsx) at its hashed address, read from the parent layout's resolved
 * metadata: a page that sets its own `openGraph` loses the file-convention image unless it names one, and the
 * unhashed /opengraph-image is served immutable for a year, so a changed image would never reach a cached card. On
 * this site's own address whatever host resolved it (the dev server resolves share images against itself).
 */
export async function siteShareImage(parent: ResolvingMetadata): Promise<ShareImage | undefined> {
  const images = (await parent).openGraph?.images
  const first = Array.isArray(images) ? images[0] : images
  if (!first) return undefined
  const raw = typeof first === 'string' || first instanceof URL ? first : first.url
  const u = new URL(raw.toString(), SITE_ORIGIN)
  const meta = typeof first === 'object' && !(first instanceof URL) ? first : {}
  return {
    url: `${SITE_ORIGIN}${u.pathname}${u.search}`,
    ...('width' in meta && meta.width ? { width: Number(meta.width) } : {}),
    ...('height' in meta && meta.height ? { height: Number(meta.height) } : {}),
    ...('alt' in meta && meta.alt ? { alt: String(meta.alt) } : {}),
  }
}

/** The <title> as a browser shows it, the layout's suffix included. */
export function fullTitle(title: PageMetadataInput['title']): string {
  return typeof title === 'string' ? `${title}${TITLE_SUFFIX}` : title.absolute
}

export function pageMetadata({ title, description, path, image, type = 'website', noindex = false, article, keywords }: PageMetadataInput): Metadata {
  const url = canonicalUrl(path)
  // The card's title is the page's own words: the brand is og:site_name, and the X card names the site from it.
  const socialTitle = typeof title === 'string' ? title : title.absolute
  const images = image ? [{ ...image, url: absoluteUrl(image.url) }] : undefined
  return {
    title,
    description,
    ...(keywords?.length ? { keywords } : {}),
    alternates: { canonical: url },
    openGraph: {
      type,
      url,
      title: socialTitle,
      description,
      siteName: BRAND,
      locale: 'en_US',
      ...(images ? { images } : {}),
      ...(type === 'article' && article ? article : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      // Without its own image the X card takes the Open Graph one (Next fills it in from openGraph.images, the
      // file-convention image included).
      ...(images ? { images: images.map((i) => ({ url: i.url, ...(i.alt ? { alt: i.alt } : {}) })) } : {}),
    },
    // Only a page kept out of search says anything: the layout's robots (index, follow, large previews) stands otherwise.
    ...(noindex ? { robots: { index: false, follow: true, googleBot: { index: false, follow: true } } } : {}),
  }
}
