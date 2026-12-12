import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { experiences, getSlug, tourOperatorCost, tourPrice, zonesSold, mobileVideo, mobileHevcVideo, videoPoster, cardVideo, type TourPricing } from '@/lib/experiences'
import { cardOf, kindOf } from '@/lib/tour-rates'
import { ZONES, DESTINATIONS } from '@/lib/airport-transfers'
import { AIRPORT_CODES } from '@/lib/airports'
import { TOUR_ZONES, TOUR_ZONE_OF_AREA } from '@/lib/tour-zones'
import { FILM_SETTLE_S } from '@/lib/reel-film'
import plan from '../../docs/partners/lasanc-catalogue-plan.json'
import copy from '../../docs/partners/lasanc-catalogue-copy.json'
import site from '../../docs/partners/lasanc-site.json'
import areas from '../../docs/partners/dr-transfer-areas.json'
import hotels from '../../docs/partners/dr-hotels.json'
import partnerMedia from '../../lib/partner-media.json'
import partnerStatus from '../../lib/partner-status.json'
import stockMedia from '../../lib/stock-media.json'
import instagram from '../../docs/partners/lasanc-instagram.json'

/**
 * The catalogue and the ride card agree with our partner's own site (Lasanc Transfers Tours, read Dec 10 2026,
 * docs/partners/lasanc-site.json), the way MAPL Tours Jamaica's agree with Collin's sheet.
 *
 * Every tour Lasanc sells is on the site, in the one region it picks up from, at Lasanc's public price (its sale
 * price where it shows one), in the shape Lasanc prices it: per person, per ATV for one rider (a price per person),
 * or per buggy and per couple (one price for two). Every ride zone carries Lasanc's one fare per vehicle from its
 * airport. Those prices stand in for Lasanc's net rates (lib/partner-status.json; a deploy is refused until they
 * arrive). When the rates come, change docs/partners/lasanc-catalogue-plan.json and dr-transfer-areas.json, run
 * scripts/build-tour-catalogue.mts and scripts/build-ride-card.mts, and change this test with them.
 */

type Product = (typeof site.products)[number]
const product = (id: string): Product => {
  const p = site.products.find((x) => x.productId === id)
  if (!p) throw new Error(`no Lasanc product ${id}`)
  return p
}
const tours = site.products.filter((p) => p.category !== 'transfers')
const transfers = site.products.filter((p) => p.category === 'transfers')
/** Lasanc's price today: the sale price where it shows one, else the price. */
const publicPrice = (p: Product) => p.offerUsd ?? p.priceUsd!

/** How Lasanc prices a tour, from its unit and its capacity line. */
function lasancShape(p: Product): { mode: 'per_person' } | { mode: 'group'; tierMax: number } {
  if (p.priceUnit === 'person') return { mode: 'per_person' }
  // "Per ATV", one rider: every guest rides their own, so it is a price per person.
  if (p.priceUnit === 'vehicle' && /\b1 rider\b/i.test(p.capacity ?? '')) return { mode: 'per_person' }
  // "Per buggy" for two people, and "Per Couple": one price covers two.
  if (p.priceUnit === 'vehicle' && /\b2 people\b/i.test(p.capacity ?? '')) return { mode: 'group', tierMax: 2 }
  if (p.priceUnit === 'group' && /couple/i.test(p.unitLabel ?? '')) return { mode: 'group', tierMax: 2 }
  throw new Error(`no pricing shape for ${p.name} (${p.priceUnit}, ${p.capacity})`)
}

/** Lasanc's duration, rounded up to the hour the way the catalogue states it: "4 or 5 hours" is 5. */
const hoursOf = (d: string) => Math.max(...Array.from(d.matchAll(/\d+/g)).map((m) => Number(m[0])))

const media = partnerMedia as { files: Array<{ file: string; tourPlanId?: number; source: string; width: number; height: number; owner: string; licence: string }> }
const ZONE = 'puerto_plata' as const
/**
 * A photo is a tour's own when it is on the tour's Lasanc page, or (since Dec 10 2026, the owner: "use even his social
 * media for images") a post on Lasanc's own Instagram recorded for that tour in docs/partners/lasanc-instagram.json.
 */
const IG_POST = /^https:\/\/www\.instagram\.com\/lasanc_transfer_tours\/p\/[A-Za-z0-9_-]+\/(\?img_index=\d+)?$/ // one photo of a post of several: ?img_index
const ownPhoto = (tourId: number, productId: string, source: string) =>
  product(productId).images.includes(source) || (IG_POST.test(source) && instagram.posts.some((x) => x.url === source && x.tour === tourId))
/**
 * Footage is a tour's own when it is a stretch of a reel on Lasanc's own Instagram, recorded for that tour in
 * docs/partners/lasanc-instagram.json `reels` (Dec 11 2026, the owner: "cut them and optimize them so they do not show any
 * logo or people"), and only a stretch recorded there as used, inside the reel.
 */
