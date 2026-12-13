/**
 * Draws a share card (lib/og/card-data) as a 1200x630 PNG with next/og (Satori lays it out, resvg paints it), for the
 * card routes (app/og) and the home page's file-convention image (app/opengraph-image.tsx).
 *
 * The system, the same on every card (Sentinel brief and three scored rounds, Dec 12 2026):
 *   - two zones: the words on the brand's navy at the left (#002D62 to #001B3D, the logo's own), the picture at the
 *     right, full bleed: the tour's or guide's photo as a square, the north coast drawn from real coordinates for a
 *     ride (no vehicle: owner, Dec 5 2026), a fare table for the fares guide;
 *   - one reading order: the logo's speed lines and a kicker (where, or what kind), the title (read first: 60px at
 *     most, the price 78px at most and a step lighter in role), the facts, then one closing hook at the foot (the price
 *     with what it buys and a second line, or a guide's read time) and the signature (logo, address, towns);
 *   - spacing on the 8px scale (48/56/48 around, 8, 16, 24, 32 between), with at least 32px before the price, twice
 *     the 16px inside the top group, so title and facts read as one group and the price as the next;
 *   - every line is measured and set by lib/og/type before it is drawn, and every block's height is known, so the
 *     title takes what the panel has left and nothing wraps, overlaps or runs off unseen (a card that cannot fit its
 *     words throws, and the build fails);
 *   - every word sits on a flat colour (white or the light blue on navy, navy on white or the map's sea): no text over
 *     a photo except the gift card's face, which carries its own navy (6.2:1 measured from the pixels; the lowest on any
 *     card is 5.6:1);
 *   - large enough to read in a chat app's preview, about 400 pixels wide (a third of the card): the title is 13px or
 *     more there, the price 19px or more.
 *
 * Photos are the site's own WebP files, which the renderer cannot decode: sharp crops each to the exact box at the
 * card's crop point and hands it over as a JPEG data URI, so no new file is written. The PNG the renderer paints is
 * then reduced to an indexed palette (sharp, libimagequant): a photo half of a card is about 900 KB as a full-colour
 * PNG and well under 300 KB this way.
 *
 * Satori lays a React fragment's children out as a row, so nothing here uses one: columns are `stack`, and lists of
 * elements are arrays.
 */
import { ImageResponse } from 'next/og'
import sharp from 'sharp'
import { AsyncLocalStorage } from 'node:async_hooks'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement, ReactNode } from 'react'
import { AREA_POINTS, COAST, EAST, MAP_H, MAP_W, NORTH, POP, ROUTES, SOUTH, WEST, type LngLat } from '../north-coast-map'
import { TRANSFER_AREAS } from '../transfer-areas'
import { fitItems, fitText, fitTitle, measure, missingGlyphs, ogFonts, type OgWeight } from './type'
import {
  FOOTER_PARTS, OG_HEIGHT, OG_WIDTH,
  type AirportFare, type BlogCard, type ExploreCard, type FaresCard, type GiftsCard, type HomeCard, type OgCard, type Photo,
  type Price, type RideCard, type TourCard, type TransfersCard,
} from './card-data'

/** The logo's colours and the site's roles on dark and light ground (app/globals.css, tests/unit/brand-colors.spec.ts). */
export const OG_COLORS = {
  navy: '#002D62',
  deep: '#001B3D',
  red: '#CE1126',
  onDark: '#7EAEFA',
  mist: '#C9D1DC',
  white: '#FFFFFF',
  sea: '#DCE8F6',
  land: '#FBF8F1',
  shore: '#A9BBCF',
  seaInk: '#2F5C8A',
  dot: '#8FA2B8',
  ink: '#0E1E36',
  slate: '#4A5B70',
  rule: '#E3E9F1',
} as const
const C = OG_COLORS

/** The navy panel: 570 wide (the picture is the 630 square beside it), 56 either side, 48 above and below: the 8px scale. */
const PANEL = 570
const PAD = 56
const PAD_TOP = 48
const PAD_BOTTOM = 48
const COLUMN = PANEL - PAD * 2
const INNER = OG_HEIGHT - PAD_TOP - PAD_BOTTOM
const VISUAL = OG_WIDTH - PANEL
/**
 * The least room between the words at the top and the price at the foot: twice the 16px inside the top group, so the
 * title and its facts read as one group and the price as the next (proximity), however long the title.
 */
const MIN_GAP = 32

export interface RenderOptions {
  /** Every word transparent: the contrast audit's second render, to find each word's pixels and those behind it. */
  hideText?: boolean
  /** Draw at this softening (a Gaussian sigma on the photos) rather than finding the least that keeps the budget. */
  soften?: number
  /** The renderer's own full-colour PNG, before the palette: the contrast audit compares two renders pixel by pixel. */
  raw?: boolean
}

/** WhatsApp shows a link's large preview only for an image under 300 KB: every card stays under this, with room. */
export const MAX_CARD_BYTES = 280 * 1024

/**
 * How much the photos are softened, tried in turn until the card keeps its budget: none for most cards; a Gaussian
 * sigma of 0.7 to 1.3 pixels for a photo dense with leaves or spray, which an indexed PNG cannot hold under 300 KB
 * sharp. At the sizes a card is seen (600 pixels wide at most, its photo half that) the softening does not show.
 */
const SOFTEN_STEPS = [0, 0.7, 0.9, 1.1, 1.3]

/**
 * One render's settings, scoped to that render: the build draws many cards at once in one process, so a setting kept
 * at module level would leak from one card into another across their awaits.
 */
const drawing = new AsyncLocalStorage<{ hidden: boolean; soften: number }>()
const isHidden = () => drawing.getStore()?.hidden ?? false
const ink = (color: string) => (isHidden() ? 'transparent' : color)

