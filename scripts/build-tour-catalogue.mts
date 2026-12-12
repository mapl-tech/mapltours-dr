/**
 * Builds the tour catalogue (lib/catalogue.ts) from our tour partner's own pages:
 *
 *  - docs/partners/lasanc-catalogue-plan.json: the tours we sell online (all 13
 *    of Lasanc Transfers Tours', Dec 10 2026), each with our id (101 to 113),
 *    its Lasanc page, its pickup zone (lib/tour-zones), how Lasanc prices it
 *    (per person, or one price for a party of up to `tierMax`: its buggy for
 *    two and its per-couple combos), and its picture;
 *  - docs/partners/lasanc-catalogue-copy.json: our own words for each, written
 *    from the facts on Lasanc's pages (never its sentences), with the duration
 *    the 8-hour day planner reads, and the lines every tour shares (`common`:
 *    the pickup sentence, the cruise-ship line, the meeting point);
 *  - lib/partner-media.json: the photos taken from each Lasanc page. The
 *    plan's `photo` names the tour's picture among them, chosen by eye (Dec 10
 *    2026): the activity in frame, no banner, collage or other site's
 *    watermark. `photoPosition` (CSS object-position, "x% y%") is the point a
 *    cropping frame keeps in view. A tour may also have one of Lasanc's own
 *    YouTube films for its reel (`youtubeId`, listed under the plan's `films`
 *    with what YouTube serves of it), looping over the stretch chosen frame by
 *    frame (`youtubeStart` to `youtubeEnd`, lib/reel-film): only a film served
 *    at 1080p or more. Or, in its place, a self-hosted clip (`video`, its files
 *    in public/media/video, its source in lib/stock-media.json), which plays at
 *    once.
 *
 * Every tour is a card sold in its one region (lib/tour-zones): a per-person
 * card priced by area (lib/tour-rates kindOf 'area_person') or a group card
 * priced by area ('area'). Lasanc's public price stands in for the net rate
 * until Lasanc sends its rates (lib/partner-status.json), and the guest price
 * is derived from it by tourPrice() like every price on the site.
 *
 *   npx tsx scripts/build-tour-catalogue.mts
 *
 * Edit the two JSON files, never lib/catalogue.ts, and run it again.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { FILM_SETTLE_S } from '../lib/reel-film.ts'
import { mobileVideo, mobileHevcVideo, videoPoster, cardVideo } from '../lib/experiences.ts'

const read = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'))
const plan: { tours: PlanTour[]; films: { list: Record<string, PlanFilm> } } = read('docs/partners/lasanc-catalogue-plan.json')
const copy: { common: Common; tours: CopyTour[] } = read('docs/partners/lasanc-catalogue-copy.json')
const media: { files: { file: string; tourPlanId?: number; shortOf?: number }[] } = read('lib/partner-media.json')
/** Stock footage on the site (Pixabay), each file with its source: a tour's clip has to be listed there for that tour. */
const stock: { files: { file: string; tourPlanId?: number }[] } = read('lib/stock-media.json')

interface PlanTour {
  id: number; productId: string; url: string; name: string; folder: string; zone: string
  mode: 'per_person' | 'group'; rateUsd: number; tierMax?: number; extraPerPerson?: number; minGuests?: number
  priceText: string; photo: string; photoPosition: string
  /** The circle in the home page's "Watch the tours" row: another of the tour's own photos, a moment from its short, so no
   *  picture shows twice on a page (owner, Dec 10 2026: "Try not to use the same images twice for tours"). */
  storyPhoto?: string; storyPosition?: string
  youtubeId?: string; youtubeStart?: number; youtubeEnd?: number; filmWhy?: string
  /**
   * A self-hosted clip, which plays at once: stock footage (public/media/video, lib/stock-media.json) or a short made
   * from Lasanc's own photos (public/media/partners/lasanc/shorts, lib/partner-media.json). With a film, it is the
   * film's cover until the film plays clear of YouTube's buttons (lib/experiences reelMedia).
   */
  video?: string; videoWhy?: string
}
/** A film as YouTube's watch page states it: its length and the tallest picture it serves. */
interface PlanFilm { title: string; published: string; lengthS: number; maxHeight: number; contents: string }
/** A reel crops the middle third of a landscape film to fill a phone: below 1080p it shows soft. */
const FILM_MIN_HEIGHT = 1080
/** Seconds of film on show at least, after the FILM_SETTLE_S the tour's photo covers at each start (lib/reel-film). */
const FILM_MIN_SHOWN_S = 20
interface Common { fromHotel: string; cruise: string; meetingPoint: string }
interface CopyTour {
  id: number; url: string; title: string; destination: string; province: string
  /** The tour page's <title> before the brand: the searched words first, 60 characters at most. */
  seoTitle?: string
  /** The meta description's opening sentence (lib/tour-facts tourMetaDescription), 80 characters at most. */
  seoLead?: string
  category: string; emoji: string; duration: string; durationNote?: string
  description: string; tags: string[]; highlights: string[]; about: string
  ages?: string; fitness?: string; included?: string[]; notIncluded?: string[]; bring?: string[]
  additionalInfo?: string[]; meetingPoint?: string; fromHotel?: string
}