const IG_REEL = /^https:\/\/www\.instagram\.com\/lasanc_transfer_tours\/reel\/[A-Za-z0-9_-]+\/$/
type Stretch = { from: number; to: number }
type ReelUse = Stretch & { tour: number; files: string[]; shows: string }
const ownReel = (tourId: number, url: string, stretches: Stretch[]) => {
  const reel = instagram.reels.find((x) => x.url === url)
  const use = (reel?.uses as ReelUse[] | undefined)?.find((u) => u.tour === tourId)
  if (!IG_REEL.test(url) || !reel || !use) return false
  return JSON.stringify(stretches) === JSON.stringify([{ from: use.from, to: use.to }]) && use.from >= 0 && use.from < use.to && use.to <= reel.seconds
}
/**
 * Footage is also a tour's own when it is a stretch of one of Lasanc's own YouTube films, recorded in
 * docs/partners/lasanc-catalogue-plan.json `films` as cut for that tour (`cutFor`; Dec 11 2026, the owner: "yes download
 * them", then "do these yourselves"), and only that stretch, inside the film.
 */
const YT_FILM = /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/
type Played = { tour: number; from: number; to: number; why: string; until: string }
type Cut = Stretch & { tour: number; files: string[]; shows: string; downloaded: string; why: string }
type Film = { title?: string; lengthS: number; maxHeight: number; contents: string; playedBy?: Played; cutFor?: Cut }
const films = plan.films as { channel: { name: string; channelId: string }; list: Record<string, Film> }
const ownFilm = (tourId: number, url: string, stretches: Stretch[]) => {
  const id = YT_FILM.exec(url)?.[1]
  const film = id ? films.list[id] : undefined
  const cut = film?.cutFor
  if (!film || !cut || cut.tour !== tourId) return false
  return JSON.stringify(stretches) === JSON.stringify([{ from: cut.from, to: cut.to }]) && cut.from >= 0 && cut.from < cut.to && cut.to <= film.lengthS
}