/* ── Assets ────────────────────────────────────────────────────────────── */

let logoUri: string | null = null
/** The Dominican lockup for dark grounds (public/brand, 900 by 469), as the site's own share card used it. */
function logo(): string {
  if (!logoUri) logoUri = `data:image/png;base64,${readFileSync(join(process.cwd(), 'public', 'brand', 'mapl-logo-dark-og.png')).toString('base64')}`
  return logoUri
}
const LOGO_RATIO = 900 / 469

/** "40% 50%" as fractions. */
function positionOf(position: string): [number, number] {
  const parts = position.trim().split(/\s+/)
  const pct = (v: string | undefined, fallback: number) => {
    if (!v) return fallback
    if (v === 'center') return 0.5
    if (v === 'left' || v === 'top') return 0
    if (v === 'right' || v === 'bottom') return 1
    const n = parseFloat(v)
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n / 100)) : fallback
  }
  return [pct(parts[0], 0.5), pct(parts[1] ?? parts[0], 0.5)]
}

/**
 * A photo cropped as CSS object-fit: cover with the photo's object-position would crop it, at exactly the box's
 * pixels, as a JPEG data URI (the renderer cannot read WebP). The same window faceaudit.py checks.
 */
export async function photoCrop(photo: Photo, w: number, h: number): Promise<string> {
  const file = join(process.cwd(), 'public', photo.src)
  const { width: W = 0, height: H = 0 } = await sharp(file).metadata()
  if (!W || !H) throw new Error(`No size for ${photo.src}`)
  const [px, py] = positionOf(photo.position)
  const scale = Math.max(w / W, h / H)
  const cw = Math.min(W, Math.round(w / scale))
  const ch = Math.min(H, Math.round(h / scale))
  const left = Math.round((W - cw) * px)
  const top = Math.round((H - ch) * py)
  const resized = sharp(file).extract({ left, top, width: cw, height: ch }).resize(w, h, { kernel: 'lanczos3' })
  const soften = drawing.getStore()?.soften ?? 0
  const buf = await (soften > 0 ? sharp(await resized.png().toBuffer()).blur(soften) : resized)
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
    .toBuffer()
  return `data:image/jpeg;base64,${buf.toString('base64')}`
}

/* ── Type and blocks ───────────────────────────────────────────────────── */

/** An element and the height it takes, so a panel can give its title exactly what is left. */
interface Block {
  el: ReactElement
  h: number
}

interface LineStyle {
  size: number
  weight: OgWeight
  color: string
  tracking?: number
  lineHeight?: number
}

/** Refuses a word the fonts cannot draw (it would come out as a box). */
function guard(text: string, weight: OgWeight) {
  const missing = missingGlyphs(text, weight)
  if (missing.length) throw new Error(`The card font has no glyph for ${missing.join(' ')} in "${text}"`)
}

/** Lines already chosen, each drawn on its own, unwrapped. */
function lines(texts: string[], s: LineStyle): Block {
  const lh = s.lineHeight ?? 1.2
  texts.forEach((t) => guard(t, s.weight))
  return {
    h: Math.round(texts.length * s.size * lh),
    el: (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {texts.map((t, i) => (
          <div
            key={i}
            style={{
              display: 'flex', whiteSpace: 'nowrap', fontSize: s.size, fontWeight: s.weight, color: ink(s.color),
              letterSpacing: `${s.tracking ?? 0}em`, lineHeight: lh,
            }}
          >
            {t}
          </div>
        ))}
      </div>
    ),
  }
}

const gap = (h: number): Block => ({ h, el: <div style={{ display: 'flex', height: h, flexShrink: 0 }} /> })

/** Blocks stacked in a column. Never a fragment: Satori lays a fragment's children out in a row. */
function stack(blocks: (Block | null | false)[]): Block {
  const bs = blocks.filter((b): b is Block => !!b)
  return {
    h: bs.reduce((s, b) => s + b.h, 0),
    el: <div style={{ display: 'flex', flexDirection: 'column' }}>{bs.map((b, i) => <div key={i} style={{ display: 'flex' }}>{b.el}</div>)}</div>,
  }
}

/**
 * The mark above every kicker: the logo's speed lines, a red bar trailed by two shorter ones, the way the lockup's
 * lines trail its bus. Six pixels tall, decorative (the words beside it carry the meaning).
 */
function speedLines(): Block {
  const bar = (w: number, opacity: number) => <div key={w} style={{ display: 'flex', width: w, height: 6, borderRadius: 3, background: C.red, opacity, marginRight: 6 }} />
  return { h: 6, el: <div style={{ display: 'flex' }}>{[bar(44, 1), bar(16, 0.7), bar(6, 0.45)]}</div> }
}

/** The speed lines and the kicker above every title: where, or what kind. Measured to the column, else smaller. */
function kicker(text: string, width = COLUMN): Block {
  const upper = text.toUpperCase()
  let size = 20
  while (size > 15 && measure(upper, { size, weight: 700, tracking: 0.12 }) > width) size -= 1
  const k = lines([upper], { size, weight: 700, color: C.onDark, tracking: 0.12, lineHeight: 1.2 })
  return stack([speedLines(), gap(16), k])
}

/**
 * The title, as large as fits its column and the height the panel has left for it (60 down to 38), each sentence on
 * lines of its own (lib/og/type fitTitle).
 */
function title(text: string, maxHeight: number, opts: { width?: number; maxLines?: number; max?: number; min?: number } = {}): Block {
  guard(text, 700)
  const lh = 1.06
  const f = fitTitle(text, { width: opts.width ?? COLUMN, maxLines: opts.maxLines ?? 3, min: opts.min ?? 38, max: opts.max ?? 60, weight: 700, tracking: -0.02, maxHeight, lineHeight: lh })
  return lines(f.lines, { size: f.size, weight: 700, color: C.white, tracking: -0.02, lineHeight: lh })
}