/** A results page shows about 60 characters of a title; the brand follows it (app/layout's title template). */
const SEO_TITLE_MAX = 60
/** The lead, "Private for your group, about N hours with hotel or cruise pickup." and the price fit 160 characters. */
const SEO_LEAD_MAX = 80
const CATEGORIES = new Set(['Adventure', 'Nature', 'Music', 'Food', 'Culture', 'Water'])
const ZONES = new Set(['puerto_plata'])
/** One look per region, from the design system's destination gradients (170deg, three stops). */
const GRADIENT: Record<string, string> = {
  puerto_plata: 'linear-gradient(170deg, #002B5B 0%, #0066A0 52%, #00B4D8 100%)',
}
/** A line of copy that stands for one of the shared lines in `common`. */
const SHARED: Record<string, keyof Common> = { '@cruise': 'cruise' }

const byId = new Map(copy.tours.map((c) => [c.id, c]))
const titles = new Set<string>()
const ids = new Set<number>()
const entries: string[] = []
for (const t of plan.tours) {
  const c = byId.get(t.id)
  if (!c) throw new Error(`tour ${t.id} (${t.url}) has no copy`)
  if (c.url !== t.url) throw new Error(`tour ${t.id}: the copy is for ${c.url}, the plan for ${t.url}`)
  if (ids.has(t.id)) throw new Error(`two tours have the id ${t.id}`)
  ids.add(t.id)
  if (!ZONES.has(t.zone)) throw new Error(`tour ${t.id}: unknown zone ${t.zone}`)
  if (!CATEGORIES.has(c.category)) throw new Error(`tour ${t.id}: unknown category ${c.category}`)
  if (!/^(\d+ hrs?|Full day)$/.test(c.duration)) throw new Error(`tour ${t.id}: duration "${c.duration}" is not "N hrs" or "Full day"`)
  if (titles.has(c.title)) throw new Error(`two tours are called "${c.title}"`)
  // The search title and lead sit before the brand and the hours and price in a results page (lib/tour-facts): long
  // ones are cut there, and a lead that is not a sentence runs into "Private for your group".
  if (c.seoTitle != null && !(c.seoTitle.length >= 20 && c.seoTitle.length <= SEO_TITLE_MAX)) throw new Error(`tour ${t.id}: seoTitle "${c.seoTitle}" is ${c.seoTitle.length} characters, not 20 to ${SEO_TITLE_MAX}`)
  if (c.seoLead != null && !(c.seoLead.length <= SEO_LEAD_MAX && /[.!?]$/.test(c.seoLead))) throw new Error(`tour ${t.id}: seoLead "${c.seoLead}" must be one sentence of ${SEO_LEAD_MAX} characters at most`)
  titles.add(c.title)
  if (!(t.rateUsd > 0)) throw new Error(`tour ${t.id}: no price`)
  if (t.mode === 'group' && !(Number.isInteger(t.tierMax) && t.tierMax! >= 1 && (t.extraPerPerson ?? 0) > 0)) {
    throw new Error(`tour ${t.id}: a group price needs a whole tierMax and an extraPerPerson`)
  }
  if (t.mode !== 'group' && (t.tierMax != null || t.extraPerPerson != null)) throw new Error(`tour ${t.id}: tierMax and extraPerPerson are for a group price only`)
  const shared = (line: string) => {
    if (!line.startsWith('@')) return line
    const key = SHARED[line]
    if (!key) throw new Error(`tour ${t.id}: no shared line called ${line}`)
    return copy.common[key]
  }
  const additionalInfo = (c.additionalInfo ?? []).map(shared)
  const words = [c.title, c.seoTitle ?? '', c.seoLead ?? '', c.description, c.about, ...c.tags, ...c.highlights, ...(c.included ?? []), ...additionalInfo, c.ages ?? '', c.fitness ?? '', ...(c.bring ?? [])].join(' ')
  if (/[—–]/.test(words)) throw new Error(`tour ${t.id}: a dash used as punctuation`)
  if (/\b(lasanc|runners)\b/i.test(words)) throw new Error(`tour ${t.id}: names the operator`)
  const photos = media.files.filter((f) => f.tourPlanId === t.id).map((f) => f.file)
  if (!photos.length) throw new Error(`tour ${t.id}: no photo`)
  const image = photos.find((f) => f.endsWith(`/${t.photo}`))
  if (!image) throw new Error(`tour ${t.id}: its photo "${t.photo}" is not one of its own in lib/partner-media.json`)
  if (!/^(100|[1-9]?\d)% (100|[1-9]?\d)%$/.test(t.photoPosition ?? '')) throw new Error(`tour ${t.id}: photoPosition "${t.photoPosition}" is not "x% y%"`)
  const storyImage = t.storyPhoto ? photos.find((f) => f.endsWith(`/${t.storyPhoto}`)) : undefined
  if (t.storyPhoto && !storyImage) throw new Error(`tour ${t.id}: its story photo "${t.storyPhoto}" is not one of its own in lib/partner-media.json`)
  if (storyImage === image) throw new Error(`tour ${t.id}: its story photo is its card photo`)
  if (t.storyPosition && !/^(100|[1-9]?\d)% (100|[1-9]?\d)%$/.test(t.storyPosition)) throw new Error(`tour ${t.id}: storyPosition "${t.storyPosition}" is not "x% y%"`)
  if (t.youtubeId) {
    const f = plan.films.list[t.youtubeId]
    if (!f) throw new Error(`tour ${t.id}: its film ${t.youtubeId} is not in the plan's films`)
    if (!(f.maxHeight >= FILM_MIN_HEIGHT)) throw new Error(`tour ${t.id}: its film ${t.youtubeId} is served at ${f.maxHeight}p at most, under ${FILM_MIN_HEIGHT}p`)
    const a = t.youtubeStart, b = t.youtubeEnd
    if (!(Number.isInteger(a) && a! >= 0 && Number.isInteger(b) && b! <= f.lengthS)) throw new Error(`tour ${t.id}: its film needs a whole youtubeStart and youtubeEnd inside its ${f.lengthS} s`)
    if (b! - a! < FILM_SETTLE_S + FILM_MIN_SHOWN_S) throw new Error(`tour ${t.id}: its film's stretch (${a} to ${b} s) shows under ${FILM_MIN_SHOWN_S} s once the photo has covered its start`)
    if (!t.filmWhy) throw new Error(`tour ${t.id}: say why its film's stretch was chosen (filmWhy)`)
  } else if (t.youtubeStart != null || t.youtubeEnd != null || t.filmWhy != null) {
    throw new Error(`tour ${t.id}: youtubeStart, youtubeEnd and filmWhy are for a tour with a film only`)
  }
  if (t.video) {
    if (!/^\/media\/(video|partners\/[a-z0-9-]+\/shorts)\/[a-z0-9-]+\.mp4$/.test(t.video)) throw new Error(`tour ${t.id}: its clip "${t.video}" is not in /media/video or /media/partners/<owner>/shorts`)
    // Stock footage is recorded in lib/stock-media.json; a clip with any partner's or creator's footage in it in
    // lib/partner-media.json, where the deploy guard holds it until they agree in writing (Lasanc's own in
    // partners/lasanc/shorts; 108's, with Wander World Journeys' footage, in partners/wander-world-journeys/shorts).
    const partner = t.video.startsWith('/media/partners/')
    // What the site plays (lib/experiences): the phone clip, its HEVC twin, its first-frame still and the card's crop.
    for (const f of [mobileVideo(t.video), mobileHevcVideo(t.video), videoPoster(t.video), cardVideo(t.video)]) {
      if (!existsSync(new URL(`../public${f}`, import.meta.url))) throw new Error(`tour ${t.id}: its clip has no ${f}`)
      const listed = partner
        ? media.files.some((m) => m.file === f && m.shortOf === t.id)
        : stock.files.some((m) => m.file === f && m.tourPlanId === t.id)
      if (!listed) throw new Error(`tour ${t.id}: ${f} is not listed for this tour in ${partner ? 'lib/partner-media.json' : 'lib/stock-media.json'}`)
    }
    if (!t.videoWhy) throw new Error(`tour ${t.id}: say why its clip is the tour's (videoWhy)`)
  } else if (t.videoWhy != null) {
    throw new Error(`tour ${t.id}: videoWhy is for a tour with a clip only`)
  }
  const rate = t.rateUsd
  const pricing = t.mode === 'group'
    ? { mode: 'group', baseRate: rate, tierMax: t.tierMax, extraPerPerson: t.extraPerPerson, zoneRates: { [t.zone]: rate } }
    : { mode: 'per_person', baseRate: rate, tierMax: 12, extraPerPerson: rate, zoneRates: { [t.zone]: rate } }
  const entry = {
    id: t.id,
    destination: c.destination,
    parish: c.province,
    title: c.title,
    ...(c.seoTitle ? { seoTitle: c.seoTitle } : {}),
    ...(c.seoLead ? { seoLead: c.seoLead } : {}),
    pricing,
    ...(t.minGuests && t.minGuests > 1 ? { minGuests: t.minGuests } : {}),
    duration: c.duration,
    ...(t.youtubeId ? { youtubeId: t.youtubeId, youtubeStart: t.youtubeStart, youtubeEnd: t.youtubeEnd } : {}),
    rating: 0,
    reviews: 0,
    category: c.category,
    creator: 'mapltours',
    followers: '',
    gradient: GRADIENT[t.zone],
    emoji: c.emoji,
    image,
    ...(t.photoPosition !== '50% 50%' ? { imagePosition: t.photoPosition } : {}),
    ...(storyImage ? { storyImage, ...(t.storyPosition && t.storyPosition !== '50% 50%' ? { storyImagePosition: t.storyPosition } : {}) } : {}),
    video: t.video ?? '',
    description: c.description,
    tags: c.tags,
    highlights: c.highlights,
    kind: 'single',
    about: c.about,
    ...(c.ages ? { ages: c.ages } : {}),
    ...(c.fitness ? { fitness: c.fitness } : {}),
    meetingPoint: c.meetingPoint ?? copy.common.meetingPoint,
    fromHotel: c.fromHotel ?? copy.common.fromHotel,
    ...(c.included?.length ? { included: c.included } : {}),
    ...(c.notIncluded?.length ? { notIncluded: c.notIncluded } : {}),
    ...(c.bring?.length ? { bring: c.bring } : {}),
    ...(additionalInfo.length ? { additionalInfo } : {}),
    comments: [],
  }
  entries.push(`  // ${t.url} (${t.name}: ${t.priceText})${c.durationNote ? `\n  // ${c.durationNote}` : ''}\n  ${JSON.stringify(entry, null, 2).replace(/\n/g, '\n  ')},`)
}

writeFileSync(new URL('../lib/catalogue.ts', import.meta.url), `/**
 * The tours, generated by scripts/build-tour-catalogue.mts from Lasanc Transfers Tours' pages
 * (docs/partners/lasanc-catalogue-plan.json and lasanc-catalogue-copy.json). Do not edit by hand:
 * change those files and run the script again. Prices are Lasanc's public prices standing in for its
 * net rates (lib/partner-status.json); the guest's price is derived by tourPrice().
 */
import type { CatalogEntry } from './experiences'

export const CATALOG: CatalogEntry[] = [
${entries.join('\n')}
]
`)
console.log(`wrote ${entries.length} tours to lib/catalogue.ts`)