describe('every tour is the Lasanc tour it says it is', () => {
  it('13 tours, ids 101 to 113, one for each of Lasanc\'s tours and none left out', () => {
    expect(tours).toHaveLength(13)
    expect(experiences.map((e) => e.id)).toEqual(Array.from({ length: 13 }, (_, i) => 101 + i))
    expect(plan.tours.map((t) => t.id)).toEqual(experiences.map((e) => e.id))
    expect(new Set(plan.tours.map((t) => t.productId)).size).toBe(13)
    for (const p of tours) expect(plan.tours.some((t) => t.productId === p.productId), p.name).toBe(true)
    for (const t of plan.tours) {
      expect(t.url).toBe(`https://lasanc.com.do/activity/${t.productId}`)
      expect(product(t.productId).url).toBe(t.url)
      expect(copy.tours.find((c) => c.id === t.id)?.url, `copy for ${t.id}`).toBe(t.url)
    }
  })

  it("priced as Lasanc prices it, at Lasanc's public price, in the one region it picks up from", () => {
    expect(TOUR_ZONES).toEqual([ZONE])
    for (const t of plan.tours) {
      const e = experiences.find((x) => x.id === t.id)!
      const p = product(t.productId)
      const shape = lasancShape(p)
      const rate = publicPrice(p)
      expect(t.rateUsd, e.title).toBe(rate)
      expect(zonesSold(e.pricing), e.title).toEqual([ZONE])
      expect(e.pricing.zoneRates?.[ZONE], e.title).toBe(rate)
      expect(e.pricing.mode, e.title).toBe(shape.mode)
      if (shape.mode === 'per_person') {
        expect(kindOf(cardOf(e)), e.title).toBe('area_person')
        for (const n of [1, 2, 5, 12]) expect(tourOperatorCost(e.pricing, n, ZONE), `${e.title} for ${n}`).toBe(rate * n)
      } else {
        expect(kindOf(cardOf(e)), e.title).toBe('area')
        expect(e.pricing.tierMax, e.title).toBe(shape.tierMax)
        // One price for one or two; each guest after that adds half of it (a sample rule until Lasanc says).
        expect(e.pricing.extraPerPerson, e.title).toBe(rate / 2)
        expect(tourOperatorCost(e.pricing, 1, ZONE)).toBe(rate)
        expect(tourOperatorCost(e.pricing, 2, ZONE)).toBe(rate)
        expect(tourOperatorCost(e.pricing, 3, ZONE)).toBe(rate * 1.5)
        expect(tourOperatorCost(e.pricing, 4, ZONE)).toBe(rate * 2)
      }
    }
  })

  it("the guest's price is the site's rule on top: 15% after card fees, a party never more than its size times one guest", () => {
    for (const e of experiences) {
      const rate = e.pricing.zoneRates![ZONE]!
      expect(tourPrice(e.pricing, 1, ZONE), e.title).toBe(Math.ceil((rate * 1.15 + 0.3) / (1 - 0.037)))
      for (let n = 2; n <= 12; n++) expect(tourPrice(e.pricing, n, ZONE)).toBeLessThanOrEqual(tourPrice(e.pricing, 1, ZONE) * n)
      expect(e.price, e.title).toBe(tourPrice(e.pricing, 1))
    }
  })

  it("the duration is Lasanc's, rounded up to the hour, and two-or-more tours say so", () => {
    for (const t of plan.tours) {
      const e = experiences.find((x) => x.id === t.id)!
      const p = product(t.productId)
      expect(e.duration, e.title).toBe(`${hoursOf(p.duration!)} hrs`)
      const twoOrMore = /\b(two|2)\b[^.]*\bor more\b/i.test(p.capacity ?? '')
      expect(e.minGuests ?? 1, `${e.title}: "${p.capacity}"`).toBe(twoOrMore ? 2 : 1)
    }
  })

  it('titles and addresses are unique and plain', () => {
    const slugs = experiences.map(getSlug)
    expect(new Set(slugs).size).toBe(experiences.length)
    expect(new Set(experiences.map((e) => e.title)).size).toBe(experiences.length)
    for (const s of slugs) expect(s, s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('the copy never names the operator, never uses a dash as punctuation, and calls no tour shared', () => {
    for (const e of experiences) {
      const words = [e.title, e.description, e.about ?? '', ...e.tags, ...(e.highlights ?? []), ...(e.included ?? []), ...(e.additionalInfo ?? []), e.fromHotel ?? '', e.ages ?? '', e.fitness ?? ''].join(' ')
      expect(words, e.title).not.toMatch(/\b(lasanc|runners)\b/i)
      expect(words, e.title).not.toMatch(/[—–]/)
      expect(words, e.title).not.toMatch(/\bshared\b|other guests/i)
      // Every tour picks up at hotels, the airport and both cruise terminals, and says so.
      expect(e.fromHotel, e.title).toMatch(/Amber Cove and Taino Bay cruise terminals/)
      expect(e.additionalInfo?.join(' '), e.title).toMatch(/all-aboard/)
    }
  })

  it('the questions for Lasanc are not answered by the copy: no claim that the park entry, the buffet or the cable car ticket on its own tour is included', () => {
    const damajagua = experiences.find((e) => e.id === 104)!
    expect([...(damajagua.included ?? [])].join(' ')).not.toMatch(/entry|buffet/i)
    const cable = experiences.find((e) => e.id === 109)!
    expect([...(cable.included ?? [])].join(' ')).not.toMatch(/cable car|ticket/i)
  })
})

describe("each tour's picture is Lasanc's own, chosen for it, or a licensed stock photo the plan names", () => {
  it('listed as this tour\'s, on disk, from this tour\'s Lasanc page, and no banner or collage', () => {
    const listed = new Map(media.files.map((f) => [f.file, f]))
    for (const t of plan.tours) {
      const e = experiences.find((x) => x.id === t.id)!
      // Since Dec 12 2026 four tours open on a licensed Adobe Stock photo (`photoStock`: the owner asked for new
      // pictures and turned down Lasanc's own; public/media/partners/adobe-stock, granted).
      const stock = (t as { photoStock?: { adobeStock: number; why: string } }).photoStock
      expect(e.image, e.title).toBe(stock ? `/media/partners/adobe-stock/${t.photo}` : `/media/partners/lasanc/${t.folder}/${t.photo}`)
      const m = listed.get(e.image)! as (typeof media.files)[number] & { adobeStock?: number; owner?: string; licence?: string }
      if (stock) {
        expect(stock.why, e.title).toBeTruthy()
        expect([m.adobeStock, m.owner, m.licence, m.tourPlanId], e.title).toEqual([stock.adobeStock, 'Adobe Stock', 'granted', t.id])
        expect(existsSync(join('public', e.image)), e.image).toBe(true)
        expect(t.photoPosition, e.title).toMatch(/^(100|[1-9]?\d)% (100|[1-9]?\d)%$/)
        continue
      }
      expect(m?.tourPlanId, `${e.title}: ${e.image}`).toBe(t.id)
      expect(existsSync(join('public', e.image)), e.image).toBe(true)
      // Its source is one of the photos on the tour's own Lasanc page, or a post of Lasanc's own Instagram recorded for it,
      // or (`photoFromPage`, with a reason) a photo on the Lasanc page of an activity the tour includes: since Dec 11 2026
      // 112's ATV ride, whose own page shows only riders with their faces covered, opens on a photo from ATV Single's.
      const from = (t as { photoFromPage?: { productId: string; why: string } }).photoFromPage
      if (from) expect(from.why, e.title).toBeTruthy()
      expect(ownPhoto(t.id, t.productId, m.source) || (!!from && ownPhoto(t.id, from.productId, m.source)), `${e.title}: ${m.source}`).toBe(true)
      // At 1.95:1 or squarer a phone's portrait reel keeps at least 30% of the width; Lasanc's 1536x1024 covers
      // are designed collages (two photos side by side, one with a photo of the airport), never a tour's picture.
      expect(m.width / m.height, `${e.title}: ${e.image} is a banner`).toBeLessThanOrEqual(1.95)
      expect(`${m.width}x${m.height}`, `${e.title}: ${e.image} is a collage`).not.toBe('1536x1024')
      expect(t.photoPosition, e.title).toMatch(/^(100|[1-9]?\d)% (100|[1-9]?\d)%$/)
      expect(e.imagePosition, e.title).toBe(t.photoPosition === '50% 50%' ? undefined : t.photoPosition)
    }
  })

  it("every Instagram photo we use is a post of Lasanc's own account, recorded with the tour it shows, and listed for that tour", () => {
    expect(instagram.account).toBe('https://www.instagram.com/lasanc_transfer_tours/')
    for (const post of instagram.posts) {
      expect(post.url, post.file).toMatch(IG_POST)
      const m = media.files.find((f) => f.file === post.file)
      expect(m?.source, post.url).toBe(post.url)
      expect(m?.tourPlanId, post.url).toBe(post.tour)
      expect(existsSync(join('public', post.file)), post.file).toBe(true)
      expect(post.file, post.url).toContain('/ig-' + post.url.split('/p/')[1].split('/')[0])
    }
  })

  it('no two tours open on the same photograph', () => {
    const sources = plan.tours.map((t) => media.files.find((f) => f.file === experiences.find((e) => e.id === t.id)!.image)!.source)
    expect(new Set(sources).size).toBe(sources.length)
  })

  it('every Lasanc file in public is listed with its source and is pending until Lasanc agrees in writing, and every listed file is there', () => {
    const dir = join('public', 'media', 'partners', 'lasanc')
    const onDisk: string[] = []
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n)
        if (statSync(p).isDirectory()) walk(p)
        else if (!n.startsWith('.')) onDisk.push('/' + p.split('/').slice(1).join('/'))
      }
    }
    walk(dir)
    const listed = media.files.filter((f) => f.file.startsWith('/media/partners/lasanc/'))
    for (const f of onDisk) expect(listed.some((m) => m.file === f), `${f} is not in lib/partner-media.json`).toBe(true)
    for (const m of listed) {
      expect(existsSync(join('public', m.file)), m.file).toBe(true)
      expect(m.owner, m.file).toBe('Lasanc Transfers Tours')
      expect(['pending', 'granted'], m.file).toContain(m.licence)
    }
  })
})