/** First letter up: a list broken onto a second line starts that line with a capital. */
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * A line of facts: a list ("Private tour · about 4 hrs · hotel or cruise pickup") breaks only between its items, and
 * each of its lines starts with a capital; prose breaks between words and keeps its own capitals.
 */
function facts(text: string, maxLines = 2, width = COLUMN): Block {
  guard(text, 500)
  const opts = { width, maxLines, min: 23, max: 25, weight: 500 as const }
  const list = text.includes(' · ')
  const f = list ? fitItems(text.split(' · '), opts) : fitText(text, opts)
  return lines(list ? f.lines.map(capital) : f.lines, { size: f.size, weight: 500, color: C.mist, lineHeight: 1.32 })
}

/** The amount, as a card prints it: "$1,000". */
const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/**
 * The price: the amount large, "From" before it when it is the lowest of several, and beside it, stacked, what it
 * buys and a second line (the round trip, "For two or more guests"). As large as the column allows (88 down to 56).
 */
function price(p: Price, second?: { text: string; color: string; weight: OgWeight } | null, width = COLUMN): Block {
  const amount = usd(p.amount)
  const from = p.from ? 'From' : null
  guard(`${amount} ${p.unit}`, 800)
  const unitStyle = { size: 25, weight: 700 as const }
  const secondStyle = { size: 22, weight: second?.weight ?? 500 }
  const sideW = Math.max(measure(p.unit, unitStyle), second ? measure(second.text, secondStyle) : 0)
  const fromW = from ? measure(from, { size: 25, weight: 500 }) + 12 : 0
  // 78 at most: large enough to anchor, a step under the title's weight so the title is read first.
  let size = 78
  while (size > 56 && fromW + measure(amount, { size, weight: 800, tracking: -0.03 }) + 18 + sideW > width) size -= 2
  if (fromW + measure(amount, { size, weight: 800, tracking: -0.03 }) + 18 + sideW > width) {
    throw new Error(`The price "${from ?? ''} ${amount} ${p.unit}" with "${second?.text ?? ''}" does not fit ${width}px`)
  }
  const h = Math.round(size * 0.92)
  return {
    h,
    el: (
      <div style={{ display: 'flex', alignItems: 'flex-end', height: h }}>
        {from && <div style={{ display: 'flex', fontSize: 25, fontWeight: 500, color: ink(C.mist), marginRight: 12, marginBottom: Math.round(size * 0.1) }}>{from}</div>}
        <div style={{ display: 'flex', fontSize: size, fontWeight: 800, color: ink(C.white), letterSpacing: '-0.03em', lineHeight: 0.92 }}>{amount}</div>
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 18, marginBottom: Math.round(size * 0.1) }}>
          <div style={{ display: 'flex', fontSize: unitStyle.size, fontWeight: unitStyle.weight, color: ink(C.white), lineHeight: 1.15, whiteSpace: 'nowrap' }}>{p.unit}</div>
          {second && <div style={{ display: 'flex', fontSize: secondStyle.size, fontWeight: secondStyle.weight, color: ink(second.color), lineHeight: 1.2, whiteSpace: 'nowrap' }}>{second.text}</div>}
        </div>
      </div>
    ),
  }
}

/** The foot of every navy panel: the logo, then the address over the towns. */
function signature(width = COLUMN): Block {
  const [host, ...towns] = FOOTER_PARTS
  const townLine = towns.join(' · ')
  const logoH = 56
  const logoW = Math.round(logoH * LOGO_RATIO)
  const textW = width - logoW - 20
  let townSize = 20
  while (townSize > 15 && measure(townLine, { size: townSize, weight: 500 }) > textW) townSize -= 1
  const text = stack([
    lines([host], { size: 22, weight: 700, color: C.white, lineHeight: 1.22 }),
    lines([townLine], { size: townSize, weight: 500, color: C.mist, lineHeight: 1.22 }),
  ])
  return {
    h: logoH,
    el: (
      <div style={{ display: 'flex', alignItems: 'center', height: logoH }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={logo()} width={logoW} height={logoH} style={{ marginRight: 20 }} />
        {text.el}
      </div>
    ),
  }
}

/**
 * The navy panel: the words from the top, the price and the signature held to the foot. `words` gets the height left
 * for its title once everything else is placed (the title is the one block that sizes to fit).
 */
function panel(top: (titleRoom: (fixed: number) => number) => Block, bottom: Block, width = PANEL): ReactElement {
  const room = (fixed: number) => INNER - bottom.h - MIN_GAP - fixed
  const t = top(room)
  if (t.h + bottom.h + MIN_GAP > INNER) throw new Error(`The card's words take ${t.h + bottom.h + MIN_GAP}px of ${INNER}`)
  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width, height: OG_HEIGHT,
        padding: `${PAD_TOP}px ${PAD}px ${PAD_BOTTOM}px`, backgroundImage: `linear-gradient(160deg, ${C.navy} 0%, ${C.deep} 100%)`,
      }}
    >
      {t.el}
      {bottom.el}
    </div>
  )
}

/**
 * The usual top: kicker, title, then the lines under it (facts, a sub-title). `after` are the blocks under the title;
 * the title is sized last, to the room left.
 */
function words(room: (fixed: number) => number, k: string, t: string, after: Block[], titleOpts: Parameters<typeof title>[2] = {}): Block {
  const head = kicker(k, titleOpts.width ?? COLUMN)
  const afterH = after.reduce((s, b) => s + b.h, 0)
  const fixed = head.h + 16 + afterH
  return stack([head, gap(16), title(t, room(fixed), titleOpts), ...after])
}