describe("Lasanc's YouTube films: none embedded since Dec 11 2026; each on record with the stretch it played or the stretch cut for one tour", () => {
  // docs/partners/lasanc-catalogue-plan.json `films` (Dec 10 2026): read from each film's public watch page. On Dec 11 2026
  // the owner answered "Yes" to taking them off (they show Lasanc's guests and carry its logo, and YouTube's player takes
  // 5 to 6 s to show them); the reels play the tours' own clips. That evening ("yes download them", then "do these
  // yourselves") seven tours' clips were cut from stretches of these films, self-hosted. The film code (lib/reel-film)
  // stays for a film Lasanc licenses later; tests/unit/reel-media.spec.ts holds how a film would play.
  const pm = (partnerMedia as { files: Array<{ file: string; shortOf?: number; sources?: Array<{ youtubeFilm?: string; stretches?: Stretch[]; shot?: string }> }> }).files

  it('no tour embeds a film, and each film recorded keeps the stretch it played or was cut for, inside the film', () => {
    expect(films.channel).toEqual({ name: 'Lasanc Tranfers Tours (Alfredo Sanchez)', channelId: 'UCGea6gYAy3KaLZT-m8Xyi1g', url: 'https://www.youtube.com/channel/UCGea6gYAy3KaLZT-m8Xyi1g' })
    expect(experiences.filter((e) => e.youtubeId).map((e) => e.id)).toEqual([])
    for (const e of experiences) expect([e.youtubeStart, e.youtubeEnd], e.title).toEqual([undefined, undefined])
    expect(Object.keys(films.list).sort()).toEqual(['-CVUyyUbGDk', '5MU4_v1AtfM', '8pCgbqaWvzM', 'ASr--u_e8S8', 'Xv65ouC9tCg', 'hLWZe0vC3Eo', 'i0ysudmhmOI', 'zJJ8SpzgMlI'])
    // The zip line film is served at 720p at most, so it was never used.
    expect(Object.keys(films.list)).not.toContain('4RMNaSTQrro')
    for (const [id, f] of Object.entries(films.list)) {
      // A reel crops the middle third of a landscape film to fill a phone: below 1080p it shows soft.
      expect(f.maxHeight, id).toBeGreaterThanOrEqual(1080)
      expect(f.contents, id).toBeTruthy()
      expect(f.playedBy ?? f.cutFor, id).toBeDefined()
      const p = f.playedBy
      if (!p) continue
      expect([p.tour, p.until], id).toEqual([{ zJJ8SpzgMlI: 104, hLWZe0vC3Eo: 105 }[id], '2026-12-11'])
      expect(Number.isInteger(p.from) && Number.isInteger(p.to) && p.from >= 0 && p.to <= f.lengthS, id).toBe(true)
      // The photo covered the first FILM_SETTLE_S seconds of each pass; at least 20 s of film was seen.
      expect(p.to - p.from - FILM_SETTLE_S, id).toBeGreaterThanOrEqual(20)
      expect(p.why, id).toBeTruthy()
    }
    // The two films the reels embedded until Dec 11 2026.
    expect(Object.keys(films.list).filter((id) => films.list[id].playedBy).sort()).toEqual(['hLWZe0vC3Eo', 'zJJ8SpzgMlI'])
  })

  it('each film cut for a clip serves one tour, from its 2160p stream, its stretch in the four files recorded for that tour', () => {
    const cut = Object.keys(films.list).filter((id) => films.list[id].cutFor)
    expect(cut.map((id) => films.list[id].cutFor!.tour).sort((a, b) => a - b)).toEqual([102, 105, 107, 109, 111, 112, 113])
    for (const id of cut) {
      const f = films.list[id]
      const c = f.cutFor!
      // Downloaded at the film's full 2160p: a phone's window is a third of the width, so a softer stream shows.
      expect(f.maxHeight, id).toBe(2160)
      expect(c.from >= 0 && c.from < c.to && c.to <= f.lengthS, id).toBe(true)
      expect([c.shows, c.downloaded, c.why].every((x) => typeof x === 'string' && x.length > 0), id).toBe(true)
      const e = experiences.find((x) => x.id === c.tour)!
      expect(c.files, id).toEqual([mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)])
      for (const file of c.files) {
        const m = pm.find((x) => x.file === file)
        expect(m?.shortOf, file).toBe(c.tour)
        expect(m?.sources?.map((s) => [s.youtubeFilm, s.stretches]), file).toEqual([[`https://www.youtube.com/watch?v=${id}`, [{ from: c.from, to: c.to }]]])
        expect(m?.sources?.[0].shot, file).toBeTruthy()
      }
    }
  })
})