function Frame({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', width: OG_WIDTH, height: OG_HEIGHT, fontFamily: 'DM Sans', background: C.deep }}>{children}</div>
}

/* ── The north coast, drawn ────────────────────────────────────────────── */

interface MapView {
  /** The view's left edge and top in map units (lib/north-coast-map, 1000 across). */
  x: number
  y: number
  /** Pixels per map unit. */
  scale: number
  width: number
  height: number
}

/** A point in the view's pixels. */
function at(view: MapView, p: LngLat): [number, number] {
  const x = ((p[0] - WEST) / (EAST - WEST)) * MAP_W
  const y = ((NORTH - p[1]) / (NORTH - SOUTH)) * MAP_H
  return [(x - view.x) * view.scale, (y - view.y) * view.scale]
}

function pathOf(view: MapView, points: LngLat[]): string {
  return points.map((p, i) => {
    const [x, y] = at(view, p)
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
}

/** The view of the coast that holds every point given, as large as `maxScale` allows, inside the coast's own width. */
function frame(points: LngLat[], width: number, height: number, opts: { maxScale: number; marginX: number; marginY: number }): MapView {
  const xs = points.map((p) => ((p[0] - WEST) / (EAST - WEST)) * MAP_W)
  const ys = points.map((p) => ((NORTH - p[1]) / (NORTH - SOUTH)) * MAP_H)
  const spanX = Math.max(...xs) - Math.min(...xs)
  const spanY = Math.max(...ys) - Math.min(...ys)
  const scale = Math.min(opts.maxScale, (width - opts.marginX * 2) / Math.max(spanX, 1), (height - opts.marginY * 2) / Math.max(spanY, 1))
  const viewW = width / scale
  const viewH = height / scale
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2
  // There is no coast drawn beyond the map's own width, so the view stays inside it.
  const x = viewW >= MAP_W ? (MAP_W - viewW) / 2 : Math.min(Math.max(cx - viewW / 2, 0), MAP_W - viewW)
  return { x, y: cy - viewH / 2, scale, width, height }
}

/** The plane mark beside "POP" (the site's own drawing, components/transfers/AreaMap). */
const PLANE = 'M12 2c.8 0 1.4.7 1.4 1.5V9l7.6 4.4v2l-7.6-2.2v4.9l2.2 1.6V21L12 20.2 8.4 21v-1.3l2.2-1.6v-4.9L3 15.4v-2L10.6 9V3.5C10.6 2.7 11.2 2 12 2z'

interface MapLabel {
  text: string
  point: LngLat
  /** The side tried first: the sea (above) for a place on the coast, the land (below) for the airport, inland. */
  side: 'above' | 'below'
  tone: 'here' | 'airport' | 'area'
}

interface Box { l: number; t: number; r: number; b: number }
const overlaps = (a: Box, b: Box, pad: number) => a.l < b.r + pad && b.l < a.r + pad && a.t < b.b + pad && b.t < a.b + pad

interface Placed extends MapLabel { box: Box; leader: [number, number, number, number] | null }

/**
 * Each label where it meets no other label, no pin and no edge: beside its pin on its own side first, then the other
 * side, then turned to either side, then lifted clear with a hairline back to its pin (the coast's west end packs three
 * areas into a few kilometres).
 */
function placeLabels(view: MapView, labels: MapLabel[], size: number, pins: [number, number][], keepOut: Box[]): Placed[] {
  const placed: Placed[] = []
  const h = Math.round(size * 1.6)
  const pinBoxes = pins.map(([x, y]) => ({ l: x - 13, t: y - 13, r: x + 13, b: y + 13 }))
  for (const l of labels) {
    const [x, y] = at(view, l.point)
    const w = Math.ceil(measure(l.text, { size, weight: 700 })) + Math.round(size * 1.1) + (l.tone === 'airport' ? size + 4 : 0)
    const sides: ('above' | 'below')[] = l.side === 'above' ? ['above', 'below'] : ['below', 'above']
    let done: Placed | null = null
    for (const lift of [0, 1, 2]) {
      for (const side of sides) {
        for (const align of ['center', 'start', 'end'] as const) {
          const left = align === 'end' ? x - w + 12 : align === 'start' ? x - 12 : x - w / 2
          const off = 17 + lift * (h + 8)
          const top = side === 'above' ? y - h - off : y + off
          const box = { l: left, t: top, r: left + w, b: top + h }
          if (box.l < 10 || box.r > view.width - 10 || box.t < 10 || box.b > view.height - 10) continue
          if (placed.some((p) => overlaps(box, p.box, 6))) continue
          if (pinBoxes.some((p) => !(Math.abs((p.l + p.r) / 2 - x) < 1 && Math.abs((p.t + p.b) / 2 - y) < 1) && overlaps(box, p, 2))) continue
          if (keepOut.some((k) => overlaps(box, k, 6))) continue
          const leader: Placed['leader'] = lift ? [x, side === 'above' ? y - 12 : y + 12, Math.min(Math.max(x, box.l + h / 2), box.r - h / 2), side === 'above' ? box.b : box.t] : null
          done = { ...l, box, leader }
          break
        }
        if (done) break
      }
      if (done) break
    }
    if (!done) throw new Error(`No room on the map for the label "${l.text}"`)
    placed.push(done)
  }
  return placed
}

/**
 * The map as one SVG at the view's pixels: the sea, the land (the coast, then well south of the box, since the island
 * goes on), the roads, the other areas as dots, the hairlines to lifted labels, the airport and the areas pinned.
 * The labels are laid over it in the card's own type, since the SVG's own text would have no font.
 */
function mapSvg(view: MapView, opts: { routes: string[]; pins: string[]; dots: string[]; leaders: Placed['leader'][] }): string {
  const deepSouth = SOUTH - (NORTH - SOUTH) * 3
  const land = `${pathOf(view, [...COAST, [EAST, deepSouth], [WEST, deepSouth]])} Z`
  const road = (slug: string) => pathOf(view, ROUTES[slug])
  const routeW = opts.routes.length > 1 ? 4.5 : 6
  const svg: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${view.width}" height="${view.height}" viewBox="0 0 ${view.width} ${view.height}">`,
    `<rect width="${view.width}" height="${view.height}" fill="${C.sea}"/>`,
    `<path d="${land}" fill="${C.land}" stroke="${C.shore}" stroke-width="2.5" stroke-linejoin="round"/>`,
    ...opts.routes.map((slug) => `<path d="${road(slug)}" fill="none" stroke="#FFFFFF" stroke-width="${routeW + 7}" stroke-linecap="round" stroke-linejoin="round"/>`),
    ...opts.routes.map((slug) => `<path d="${road(slug)}" fill="none" stroke="${C.red}" stroke-width="${routeW}" stroke-linecap="round" stroke-linejoin="round"/>`),
    ...opts.dots.map((slug) => {
      const [x, y] = at(view, AREA_POINTS[slug])
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" fill="${C.dot}" stroke="#FFFFFF" stroke-width="2.5"/>`
    }),
    ...opts.leaders.filter((l): l is [number, number, number, number] => !!l).map(([x1, y1, x2, y2]) => (
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${C.navy}" stroke-width="2"/>`
    )),
    ...opts.pins.map((slug) => {
      const [x, y] = at(view, AREA_POINTS[slug])
      const big = opts.pins.length === 1
      return `${big ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="21" fill="${C.red}" opacity="0.2"/>` : ''}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${big ? 11 : 8.5}" fill="${C.red}" stroke="#FFFFFF" stroke-width="${big ? 4 : 3}"/>`
    }),
    (() => {
      const [x, y] = at(view, POP)
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="${C.navy}" stroke="#FFFFFF" stroke-width="4"/>`
    })(),
    '</svg>',
  ]
  return svg.join('')
}

function labelEls(placed: Placed[], size: number): ReactElement[] {
  return placed.map((l) => {
    const bg = l.tone === 'here' ? C.navy : C.white
    const fg = l.tone === 'here' ? C.white : C.ink
    guard(l.text, 700)
    return (
      <div
        key={l.text}
        style={{
          position: 'absolute', left: Math.round(l.box.l), top: Math.round(l.box.t), width: Math.round(l.box.r - l.box.l), height: Math.round(l.box.b - l.box.t),
          display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999,
          background: bg, boxShadow: '0 1px 3px rgba(0, 27, 61, 0.25)',
          fontSize: size, fontWeight: 700, color: ink(fg), whiteSpace: 'nowrap',
        }}
      >
        {l.tone === 'airport' && (
          <svg width={size} height={size} viewBox="0 0 24 24" style={{ marginRight: 4, transform: 'rotate(45deg)' }}>
            <path d={PLANE} fill={isHidden() ? 'transparent' : fg} />
          </svg>
        )}
        {l.text}
      </div>
    )
  })
}

/** The fares under the map: one row per airport, its city and code, its one-way fare. */
/**
 * The fares under the map: each airport's city, code and one-way fare. Three airports as rows; four as a grid of two
 * by two, so the map keeps its height.
 */
function fareRows(caption: string, rows: AirportFare[]): Block {
  const cap = lines([caption.toUpperCase()], { size: 15, weight: 700, color: C.slate, tracking: 0.12, lineHeight: 1.2 })
  rows.forEach((r) => guard(`${r.city} ${r.code}`, 500))
  const fare = (r: AirportFare, size: number) => (
    <div style={{ display: 'flex', alignItems: 'baseline' }}>
      {r.from && <div style={{ display: 'flex', fontSize: 20, fontWeight: 500, color: ink(C.slate), marginRight: 8 }}>from</div>}
      <div style={{ display: 'flex', fontSize: size, fontWeight: 800, color: ink(C.navy), letterSpacing: '-0.02em' }}>{usd(r.oneWay)}</div>
    </div>
  )
  const place = (r: AirportFare) => (
    <div style={{ display: 'flex', alignItems: 'baseline' }}>
      <div style={{ display: 'flex', fontSize: 24, fontWeight: 500, color: ink(C.ink), whiteSpace: 'nowrap' }}>{r.city}</div>
      <div style={{ display: 'flex', fontSize: 22, fontWeight: 700, color: ink(C.slate), marginLeft: 10, letterSpacing: '0.04em' }}>{r.code}</div>
    </div>
  )
  const grid = rows.length === 4
  const body: Block = grid
    ? {
        h: 2 * 72,
        el: (
          <div style={{ display: 'flex', flexWrap: 'wrap', width: VISUAL - 72 }}>
            {rows.map((r, i) => (
              <div key={r.code} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: (VISUAL - 72) / 2, height: 72, paddingLeft: i % 2 ? 24 : 0, borderLeft: i % 2 ? `1px solid ${C.rule}` : '0px solid transparent', borderTop: i > 1 ? `1px solid ${C.rule}` : '0px solid transparent' }}>
                {place(r)}
                {fare(r, 30)}
              </div>
            ))}
          </div>
        ),
      }
    : {
        h: rows.length * 48,
        el: (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {rows.map((r, i) => (
              <div key={r.code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: VISUAL - 72, height: 48, borderTop: i ? `1px solid ${C.rule}` : '0px solid transparent' }}>
                {place(r)}
                {fare(r, 32)}
              </div>
            ))}
          </div>
        ),
      }
  const h = 24 + cap.h + 8 + body.h + 24 + 1
  return {
    h,
    el: (
      <div style={{ display: 'flex', flexDirection: 'column', height: h, padding: '24px 36px', background: C.white, borderTop: `1px solid ${C.rule}` }}>
        {cap.el}
        <div style={{ display: 'flex', height: 8 }} />
        {body.el}
      </div>
    ),
  }
}

/** The map panel: the coast at the top, the fares under it. */
function mapPanel(opts: { pins: string[]; dots: string[]; routes: string[]; labels: MapLabel[]; labelSize: number; maxScale: number; margin: number; caption: string; rows: AirportFare[] }): ReactElement {
  const strip = fareRows(opts.caption, opts.rows)
  const mapH = OG_HEIGHT - strip.h
  const points = [POP, ...opts.pins.map((s) => AREA_POINTS[s])]
  const view = frame(points, VISUAL, mapH, { maxScale: opts.maxScale, marginX: opts.margin, marginY: opts.margin })
  const ocean = { size: 15, text: 'ATLANTIC OCEAN' }
  const oceanW = measure(ocean.text, { size: ocean.size, weight: 700, tracking: 0.22 })
  const oceanBox = { l: VISUAL - 30 - oceanW, t: 24, r: VISUAL - 30, b: 24 + ocean.size * 1.3 }
  const pinXY = [...[...opts.pins, ...opts.dots].map((s) => at(view, AREA_POINTS[s])), at(view, POP)]
  const placed = placeLabels(view, opts.labels, opts.labelSize, pinXY, [oceanBox])
  const svg = mapSvg(view, { routes: opts.routes, pins: opts.pins, dots: opts.dots, leaders: placed.map((p) => p.leader) })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: VISUAL, height: OG_HEIGHT, background: C.sea }}>
      <div style={{ display: 'flex', position: 'relative', width: VISUAL, height: mapH, overflow: 'hidden' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`} width={VISUAL} height={mapH} style={{ position: 'absolute', left: 0, top: 0 }} />
        <div style={{ display: 'flex', position: 'absolute', left: Math.round(oceanBox.l), top: oceanBox.t, fontSize: ocean.size, fontWeight: 700, letterSpacing: '0.22em', color: ink(C.seaInk), whiteSpace: 'nowrap' }}>{ocean.text}</div>
        {labelEls(placed, opts.labelSize)}
      </div>
      {strip.el}
    </div>
  )
}

/* ── The cards ─────────────────────────────────────────────────────────── */

function photoBox(src: string, w = VISUAL) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={src} width={w} height={OG_HEIGHT} />
}

async function tour(card: TourCard): Promise<ReactElement> {
  const photo = await photoCrop(card.photo, VISUAL, OG_HEIGHT)
  // "For two or more guests" under what the price buys, where it fits beside the price; else on its own line.
  const note = card.note ? { text: card.note, color: C.onDark, weight: 500 as OgWeight } : null
  let priceBlock: Block
  try {
    priceBlock = price(card.price, note)
  } catch {
    priceBlock = stack([price(card.price), gap(8), lines([card.note ?? ''], { size: 22, weight: 500, color: C.onDark })])
  }
  const bottom = stack([priceBlock, gap(32), signature()])
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [gap(16), facts(card.facts)]), bottom)}
      {photoBox(photo)}
    </Frame>
  )
}

function rideBottom(oneWay: Price, roundTrip: Price | null): Block {
  const second = roundTrip ? { text: `${roundTrip.from ? 'from ' : ''}${usd(roundTrip.amount)} round trip`, color: C.mist, weight: 500 as OgWeight } : null
  return stack([price(oneWay, second), gap(32), signature()])
}

function ride(card: RideCard): ReactElement {
  const after: Block[] = card.sub
    ? [gap(16), lines([card.sub], { size: 25, weight: 700, color: C.white, lineHeight: 1.28 }), gap(8), facts(card.facts)]
    : [gap(16), facts(card.facts)]
  const others = TRANSFER_AREAS.map((a) => a.slug).filter((s) => s !== card.map.area)
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, after), rideBottom(card.oneWay, card.roundTrip))}
      {mapPanel({
        pins: [card.map.area], dots: others, routes: [card.map.area],
        labels: [
          { text: card.map.label, point: AREA_POINTS[card.map.area], side: 'above', tone: 'here' },
          { text: 'POP', point: POP, side: 'below', tone: 'airport' },
        ],
        labelSize: 24, maxScale: 1.0, margin: 100,
        caption: 'One way from the other airports', rows: card.airports,
      })}
    </Frame>
  )
}

function transfers(card: TransfersCard): ReactElement {
  const all = TRANSFER_AREAS.map((a) => a.slug)
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [gap(16), facts(card.facts)]), rideBottom(card.price, null))}
      {mapPanel({
        pins: all, dots: [], routes: all,
        // West to east, the airport last; each tries the sea side first and gives way to the ones before it.
        labels: [
          ...TRANSFER_AREAS.map((a) => ({ text: a.mapName, point: AREA_POINTS[a.slug], side: 'above' as const, tone: 'area' as const })),
          { text: 'POP', point: POP, side: 'below', tone: 'airport' },
        ],
        labelSize: 21, maxScale: 0.86, margin: 56,
        caption: 'One way, whole vehicle, 1 to 4 guests', rows: card.airports,
      })}
    </Frame>
  )
}