describe("each tour's reel clip is one take of real footage, as MAPL Tours Jamaica's are", () => {
  // Dec 11 2026 (owner: "I do not like the moving images on the reels, make them like the jamaica site"): no reel plays
  // moving photos. A tour's clip is one continuous take of real footage: Lasanc's own (these files, held by the deploy
  // guard until Lasanc agrees), from its Instagram reels (101 its dancer, 104 a slide at Damajagua) or from stretches of
  // its YouTube films (102 the fortress, 105 a buggy into a river, 107 the cathedral, 109 the summit, 111, 112 and 113
  // at Damajagua), or Pixabay's films of Puerto Plata (106, 110; public/media/video, tests/unit/stock-media.spec.ts). The
  // monkey park (108) combines two takes of squirrel monkeys (Adobe Stock, then Wander World Journeys' own footage). The
  // ATV (103) plays a rider's own Short from the seat of an ATV in Puerto Plata (Blue Collar Traveler, since Dec 12 2026).
  type Short = { file: string; shortOf?: number; owner: string; licence: string; sources?: Array<{ lasancImage?: string; instagramPost?: string; instagramReel?: string; youtubeFilm?: string; stretches?: Stretch[]; pixabayId?: number }> }
  const files = (partnerMedia as { files: Short[] }).files
  const shorted = experiences.filter((e) => e.video.startsWith('/media/partners/lasanc/shorts/'))

  it("nine tours play Lasanc's own footage: four files each on disk, listed for the tour and granted", () => {
    expect(shorted.map((e) => e.id).sort((a, b) => a - b)).toEqual([101, 102, 104, 105, 107, 109, 111, 112, 113])
    for (const e of shorted) {
      const t = plan.tours.find((x) => x.id === e.id)!
      for (const f of [mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)]) {
        expect(existsSync(join('public', f)), f).toBe(true)
        const m = files.find((x) => x.file === f)
        expect(m?.shortOf, f).toBe(e.id)
        expect(m?.owner, f).toBe('Lasanc Transfers Tours')
        // Pending until the owner recorded every partner file's permission on Dec 12 2026 (lib/partner-media.json grantedOn, grantedBy).
        expect(m?.licence, f).toBe('granted')
        // One take of one of Lasanc's own reels or films of the tour, never a photo.
        expect(m?.sources, f).toHaveLength(1)
        const src = m!.sources![0]
        expect([src.lasancImage, src.instagramPost, src.pixabayId], f).toEqual([undefined, undefined, undefined])
        if (src.instagramReel) expect(ownReel(t.id, src.instagramReel, src.stretches ?? []), `${f}: ${src.instagramReel}`).toBe(true)
        else expect(ownFilm(t.id, src.youtubeFilm ?? '', src.stretches ?? []), `${f}: ${src.youtubeFilm}`).toBe(true)
      }
    }
    // The reels serve the two tours they were saved for; the films the other seven.
    const reeled = shorted.filter((e) => files.find((x) => x.file === mobileVideo(e.video))?.sources?.[0].instagramReel).map((e) => e.id)
    expect(reeled.sort((a, b) => a - b)).toEqual([101, 104])
  })

  it('no clip takes a retired file name: media is served immutable, so a reused name stays old where it was seen', () => {
    // next.config.mjs serves /media for a year, immutable: a browser that once fetched a file never asks again. On Dec 11
    // 2026 four clips replaced under their old names kept playing the old moving photos in the owner's browser. A changed
    // clip takes a new name; these names held earlier clips and never return.
    const RETIRED = ['city-tour-with-lunch', 'damajagua-falls', 'damajagua-atv', 'damajagua-city-tour', 'city-tour-cable-car', 'city-tour',
      'city-tour-atv', 'atv-trail-ride', 'buggy-ride', 'city-tour-zip-line', 'monkey-park', 'cable-car', 'damajagua-zip-line',
      'damajagua-splash', 'damajagua-slide-in', 'malecon-promenade']
    for (const e of experiences.filter((x) => x.video)) {
      expect(RETIRED, e.title).not.toContain(e.video.split('/').pop()!.replace(/\.mp4$/, ''))
    }
  })

  it('no source video plays in two tours', () => {
    // Owner, Dec 11 2026: "never reuse video". A reel of Lasanc's serves one tour, and so does a Pixabay film (the home
    // hero's montage aside, whose seconds no tour shares: tests/unit/stock-media.spec.ts).
    for (const r of instagram.reels) expect((r.uses as ReelUse[]).length, r.url).toBeLessThanOrEqual(1)
    const films = new Map<number, Set<number>>()
    for (const f of (stockMedia.files as Array<{ tourPlanId?: number; shots: Array<{ pixabayId: number }> }>)) {
      if (!f.tourPlanId) continue
      for (const sh of f.shots) films.set(sh.pixabayId, (films.get(sh.pixabayId) ?? new Set()).add(f.tourPlanId))
    }
    films.forEach((tours, id) => expect(tours.size, `Pixabay ${id}: tours ${Array.from(tours).join(', ')}`).toBe(1))
    // A film of Lasanc's serves one tour too: no two tours' files name the same film.
    const byFilm = new Map<string, Set<number>>()
    for (const f of files) for (const s of f.sources ?? []) if (s.youtubeFilm && f.shortOf) byFilm.set(s.youtubeFilm, (byFilm.get(s.youtubeFilm) ?? new Set()).add(f.shortOf))
    expect(byFilm.size).toBe(7)
    byFilm.forEach((tours, url) => expect(tours.size, `${url}: tours ${Array.from(tours).join(', ')}`).toBe(1))
  })

  it('every other tour plays Pixabay footage of its route or nothing, and no file of a short made of photos is left', () => {
    const stockTours = experiences.filter((e) => e.video.startsWith('/media/video/')).map((e) => e.id).sort((a, b) => a - b)
    expect(stockTours).toEqual([106, 110])
    // Every tour plays real footage since Dec 12 2026, when the ATV (103) got its own.
    const still = experiences.filter((e) => !e.video).map((e) => e.id).sort((a, b) => a - b)
    expect(still).toEqual([])
    for (const f of files.filter((x) => x.shortOf && x.shortOf !== 108 && x.shortOf !== 103)) expect(shorted.map((e) => e.id), f.file).toContain(f.shortOf)
    const onDisk = readdirSync(join('public', 'media', 'partners', 'lasanc', 'shorts', 'm')).filter((n) => !n.startsWith('.'))
    expect(onDisk.length).toBe(shorted.length * 3)
  })

  it("the monkey park's reel: Adobe Stock's squirrel monkey, then Wander World Journeys' own two monkeys, held by the guard", () => {
    // Owner, Dec 11 2026: "can you combine the monkey clips?", then "I give you the okay". The couple's other monkey
    // shots are stock inserts, not theirs to grant: only their own seconds are used. Pending until their written
    // permission is filed (the Adobe take is licensed).
    type Src = { adobeStock?: number; youtubeVideo?: string; youtubeFilm?: string; stretches?: Stretch[] }
    const e = experiences.find((x) => x.id === 108)!
    expect(e.video).toBe('/media/partners/wander-world-journeys/shorts/monkey-branch.mp4')
    for (const f of [mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)]) {
      expect(existsSync(join('public', f)), f).toBe(true)
      const m = files.find((x) => x.file === f) as unknown as { shortOf?: number; licence: string; sources: Src[] } | undefined
      expect(m?.shortOf, f).toBe(108)
      expect(m?.licence, f).toBe('granted')
      expect(m!.sources.map((s) => s.adobeStock ?? s.youtubeVideo), f).toEqual([521354056, 'Snyx57Wv2fk'])
      // Never one of Lasanc's films, so it takes nothing from the seven tours that play them.
      expect(m!.sources.every((s) => !s.youtubeFilm), f).toBe(true)
      expect(m!.sources[1].stretches, f).toEqual([{ from: 99.95, to: 101.45 }])
    }
    // No other tour plays either source.
    const others = files.filter((x) => x.shortOf && x.shortOf !== 108) as unknown as Array<{ file: string; sources?: Src[] }>
    for (const f of others) for (const s of f.sources ?? []) {
      expect(s.adobeStock, f.file).not.toBe(521354056)
      expect(s.youtubeVideo, f.file).not.toBe('Snyx57Wv2fk')
    }
  })

  it("the ATV's reel: a rider's own Short from the seat of an ATV in Puerto Plata, one take, held by the guard", () => {
    // Owner, Dec 12 2026: "We still need a video for this", then "Use this video, we have permission" (Blue Collar
    // Traveler's YouTube Short MKpMgj1VpLQ). Pending until their written permission is filed. One take, no second of it
    // in any other tour.
    type Src = { youtubeVideo?: string; youtubeFilm?: string; stretches?: Stretch[] }
    const e = experiences.find((x) => x.id === 103)!
    expect(e.video).toBe('/media/partners/blue-collar-traveler/shorts/atv-ride-puerto-plata.mp4')
    for (const f of [mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)]) {
      expect(existsSync(join('public', f)), f).toBe(true)
      const m = files.find((x) => x.file === f) as unknown as { shortOf?: number; owner: string; licence: string; sources: Src[] } | undefined
      expect([m?.shortOf, m?.owner, m?.licence], f).toEqual([103, 'Blue Collar Traveler (YouTube)', 'granted'])
      expect(m!.sources.map((s) => s.youtubeVideo), f).toEqual(['MKpMgj1VpLQ'])
      expect(m!.sources[0].stretches, f).toEqual([{ from: 23.2, to: 29.2 }])
      expect(m!.sources.every((s) => !s.youtubeFilm), f).toBe(true)
    }
    const others = files.filter((x) => x.shortOf && x.shortOf !== 103) as unknown as Array<{ file: string; sources?: Src[] }>
    for (const f of others) for (const s of f.sources ?? []) expect(s.youtubeVideo, f.file).not.toBe('MKpMgj1VpLQ')
  })

  it("every stretch of a reel plays in one tour's short only, in the files recorded for it, and no second plays twice", () => {
    // The owner saved two of Lasanc's reels on Dec 11 2026 ("cut them and optimize them so they do not show any logo or
    // people", then "Yes" to guests in Lasanc's own videos): each use is one tour's stretch, with no logo in frame, and
    // two uses never share a second, so no two tours play the same moment.
    for (const r of instagram.reels) {
      expect(r.url).toMatch(IG_REEL)
      const uses = r.uses as ReelUse[]
      expect(r.why, r.url).toBeTruthy()
      const sorted = [...uses].sort((a, b) => a.from - b.from)
      for (let i = 1; i < sorted.length; i++) expect(sorted[i].from, `${r.url}: tours ${sorted[i - 1].tour} and ${sorted[i].tour}`).toBeGreaterThanOrEqual(sorted[i - 1].to)
      expect(new Set(uses.map((u) => u.tour)).size, r.url).toBe(uses.length)
      for (const u of uses) {
        expect(u.from >= 0 && u.from < u.to && u.to <= r.seconds, `${r.url} ${u.tour}`).toBe(true)
        expect(u.shows, `${r.url} ${u.tour}`).toBeTruthy()
        const e = experiences.find((x) => x.id === u.tour)!
        expect(u.files, `${r.url} ${u.tour}`).toEqual([mobileVideo(e.video), mobileHevcVideo(e.video), videoPoster(e.video), cardVideo(e.video)])
        for (const f of u.files) {
          const m = files.find((x) => x.file === f)
          expect(m?.shortOf, f).toBe(u.tour)
          expect(existsSync(join('public', f)), f).toBe(true)
          expect((m!.sources ?? []).find((x) => x.instagramReel === r.url)?.stretches, f).toEqual([{ from: u.from, to: u.to }])
        }
      }
    }
  })
})