/** A clock and how long the guide takes to read, above a guide's signature. */
function readTime(text: string): Block {
  const t = lines([text], { size: 23, weight: 500, color: C.mist, lineHeight: 1.2 })
  return {
    h: t.h,
    el: (
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <svg width={24} height={24} viewBox="0 0 24 24" style={{ marginRight: 10 }}>
          <circle cx="12" cy="12" r="9" fill="none" stroke={isHidden() ? 'transparent' : C.onDark} strokeWidth="2.2" />
          <path d="M12 7v5.2l3.4 2" fill="none" stroke={isHidden() ? 'transparent' : C.onDark} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t.el}
      </div>
    ),
  }
}

async function blog(card: BlogCard): Promise<ReactElement> {
  const photo = await photoCrop(card.photo, VISUAL, OG_HEIGHT)
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [], { maxLines: 4, max: 64 }), stack([readTime(card.readTime), gap(32), signature()]))}
      {photoBox(photo)}
    </Frame>
  )
}

function fares(card: FaresCard): ReactElement {
  const cols = { city: 206, ow: 110, rt: 112 }
  card.rows.forEach((r) => guard(`${r.city} ${r.code} ${r.drive}`, 500))
  const head = (label: string, w: number | null) => (
    <div key={label} style={{ display: 'flex', ...(w ? { width: w } : { flexGrow: 1 }), fontSize: 17, fontWeight: 700, color: ink(C.slate), letterSpacing: '0.04em' }}>{label}</div>
  )
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [], { maxLines: 4, max: 64 }), stack([readTime(card.readTime), gap(32), signature()]))}
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: VISUAL, height: OG_HEIGHT, padding: '0 40px', background: C.white }}>
        {lines([card.caption.toUpperCase()], { size: 15, weight: 700, color: C.slate, tracking: 0.12 }).el}
        <div style={{ display: 'flex', height: 16 }} />
        <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 10, borderBottom: `2px solid ${C.navy}` }}>
          {[head('From', cols.city), head('One way', cols.ow), head('Round trip', cols.rt), head('Drive', null)]}
        </div>
        {card.rows.map((r) => (
          <div key={r.code} style={{ display: 'flex', alignItems: 'center', height: 96, borderBottom: `1px solid ${C.rule}` }}>
            <div style={{ display: 'flex', flexDirection: 'column', width: cols.city }}>
              <div style={{ display: 'flex', fontSize: 25, fontWeight: 700, color: ink(C.ink), whiteSpace: 'nowrap' }}>{r.city}</div>
              <div style={{ display: 'flex', fontSize: 17, fontWeight: 700, color: ink(C.slate), letterSpacing: '0.08em' }}>{r.code}</div>
            </div>
            <div style={{ display: 'flex', width: cols.ow, fontSize: 34, fontWeight: 800, color: ink(C.navy), letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>{`${r.from ? 'from ' : ''}${usd(r.oneWay)}`}</div>
            <div style={{ display: 'flex', width: cols.rt, fontSize: 27, fontWeight: 700, color: ink(C.ink), whiteSpace: 'nowrap' }}>{usd(r.roundTrip)}</div>
            <div style={{ display: 'flex', flexGrow: 1, fontSize: 21, fontWeight: 500, color: ink(C.slate), whiteSpace: 'nowrap' }}>{r.drive}</div>
          </div>
        ))}
      </div>
    </Frame>
  )
}

async function explore(card: ExploreCard): Promise<ReactElement> {
  const photo = await photoCrop(card.photo, VISUAL, OG_HEIGHT)
  const bottom = stack([price(card.price, { text: card.second, color: C.onDark, weight: 500 }), gap(32), signature()])
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [gap(16), facts(card.facts, 3)]), bottom)}
      {photoBox(photo)}
    </Frame>
  )
}

async function gifts(card: GiftsCard): Promise<ReactElement> {
  const photo = await photoCrop(card.photo, VISUAL, OG_HEIGHT)
  const artW = 420
  const artH = Math.round(artW / 1.6)
  const art = await photoCrop(card.art, artW, artH)
  const logoH = 54
  return (
    <Frame>
      {panel((room) => words(room, card.kicker, card.title, [gap(16), facts(card.facts)]), stack([price(card.price, { text: card.second, color: C.mist, weight: 500 }), gap(32), signature()]))}
      <div style={{ display: 'flex', position: 'relative', width: VISUAL, height: OG_HEIGHT }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={photo} width={VISUAL} height={OG_HEIGHT} style={{ position: 'absolute', left: 0, top: 0 }} />
        <div
          style={{
            display: 'flex', position: 'absolute', left: (VISUAL - artW) / 2, top: (OG_HEIGHT - artH) / 2 + 16,
            width: artW, height: artH, borderRadius: 22, overflow: 'hidden', transform: 'rotate(-5deg)',
            boxShadow: '0 24px 60px rgba(0, 27, 61, 0.45), 0 6px 16px rgba(0, 27, 61, 0.3)',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={art} width={artW} height={artH} style={{ position: 'absolute', left: 0, top: 0 }} />
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: artW, height: artH, backgroundImage: 'linear-gradient(160deg, rgba(0,27,61,0.74) 0%, rgba(0,27,61,0.88) 100%)' }} />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'absolute', left: 0, top: 0, width: artW, height: artH, padding: '24px 28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
              <img src={logo()} width={Math.round(logoH * LOGO_RATIO)} height={logoH} />
              {lines(['GIFT CARD'], { size: 16, weight: 700, color: C.white, tracking: 0.14 }).el}
            </div>
            {lines([usd(card.sample)], { size: 66, weight: 800, color: C.white, tracking: -0.03, lineHeight: 1 }).el}
          </div>
        </div>
      </div>
    </Frame>
  )
}

async function home(card: HomeCard): Promise<ReactElement> {
  const panelW = 660
  const width = panelW - PAD * 2
  const photoW = OG_WIDTH - panelW
  const photo = await photoCrop(card.photo, photoW, OG_HEIGHT)
  const { before, flag, after } = card.headline
  ;[before, flag, after].forEach((t) => guard(t, 700))

  const priceCol = (label: string, p: Price): Block => {
    const l = lines([label.toUpperCase()], { size: 17, weight: 700, color: C.onDark, tracking: 0.12, lineHeight: 1.2 })
    const amountSize = 64
    const u = lines([p.unit], { size: 20, weight: 500, color: C.mist, lineHeight: 1.2 })
    const amountH = Math.round(amountSize * 0.95)
    const h = l.h + 6 + amountH + 4 + u.h
    return {
      h,
      el: (
        <div style={{ display: 'flex', flexDirection: 'column', marginRight: 44 }}>
          {l.el}
          <div style={{ display: 'flex', height: 6 }} />
          <div style={{ display: 'flex', alignItems: 'flex-end', height: amountH }}>
            {p.from && <div style={{ display: 'flex', fontSize: 22, fontWeight: 500, color: ink(C.mist), marginRight: 8, marginBottom: 7 }}>from</div>}
            <div style={{ display: 'flex', fontSize: amountSize, fontWeight: 800, color: ink(C.white), letterSpacing: '-0.03em', lineHeight: 0.95 }}>{usd(p.amount)}</div>
          </div>
          <div style={{ display: 'flex', height: 4 }} />
          {u.el}
        </div>
      ),
    }
  }
  const rides = priceCol('Airport rides', card.rides)
  const tours = priceCol('Private tours', card.tours)
  const prices: Block = { h: Math.max(rides.h, tours.h), el: <div style={{ display: 'flex' }}>{rides.el}{tours.el}</div> }
  const bottom = stack([prices, gap(32), signature(width)])

  const top = (room: (fixed: number) => number): Block => {
    const lede = fitText(card.lede, { width, maxLines: 2, min: 21, max: 24, weight: 500 })
    const ledeB = lines(lede.lines, { size: lede.size, weight: 500, color: C.mist, lineHeight: 1.35 })
    const fixed = 6 + 24 + 16 + ledeB.h
    // The headline in three lines as the home page sets it, as large as the room and the country's name allow.
    let size = 66
    const fits = (s: number) => Math.max(...[before, flag, after].map((t) => measure(t, { size: s, weight: 700, tracking: -0.03 }))) <= width && 3 * s * 1.02 <= room(fixed)
    while (size > 40 && !fits(size)) size -= 2
    if (!fits(size)) throw new Error('The home card headline does not fit')
    const headH = Math.round(3 * size * 1.02)
    const row = (t: string, extra: Record<string, string> = {}) => (
      <div style={{ display: 'flex', whiteSpace: 'nowrap', color: ink(C.white), ...extra }}>{t}</div>
    )
    return stack([
      speedLines(),
      gap(24),
      {
        h: headH,
        el: (
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: size, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.02 }}>
            {row(before)}
            {/* The country in the flag's colours, lifted for navy (app/globals.css .flag-text): each stop clears 4.5:1 on it. */}
            {isHidden()
              ? row(flag)
              : row(flag, {
                  backgroundImage: 'linear-gradient(100deg, #7DB0FF 0%, #9CC3FF 30%, #FFFFFF 52%, #FF8A94 76%, #FF6B78 100%)',
                  backgroundClip: 'text',
                  color: 'transparent',
                })}
            {row(after)}
          </div>
        ),
      },
      gap(16),
      ledeB,
    ])
  }
  return (
    <Frame>
      {panel(top, bottom, panelW)}
      {photoBox(photo, photoW)}
    </Frame>
  )
}