describe("the ride card is Lasanc's", () => {
  /** Lasanc's fare per vehicle from each airport, from its four airport-transfer products. */
  const FARE: Record<string, number> = Object.fromEntries(transfers.map((p) => [/\(([A-Z]{3})\)/.exec(p.name)![1], publicPrice(p)]))

  it("four airports, Lasanc's, each with the fare Lasanc publishes", () => {
    expect(Object.keys(FARE).sort()).toEqual(['POP', 'PUJ', 'SDQ', 'STI'])
    expect([...AIRPORT_CODES].sort()).toEqual(['POP', 'PUJ', 'SDQ', 'STI'])
    for (const a of areas.airports) expect(a.fareUsd, a.code).toBe(FARE[a.code])
    for (const z of Object.values(ZONES)) expect(z.baseRate, z.code).toBe(FARE[z.airport])
    for (const d of DESTINATIONS) expect(d.baseRate, d.id).toBe(FARE[d.airport])
  })

  it("the areas are Lasanc's zones, each sold from all four airports with Puerto Plata's as home, and each in the tour region", () => {
    const zoneNames = site.transfers.zones.map((z) => z.zone)
    for (const a of areas.areas) {
      expect(a.home, a.key).toBe('POP')
      expect([...a.soldFrom].sort(), a.key).toEqual(['POP', 'PUJ', 'SDQ', 'STI'])
      for (const n of a.lasancZones) expect(zoneNames, `${a.key}: ${n}`).toContain(n)
      expect(TOUR_ZONE_OF_AREA[a.key], a.key).toBe(ZONE)
      for (const code of a.soldFrom) expect(ZONES[`${code}:${a.key}`], `${code}:${a.key}`).toBeDefined()
    }
    // Every zone of Lasanc's that is not an airport or the cruise piers is one of our areas.
    const covered = new Set(areas.areas.flatMap((a) => a.lasancZones))
    for (const z of site.transfers.zones) {
      if (/Airport|Cruise Ports/.test(z.zone)) continue
      expect(covered.has(z.zone), z.zone).toBe(true)
    }
  })

  it('every hotel Lasanc names is on the card, in the area of the zone it lists it in, from every airport', () => {
    const areaOfZone = new Map(areas.areas.flatMap((a) => a.lasancZones.map((n) => [n, a.key] as const)))
    for (const z of site.transfers.zones) {
      const area = areaOfZone.get(z.zone)
      if (!area) continue
      for (const name of z.locations) {
        const h = hotels.hotels.find((x) => (x as { lasancNames?: string[] }).lasancNames?.includes(name))
        if (!h) continue // a place, not a hotel: "Puerto Plata city centre", "Sosúa Bay"
        expect(h.area, name).toBe(area)
        for (const code of AIRPORT_CODES) expect(DESTINATIONS.some((d) => d.hotelId === h.id && d.airport === code), `${name} from ${code}`).toBe(true)
      }
    }
    // The hotels it names in Playa Dorada, Cofresí and Maimón are all hotels we list, under today's names: RIU Bachata
    // and RIU Merengue are Senator Puerto Plata and Playabachata since 2017. RIU Mambo is not listed: what it became is
    // not confirmed, so its old pages lead to Maimón's area page (owner, Dec 12 2026: "Remove the three old names").
    const NOT_LISTED = new Set(['RIU Mambo'])
    const named = site.transfers.zones.filter((z) => /Playa Dorada|Cofresí|Maimón/.test(z.zone)).flatMap((z) => z.locations)
    for (const n of named) {
      if (NOT_LISTED.has(n)) continue
      expect(hotels.hotels.some((h) => (h as { lasancNames?: string[] }).lasancNames?.includes(n)), n).toBe(true)
    }
    for (const n of Array.from(NOT_LISTED)) expect(named, `${n} is still one of Lasanc's names`).toContain(n)
  })

  it('both rate cards are Lasanc\'s samples until its net rates are agreed', () => {
    for (const card of Object.values(partnerStatus.rates)) {
      expect(card.partner).toBe('Lasanc Transfers Tours')
      expect(['sample', 'agreed']).toContain(card.state)
    }
  })
})

/** A guard on the test's own helper, so a new Lasanc unit cannot slip through it unnoticed. */
describe('the pricing shapes', () => {
  it('every Lasanc tour has a known shape, and the three priced for two are the buggy and the two per-couple combos', () => {
    const forTwo = tours.filter((p) => lasancShape(p).mode === 'group').map((p) => p.name).sort()
    expect(forTwo).toEqual(['Buggy per Couple', 'Waterfalls Damajagua & ATV Double', 'Waterfalls Damajagua & City Tour'])
    const p = (id: number): TourPricing => experiences.find((e) => e.id === id)!.pricing
    expect(p(105).mode).toBe('group')
    expect(p(103).mode).toBe('per_person')
  })
})