/** The card as the element next/og draws. */
export async function cardElement(card: OgCard): Promise<ReactElement> {
  switch (card.kind) {
    case 'tour': return tour(card)
    case 'area':
    case 'hotel': return ride(card)
    case 'transfers': return transfers(card)
    case 'blog': return blog(card)
    case 'fares': return fares(card)
    case 'explore': return explore(card)
    case 'gifts': return gifts(card)
    case 'home': return home(card)
  }
}

/**
 * The card's PNG: drawn, then reduced to an indexed palette (see the header), with the photos softened only as far as
 * the budget needs (SOFTEN_STEPS). Throws when even the most softening leaves it over MAX_CARD_BYTES.
 */
export async function renderCardDetailed(card: OgCard, opts: RenderOptions = {}): Promise<{ png: Buffer; soften: number }> {
  for (const step of opts.soften != null ? [opts.soften] : SOFTEN_STEPS) {
    const out = await drawing.run({ hidden: !!opts.hideText, soften: step }, async () => {
      const element = await cardElement(card)
      const raw = Buffer.from(await new ImageResponse(element, { width: OG_WIDTH, height: OG_HEIGHT, fonts: ogFonts() }).arrayBuffer())
      if (opts.raw) return raw
      return sharp(raw).png({ palette: true, colours: 256, quality: 100, dither: 1, effort: 10, compressionLevel: 9 }).toBuffer()
    })
    if (opts.raw || out.length <= MAX_CARD_BYTES || opts.soften != null) return { png: out, soften: step }
  }
  throw new Error(`The share card /og/${card.segments.join('/')} stays over ${MAX_CARD_BYTES} bytes`)
}

export async function renderCard(card: OgCard, opts: RenderOptions = {}): Promise<Buffer> {
  return (await renderCardDetailed(card, opts)).png
}

/** The card as a route's response: a PNG, cached for a year (its address changes with what it shows: lib/og/card-data). */
export async function cardResponse(card: OgCard): Promise<Response> {
  const body = await renderCard(card)
  return new Response(new Uint8Array(body), {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' },
  })
}
