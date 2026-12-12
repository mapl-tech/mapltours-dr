/**
 * Blog posts about our tours on the Dominican Republic's north coast, all from Puerto Plata (written Dec 10
 * 2026, when one partner on the coast took over the tours and the rides). Every tour price is read from its
 * rate card through lib/blog-prices (blogFrom, blogPrice, blogShare, blogUnit, blogNotPerHead, and blogInArea
 * for a price quoted with the region it picks up in), never typed; someone else's price is written "US$25".
 * Tested by tests/unit/blog-tour-prices.spec.ts.
 *
 * Every fact about a tour comes from lib/catalogue.ts, which is built from the partner's own pages, and the
 * operator is never named. The tours are private: your group only, with your own guide and air-conditioned
 * vehicle. A tour's length, its ages and the places it picks up in are read from its catalogue entry, and
 * what a sentence says a tour includes is held to the entry by `says` below: an entry rewritten without it
 * fails the build here, instead of leaving a post that promises what the tour no longer includes. (Those
 * change only in code. What the prices desk can change, a price, whom it covers, the smallest party, is read
 * through helpers that change their words and never fail the build, because a failed build would stop the
 * desk's save from going live.) What the partner has not told us yet (the questions in
 * docs/partners: whether the Damajagua park entry or a buffet is in the price, how many falls the climb
 * reaches, whether the cable car ticket is in the cable car tour's price, what a third rider pays, which
 * monkeys live at the park) is never said either way.
 */
import { blockStrings, type BlogBlock, type BlogPost } from './blog'
import { MAPL_AUTHOR } from './blog-author'
import { blogFrom, blogInArea, blogNotPerHead, blogPrice, blogShare, blogUnit } from './blog-prices'
import { MIN_LEAD_TIME_HOURS } from './booking-window'
import { experiences, getExperienceBySlug, singleExperiences, slugify, type Experience } from './experiences'
import { ADMIN_CHARGE_PERCENT, CANCELLATION_WINDOW_HOURS } from './refund-pricing'
import { CONTACT_EMAIL } from './region'
import type { TourZone } from './tour-zones'
import { isTourPaused } from './tour-pause'
import { areaMdLink as areaLink } from './transfer-areas'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
const inWords = (n: number) => WORDS[n] ?? String(n)
const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`
const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** "A, $78 per person; and B, $108 per person": a list whose items hold commas of their own. */
const listSemi = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('; ')}; and ${xs[xs.length - 1]}`)

/** A tour from the catalogue. An id that is not there fails the build here, never prints "undefined". */
function tour(id: number): Experience {
  const e = experiences.find((x) => x.id === id)
  if (!e) throw new Error(`A tour post names tour ${id}, which is not in the catalogue`)
  return e
}

/** "[Puerto Plata City Tour](/experience/puerto-plata-city-tour)": a tour's page, its slug worked out from its title as the site's own links are. */
function link(id: number, text?: string): string {
  if (isTourPaused(id)) throw new Error(`A tour post links tour ${id}, which is paused (lib/tour-pause): its page takes no bookings, so leave it out of the post`)
  const slug = slugify(tour(id).title)
  if (getExperienceBySlug(slug)?.id !== id) throw new Error(`A tour post links /experience/${slug}, which does not lead to tour ${id}`)
  return `[${text ?? tour(id).title}](/experience/${slug})`
}

/**
 * "$66 per person, picked up in Puerto Plata, Playa Dorada, ...": one guest's price from the one region a tour
 * picks up in, with its unit read from the card. If the prices desk ever stops selling the tour there, the
 * clause prints the tour's headline price without the place instead, so the sentence stays true and the build
 * still publishes (blogInArea); blog-tour-prices.spec.ts then names the passage to rewrite.
 */
function pickedUpIn(id: number, zone: TourZone, place: string): string {
  return blogInArea(id, 1, zone, (price) => `${price} ${blogUnit(id)}, picked up in ${place}`, blogFrom(id))
}

/** 4: a tour's length in hours, as its catalogue entry gives it ("4 hrs"). Another shape fails the build. */
function hourCount(id: number): number {
  const m = /^(\d+) hrs?$/.exec(tour(id).duration)
  if (!m) throw new Error(`A tour post reads tour ${id}'s length, and "${tour(id).duration}" is not "N hrs"`)
  return Number(m[1])
}

/** "about 4 hours": a tour's length, as its catalogue entry gives it. */
const hours = (id: number) => `about ${hourCount(id)} ${hourCount(id) === 1 ? 'hour' : 'hours'}`

/** "7 to 65": the ages a tour takes, read from its `ages` line ("7 and up (to 65)", "12 and up (riders up to 65)"). */
function ageRange(id: number): string {
  const line = tour(id).ages ?? ''
  const from = /^(\d+) and up\b/.exec(line)
  const to = /\((?:riders )?(?:up )?to (\d+)\)/.exec(line)
  if (!from || !to) throw new Error(`A tour post reads tour ${id}'s ages, and "${line}" is not "N and up (to M)"`)
  return `${from[1]} to ${to[1]}`
}

/** 1: the youngest age a tour takes ("1 and up"). */
function youngest(id: number): number {
  const m = /^(\d+) and up\b/.exec(tour(id).ages ?? '')
  if (!m) throw new Error(`A tour post reads tour ${id}'s youngest age, and its ages line is "${tour(id).ages ?? ''}"`)
  return Number(m[1])
}

/** "2 to 6": at Damajagua, the young children who may do the first fall only, with an adult (the tour's ages line). */
function firstFallAges(id: number): string {
  const m = /(\d+) to (\d+) for the first fall only, with an adult/.exec(tour(id).ages ?? '')
  if (!m) throw new Error(`A tour post says young children do the first fall only, and tour ${id}'s ages line no longer does`)
  return `${m[1]} to ${m[2]}`
}

/**
 * "Puerto Plata, Playa Dorada, Cofresí, Maimón, Sosúa and Cabarete": the towns the tours pick up in, read from
 * their pickup lines, which must also name the airport and both cruise terminals and be the same for every
 * tour the post covers.
 */
const PICKUP_LINE = /^Pickup at hotels in (.+), at Gregorio Luperón airport \(POP\), and at the Amber Cove and Taino Bay cruise terminals\.$/
function towns(ids: number[]): string {
  const found = ids.map((id) => {
    const m = PICKUP_LINE.exec(tour(id).fromHotel ?? '')
    if (!m) throw new Error(`A tour post says tour ${id} picks up at hotels, the airport and both cruise terminals, and its pickup line reads: ${tour(id).fromHotel}`)
    return m[1]
  })
  if (found.some((t) => t !== found[0])) throw new Error(`A tour post gives tours ${ids.join(', ')} one list of pickup towns, and their pickup lines differ`)
  return found[0]
}
const orList = (s: string) => s.replace(/ and ([^,]+)$/, ' or $1')

/**
 * Holds a sentence to the catalogue: each phrase must still be in the entry of every tour named (lib/catalogue.ts),
 * or the build fails (at checkSays, below the list) and the post is rewritten, instead of promising what a tour no
 * longer includes. Every phrase missing is named at once.
 */
const unsaid: string[] = []
function says(ids: number[], ...phrases: string[]): void {
  for (const id of ids) {
    const entry = JSON.stringify(tour(id))
    for (const p of phrases) if (!entry.includes(p)) unsaid.push(`tour ${id}: "${p}"`)
  }
}
function checkSays(): void {
  if (unsaid.length) throw new Error(`The tour posts say what these catalogue entries no longer do (lib/catalogue.ts); rewrite the passages:\n${unsaid.join('\n')}`)
}

/**
 * "Each is for two or more guests.": who may book, read from each tour's smallest party. The prices desk can
 * change it, so this changes its words with it and never fails the build.
 */
function twoOrMore(ids: number[], each: string): string {
  const two = ids.filter((id) => (tour(id).minGuests ?? 1) >= 2)
  if (!two.length) return ''
  if (two.length === ids.length) return each
  return `${listAnd(two.map((id) => link(id)))} ${two.length === 1 ? 'is' : 'are'} for two or more guests.`
}

/**
 * "noon": the hour online booking closes on the day before a tour. A tour is booked by date only and counts as
 * starting at local midnight, so booking closes MIN_LEAD_TIME_HOURS before that midnight (lib/booking-window).
 */
function cutoffHour(): string {
  const h = MIN_LEAD_TIME_HOURS
  if (!(h > 0 && h < 24)) throw new Error(`The tour posts word the booking cutoff for 1 to 23 hours of notice, and the rule is ${h} hours`)
  const hour = 24 - h
  return hour === 12 ? 'noon' : hour < 12 ? `${hour} AM` : `${hour - 12} PM`
}

const DAMAJAGUA = [104, 111, 112, 113]
const CITY = [106, 101, 107, 110, 113]
const RIDES = [103, 105, 110, 112]
/** Every tour a guest can book (a paused one left out), for the cruise post: each one picks up at both terminals (says() checks, below). */
const SHORE = singleExperiences.map((e) => e.id)

// What the posts below say of the tours, held to the catalogue.
says(Array.from(new Set([...DAMAJAGUA, ...CITY, ...RIDES, ...SHORE])),
  'Private air-conditioned vehicle with WiFi',
  'pickup and drop-off',
  'just outside the Amber Cove or Taino Bay terminal',
  "planned around your ship's all-aboard time: put it in the note when you book",
  'Bottled water',
  'soft drinks',
)
says(DAMAJAGUA, 'Park guides, a helmet and a life jacket', 'Not suitable during pregnancy', 'The climb is on wet rock, stairs and ladders',
  'Swimwear and a change of clothes', 'A towel', 'Water shoes or trainers that can get wet', 'A waterproof phone case', 'a taste of mamajuana')
says([104], '27 Charcos', 'paths, wooden stairs and ladders', 'jumping from the ledges into the pools', 'lockers for your things', 'turquoise pools', 'Best in spring, summer and autumn')
says([111], 'zip line circuit through the trees', 'A Dominican meal', 'Sunscreen')
says([112], 'two-seat ATV', 'Closed shoes for the ATV', 'Sunscreen')
says([113], 'Sunscreen')
says(CITY, 'Malecón', 'Fortaleza San Felipe', 'Independencia Central Park', 'Cathedral of Saint Philip the Apostle', 'Dominican Amber Museum',
  'A guide in English or Spanish (French', 'a taste of mamajuana')
says([106, 101], 'amber and larimar', 'cigars', 'chocolate', 'Paseo de Doña Blanca', 'Umbrella Street')
says([106], 'Entry to the rum and chocolate factories', 'lookout over the city', 'open umbrellas strung across Umbrella Street')
says([101], 'Dominican lunch', 'Victorian gazebo', 'time to enjoy it')
says([107], 'zip line circuit', 'harness and helmet', 'hills outside the city')
says([110], 'the ATVs seat two', 'paid in cash on the day')
says([103, 105, 110], 'Closed shoes', 'Clothes you do not mind getting muddy', 'Sunglasses', 'Sunscreen')
says([103], 'safety briefing', 'Your own ATV and a helmet', 'shallow rivers', 'mud')
says([105], 'A two-seat buggy and helmets', 'One of you drives and the other rides', 'stop along the route', 'four-seat buggy', 'ask when you book')
checkSays()

/** The private line, the same on every tour (held to the catalogue above). */
const PRIVATE = 'private: just your group, with your own guide and an air-conditioned vehicle with WiFi'

/** A pickup town as a link to its ride area's page, where it has one ("[Sosúa](/transfers/to/sosua)"). */
const AREA_OF_TOWN: Record<string, string> = { 'Puerto Plata': 'puerto-plata', 'Playa Dorada': 'playa-dorada', 'Cofresí': 'cofresi', 'Maimón': 'maimon', 'Sosúa': 'sosua', 'Cabarete': 'cabarete' }
const linkTowns = (list: string) =>
  Object.entries(AREA_OF_TOWN).reduce(
    (s, [town, slug]) => s.replace(new RegExp(`(^|, | or )${town}(?=, | or |$)`), (_, before: string) => `${before}${areaLink(slug, town)}`),
    list,
  )

/** Where the tours pick up, read from their pickup lines, each town linking its area's page (where guests stay). */
const pickup = (ids: number[]) =>
  `We pick you up at your hotel in ${linkTowns(orList(towns(ids)))}, at Puerto Plata's airport, or just outside the Amber Cove or Taino Bay cruise terminal, and bring you back.`

const CRUISE = "Coming in on a cruise ship? The day is planned around your ship's all-aboard time: put it in the note when you book."

const BOOK_AND_CANCEL = `We confirm your pickup time with you before the day. You can book online until ${cutoffHour()} the day before, and cancel within ${CANCELLATION_WINDOW_HOURS} hours of booking, before the tour starts, for a refund of the amount paid less a ${ADMIN_CHARGE_PERCENT} administration charge. Staying somewhere else? Write to ${CONTACT_EMAIL} for a price.`

const blockText = (b: BlogBlock): string[] => blockStrings(b)

/** Words a reader reads: link targets left out. */
function bodyWords(body: BlogBlock[]): number {
  return body.flatMap(blockText).join(' ').replace(/\]\([^)]*\)/g, ']').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
}

function tourPost(p: Omit<BlogPost, 'readTime' | 'publishedAt' | 'author'>): BlogPost {
  return {
    ...p,
    readTime: Math.max(1, Math.ceil(bodyWords(p.body) / 220)),
    publishedAt: '2026-12-10',
    author: MAPL_AUTHOR,
  }
}

/** The cruise post's tours by length, shortest first; within a length, by headline price. */
const BY_LENGTH: Array<{ hours: number; ids: number[] }> = (() => {
  const groups = new Map<number, number[]>()
  for (const id of [...SHORE].sort((a, b) => hourCount(a) - hourCount(b) || tour(a).price - tour(b).price || a - b)) {
    groups.set(hourCount(id), [...(groups.get(hourCount(id)) ?? []), id])
  }
  return Array.from(groups.entries()).map(([h, ids]) => ({ hours: h, ids }))
})()
const SHORTEST = BY_LENGTH[0]
const LONGEST = BY_LENGTH[BY_LENGTH.length - 1]

/**
 * "Yes, on <the tours a party of one can book>. The others are for two or more guests.": the cruise FAQ's answer for
 * a guest travelling alone, read from each tour's smallest party (which the prices desk can change).
 */
function onYourOwn(): string {
  const alone = SHORE.filter((id) => (tour(id).minGuests ?? 1) < 2)
  if (!alone.length) return 'Every one of our tours is for two or more guests.'
  if (alone.length === SHORE.length) return 'Yes, on any of our tours.'
  return `Yes, on ${listAnd(alone.map((id) => link(id)))}. The others are for two or more guests.`
}

export const TOUR_POSTS: BlogPost[] = [
  tourPost({
    slug: 'damajagua-waterfalls-puerto-plata',
    title: 'Damajagua Waterfalls from Puerto Plata: The 27 Charcos by Private Tour',
    seoTitle: 'Damajagua Waterfalls (27 Charcos) Private Tours',
    excerpt: `The 27 Charcos of Damajagua: waterfalls and pools in a canyon near Imbert, inland from Puerto Plata. ${cap(inWords(DAMAJAGUA.length))} private tours; the climb alone is ${blogFrom(104)}.`,
    category: 'Adventure',
    image: '/media/partners/lasanc/waterfall-damajagua/01.webp',
    featured: true,
    relatedSlugs: ['atv-and-buggy-tours-puerto-plata', 'puerto-plata-city-tour', 'puerto-plata-shore-excursions'],
    body: [
      {
        type: 'p',
        text: `The Damajagua waterfalls, known as the 27 Charcos, are a chain of falls and turquoise pools in a limestone canyon near the town of Imbert, inland from Puerto Plata. You climb up the canyon with a park guide, then come back down by jumping into the pools, sliding down the rock and swimming. ${link(104)} takes ${hours(104)} and costs ${pickedUpIn(104, 'puerto_plata', orList(towns(DAMAJAGUA)))}.`,
      },
      {
        type: 'p',
        text: `All ${inWords(DAMAJAGUA.length)} of our Damajagua tours are ${PRIVATE}, and bottled water, soft drinks and a taste of mamajuana on board. Each starts with the canyon; what changes is what comes after.`,
      },
      { type: 'h2', text: 'What are the 27 Charcos of Damajagua?' },
      {
        type: 'p',
        text: '"Charcos" means pools. At Damajagua the river has worn a chain of falls and pools into the limestone, with smooth rock between them and turquoise water in them. The park provides guides, helmets and life jackets, and has lockers for your things. You climb up first, on paths, wooden stairs and ladders, and come back down through the water: jumping from the ledges into the pools, sliding down the rock and swimming from one pool to the next.',
      },
      { type: 'h2', text: 'Which Damajagua tour should you book?' },
      {
        type: 'list',
        items: [
          `${link(104)}: ${blogFrom(104)}, ${hours(104)}. The canyon on its own: the climb, then the jumps, slides and swims back down.`,
          `${link(111)}: ${blogFrom(111)}, ${hours(111)}. The canyon, then a zip line circuit through the trees, then a Dominican meal before the drive back. The meal is included.`,
          `${link(112)}: ${blogFrom(112)}, ${hours(112)}. The canyon, then two of you share a two-seat ATV on the trails outside Puerto Plata, one driving and one behind.`,
          `${link(113)}: ${blogFrom(113)}, ${hours(113)}. The canyon, then the city with your guide: the Malecón, Fortaleza San Felipe, Independencia Central Park, the cathedral and the Dominican Amber Museum.`,
        ],
      },
      {
        type: 'p',
        text: `Choose the climb on its own if the canyon is all you want. The other ${inWords(DAMAJAGUA.length - 1)} add a zip line and a meal, an ATV ride, or the old town. ${twoOrMore(DAMAJAGUA, 'Each is for two or more guests.')}`.trim(),
      },
      { type: 'h2', text: 'Who can do the Damajagua waterfalls?' },
      {
        type: 'p',
        text: `The climb takes guests from age ${ageRange(104)}, and children aged ${firstFallAges(104)} can do the first fall only, with an adult. The other tours have limits of their own: ${ageRange(111)} with the zip line, ${ageRange(112)} with the ATV, and ${ageRange(113)} with the city tour. None of them is suitable during pregnancy, and the climb is on wet rock, stairs and ladders.`,
      },
      { type: 'h2', text: 'What should you bring to Damajagua?' },
      {
        type: 'p',
        text: 'Swimwear and a change of clothes, a towel, water shoes or trainers that can get wet, and a waterproof phone case. Add sunscreen for the zip line, ATV and city days, and closed shoes for the ATV. Damajagua is at its best in spring, summer and autumn.',
      },
      { type: 'h2', text: 'How do pickup and booking work?' },
      { type: 'p', text: `${pickup(DAMAJAGUA)} ${CRUISE} ${BOOK_AND_CANCEL}` },
      {
        type: 'faq',
        items: [
          {
            q: 'What are the 27 Charcos?',
            a: 'The 27 Charcos de Damajagua are a chain of waterfalls and natural pools in a limestone canyon near Imbert, inland from Puerto Plata. On our tours you climb the canyon with a park guide, then come back down by jumping, sliding and swimming.',
          },
          {
            q: 'How much is the Damajagua waterfalls tour from Puerto Plata?',
            a: `${link(104, 'The climb, jump and slide tour')} is ${pickedUpIn(104, 'puerto_plata', orList(towns(DAMAJAGUA)))}. Two people pay ${blogPrice(104, 2)} in all, ${blogShare(104, 2)} each. The tour with a zip line and a meal is ${blogFrom(111)}, the one with a double ATV ${blogFrom(112)}, and the one with the city tour ${blogFrom(113)}.`,
          },
          {
            q: 'What is the minimum age for Damajagua?',
            a: `For the climb, jumps and slides, guests must be aged ${ageRange(104)}; children aged ${firstFallAges(104)} can do the first fall only, with an adult. With the zip line the ages are ${ageRange(111)}, with the ATV ${ageRange(112)}, and with the city tour ${ageRange(113)}.`,
          },
          {
            q: 'How long does the Damajagua tour take?',
            a: `${cap(hours(104))} for the climb on its own, ${hours(111)} with a zip line and a meal, ${hours(112)} with an ATV ride, and ${hours(113)} with the city tour.`,
          },
          {
            q: 'Can cruise passengers visit Damajagua?',
            a: `Yes. All ${inWords(DAMAJAGUA.length)} Damajagua tours pick you up just outside the Amber Cove or Taino Bay terminal, and the day is planned around your ship's all-aboard time: put it in the note when you book.`,
          },
        ],
      },
    ],
  }),

  tourPost({
    slug: 'puerto-plata-shore-excursions',
    title: 'Puerto Plata Shore Excursions from Amber Cove and Taino Bay',
    seoTitle: 'Puerto Plata Shore Excursions: Amber Cove and Taino Bay',
    excerpt: 'In port at Amber Cove or Taino Bay? Our private tours pick you up just outside the terminal and plan the day around your all-aboard time.',
    category: 'Guides',
    image: '/media/partners/lasanc/cable-car/04.webp',
    relatedSlugs: ['puerto-plata-city-tour', 'damajagua-waterfalls-puerto-plata', 'puerto-plata-cable-car'],
    body: [
      {
        type: 'p',
        text: "Puerto Plata has two cruise terminals: Amber Cove, at Maimón, west of the city, and Taino Bay, in the city's old port. Every one of our tours picks you up just outside either terminal, and the day is planned around your ship's all-aboard time, so tell us that time in the note when you book.",
      },
      {
        type: 'p',
        text: `The tours are ${PRIVATE}. They run from ${hours(SHORTEST.ids[0])} to ${hours(LONGEST.ids[0]).replace(/^about /, '')}, so there is one for a short call and one for a long day ashore.`,
      },
      { type: 'h2', text: 'Which Puerto Plata tours fit a port day?' },
      {
        type: 'p',
        text: 'Count the hours between going ashore and all-aboard, leave a margin, and choose a tour that fits inside them. Here they are by length, as each tour gives it:',
      },
      {
        type: 'list',
        items: BY_LENGTH.map((g) => `${cap(hours(g.ids[0]))}: ${listSemi(g.ids.map((id) => `${link(id)}, ${blogFrom(id)}`))}.`),
      },
      {
        type: 'p',
        text: 'The combination days put two things in one outing: the city with a zip line or a double ATV, or the Damajagua waterfalls with a zip line and a meal, a double ATV or the city.',
      },
      { type: 'h2', text: 'Amber Cove or Taino Bay: does it matter?' },
      {
        type: 'p',
        text: 'Not for booking: every tour picks up at both, so choose your terminal as the pickup when you book. Taino Bay is in Puerto Plata itself, at the old port. Amber Cove is at Maimón, west of the city, with resorts around it.',
      },
      { type: 'h2', text: 'How does the day work?' },
      {
        type: 'p',
        text: 'Your guide meets you just outside the terminal, and you ride in your own air-conditioned vehicle, with bottled water and soft drinks on board. The day is planned around the all-aboard time you gave us, and ends back at the terminal.',
      },
      {
        type: 'p',
        text: `You can book online until ${cutoffHour()} on the day before your port day, and cancel within ${CANCELLATION_WINDOW_HOURS} hours of booking, before the tour starts, for a refund of the amount paid less a ${ADMIN_CHARGE_PERCENT} administration charge. We confirm your pickup time with you before the day. For anything else, write to ${CONTACT_EMAIL}.`,
      },
      {
        type: 'faq',
        items: [
          {
            q: 'Where do Puerto Plata shore excursions pick you up?',
            a: 'Just outside the Amber Cove or Taino Bay cruise terminal: your guide meets you there and brings you back at the end. Choose your terminal as the pickup when you book.',
          },
          {
            q: 'How do you make sure I am back before all-aboard?',
            a: `Put your ship's all-aboard time in the note when you book, and the day is planned around it. Choose a tour that fits inside your time ashore with a margin: ours run from ${hours(SHORTEST.ids[0])} to ${hours(LONGEST.ids[0]).replace(/^about /, '')}.`,
          },
          {
            q: 'What is the shortest shore excursion in Puerto Plata?',
            a: `${listAnd(SHORTEST.ids.map((id) => link(id)))}, at ${hours(SHORTEST.ids[0])}${SHORTEST.ids.length > 1 ? ' each' : ''}.`,
          },
          {
            q: 'Are the shore excursions private?',
            a: `Yes. Every one is ${PRIVATE}.`,
          },
          {
            q: 'Can I book a shore excursion on my own?',
            a: onYourOwn(),
          },
        ],
      },
    ],
  }),

  tourPost({
    slug: 'puerto-plata-city-tour',
    title: 'Puerto Plata City Tour: The Fort, Amber, Rum and Umbrella Street',
    seoTitle: 'Puerto Plata City Tour: Fort, Amber and Umbrella Street',
    excerpt: `Fortaleza San Felipe, the Amber Museum, rum, cigars, chocolate and Umbrella Street: what a private Puerto Plata city tour covers, and ${inWords(CITY.length)} ways to book it.`,
    category: 'Culture',
    image: '/media/partners/lasanc/city-tour/03.webp',
    relatedSlugs: ['puerto-plata-cable-car', 'puerto-plata-shore-excursions', 'damajagua-waterfalls-puerto-plata'],
    body: [
      {
        type: 'p',
        text: `A Puerto Plata city tour shows you the old town with your own guide: the Malecón and Fortaleza San Felipe, Independencia Central Park, the Cathedral of Saint Philip the Apostle and the Dominican Amber Museum. ${link(106)} adds the places where rum, cigars and chocolate are made and the amber and larimar workshops, then ends on the pink street and Umbrella Street. It takes ${hours(106)} and costs ${pickedUpIn(106, 'puerto_plata', orList(towns(CITY)))}.`,
      },
      {
        type: 'p',
        text: `${cap(inWords(CITY.length - 1))} more of our tours put the city with something else: lunch at a table, a zip line, a double ATV, or the Damajagua waterfalls. All ${inWords(CITY.length)} are ${PRIVATE}. ${twoOrMore(CITY, 'Each is for two or more guests.')}`.trim(),
      },
      { type: 'h2', text: 'What do you see on a Puerto Plata city tour?' },
      {
        type: 'list',
        items: [
          'The Malecón, the seafront promenade on the Atlantic.',
          'Fortaleza San Felipe, the 16th-century Spanish fort on the point at the mouth of the harbour.',
          'Independencia Central Park, with its Victorian gazebo, and the Cathedral of Saint Philip the Apostle.',
          'The Dominican Amber Museum, and workshops where amber and larimar are cut and polished.',
          'Stops where rum is made, cigars are rolled and chocolate is ground.',
          'Paseo de Doña Blanca, the pink street, and Umbrella Street, with open umbrellas strung overhead.',
        ],
      },
      {
        type: 'p',
        text: 'The city tour and the tour with lunch cover all of it. The combination tours keep the landmarks, from the Malecón to the Amber Museum, and give the rest of the time to the zip line, the ATV or the waterfalls.',
      },
      { type: 'h2', text: 'Which Puerto Plata city tour should you book?' },
      {
        type: 'list',
        items: [
          `${link(106)}: ${blogFrom(106)}, ${hours(106)}. The landmarks, the rum, cigar and chocolate stops, the amber and larimar workshops and a lookout over the city, ending on the pink street and Umbrella Street. Entry to the rum and chocolate factories is included.`,
          `${link(101)}: ${blogFrom(101)}, ${hours(101)}. The old town, the factories and the workshops, then a Dominican lunch at a table, with time to enjoy it, before the pink street and Umbrella Street.`,
          `${link(107)}: ${blogFrom(107)}, ${hours(107)}. The landmarks, then a harness, a helmet and a zip line circuit over the hills outside the city.`,
          `${link(110)}: ${blogFrom(110)}, ${hours(110)}. The landmarks, then the trails outside town on ATVs that seat two, two of you to each. An ATV each costs extra, paid in cash on the day.`,
          `${link(113)}: ${blogFrom(113)}, ${hours(113)}. The Damajagua waterfalls first, then the landmarks.`,
        ],
      },
      {
        type: 'p',
        text: 'The city tour with the cable car up Mount Isabel de Torres is not taking bookings while [the cable car is closed for a rebuild](/blog/puerto-plata-cable-car), planned to last into early 2028.',
      },
      { type: 'h2', text: 'What is larimar?' },
      {
        type: 'p',
        text: 'Larimar is a blue stone found only in the Dominican Republic. On the city tour and the tour with lunch you stop at workshops where it is cut and polished, along with amber, and at the Dominican Amber Museum.',
      },
      { type: 'h2', text: 'Good to know' },
      {
        type: 'p',
        text: `The city tour and the tour with lunch take children from age ${youngest(106) === youngest(101) ? youngest(106) : `${youngest(106)} and ${youngest(101)}`}. Every one of these tours comes with bottled water, soft drinks and a taste of mamajuana, the Dominican drink, and a guide who speaks English or Spanish, with French on request. Wear comfortable clothes.`,
      },
      { type: 'p', text: `${pickup(CITY)} ${CRUISE} ${BOOK_AND_CANCEL}` },
      {
        type: 'faq',
        items: [
          {
            q: 'How long is a Puerto Plata city tour?',
            a: `${cap(hours(106))} for the city tour and ${hours(101)} with lunch. With the zip line it takes ${hours(107)}, with the double ATV ${hours(110)}, and with the Damajagua waterfalls ${hours(113)}.`,
          },
          {
            q: 'How much is a Puerto Plata city tour?',
            a: `${link(106, 'The city tour')} is ${pickedUpIn(106, 'puerto_plata', orList(towns(CITY)))}. Two people pay ${blogPrice(106, 2)} in all, ${blogShare(106, 2)} each. With lunch it is ${blogFrom(101)}.`,
          },
          {
            q: 'What is Umbrella Street in Puerto Plata?',
            a: 'A street in Puerto Plata hung with open umbrellas in bright colours. The city tour and the tour with lunch both end there and on Paseo de Doña Blanca, the pink street.',
          },
          {
            q: 'Can cruise passengers take a Puerto Plata city tour?',
            a: "Yes. Every city tour picks you up just outside the Amber Cove or Taino Bay terminal, and the day is planned around your ship's all-aboard time: put it in the note when you book.",
          },
          {
            q: 'Is the Puerto Plata city tour private?',
            a: `Yes. Every one is ${PRIVATE}.`,
          },
        ],
      },
    ],
  }),

  /*
   * The cable car guide (rewritten Dec 12 2026). Puerto Plata's cable car has been out of service since mid-2024 for a
   * full rebuild, and our two tours that rode it are paused (lib/tour-pause), so this guide says when it is expected
   * back, what is at the top, and what to do in the city meanwhile. Its facts are dated and sourced below; update it
   * when the cable car reopens, and lift the pause only with copy that says what the tours do then.
   */
  tourPost({
    slug: 'puerto-plata-cable-car',
    title: 'Puerto Plata Cable Car: Closed for a Rebuild, Reopening Planned for 2028',
    seoTitle: 'Is the Puerto Plata Cable Car Open? The 2028 Rebuild',
    excerpt: "Puerto Plata's cable car up Mount Isabel de Torres has been closed since mid-2024. Rebuilding began in October 2026, and reopening is planned for early 2028.",
    category: 'Guides',
    image: '/media/partners/lasanc/cable-car/01.webp',
    updatedAt: '2026-12-12',
    relatedSlugs: ['puerto-plata-itinerary', 'puerto-plata-city-tour', 'damajagua-waterfalls-puerto-plata'],
    body: [
      {
        type: 'p',
        text: "No. Puerto Plata's cable car, the Teleférico that climbs Mount Isabel de Torres from the edge of the city, has been out of service since mid-2024, when it was closed for safety so that the whole system could be replaced. Rebuilding began on October 3, 2026, and the government plans to reopen it in the first quarter of 2028. Until then no cable car runs to the summit, and our two tours that rode it are not taking bookings.",
      },
      { type: 'h2', text: 'When will the Puerto Plata cable car reopen?' },
      {
        type: 'p',
        text: 'The plan is the first quarter of 2028. A consortium that includes the Austrian cable car maker Doppelmayr is replacing the cable, the drives, the controls, the stations and the cabins, in 18 to 20 months of work from October 2026. The new line is to have two panoramic cabins for 55 passengers each, where the old ones held 18 to 20, and a ride of 5 to 6 minutes. Dates like these can slip, so we will update this guide when it opens.',
      },
      { type: 'h2', text: 'What is at the top of Mount Isabel de Torres?' },
      {
        type: 'p',
        text: 'The summit, about 800 m (some 2,600 ft) above the city, has a statue of Christ the Redeemer looking out over the bay, and botanical gardens. The mountain is a protected natural monument. On a clear day the view takes in the whole city, the harbour and the coast.',
      },
      { type: 'h2', text: 'Can you still get to the top?' },
      {
        type: 'p',
        text: 'When the cable car closed in 2024, the mountain was to stay open to visitors by road. None of our tours goes up while the cable car is closed, and we have not checked the road ourselves, so ask locally before you set out.',
      },
      { type: 'h2', text: 'What to do in Puerto Plata instead' },
      {
        type: 'p',
        text: `The old town is at the foot of the mountain. ${link(106, 'Our private city tour')} takes in the Malecón, Fortaleza San Felipe, the cathedral, the Amber Museum and Umbrella Street, with a lookout over the city, in ${hours(106)} for ${blogFrom(106)}. For a day of climbing and jumping, [the Damajagua waterfalls](/blog/damajagua-waterfalls-puerto-plata) are inland from the city, and [our itinerary for 3, 5 or 7 days](/blog/puerto-plata-itinerary) puts the coast's other sights in order.`,
      },
      { type: 'p', text: `${pickup([106])} ${CRUISE}` },
      {
        type: 'faq',
        items: [
          {
            q: 'Is the Puerto Plata cable car open?',
            a: 'No. It has been closed since mid-2024 for a full rebuild. Work began on October 3, 2026, and reopening is planned for the first quarter of 2028.',
          },
          {
            q: 'When will the Puerto Plata cable car reopen?',
            a: 'The government plans to reopen it in the first quarter of 2028, after 18 to 20 months of work that began on October 3, 2026.',
          },
          {
            q: 'Why did the Puerto Plata cable car close?',
            a: 'For safety. In June 2024 its operators announced that it would close so that the whole system, from the cable to the cabins, could be replaced rather than repaired.',
          },
          {
            q: 'How high is Mount Isabel de Torres?',
            a: 'About 800 m (some 2,600 ft) above Puerto Plata. A statue of Christ the Redeemer and botanical gardens stand on the summit.',
          },
          {
            q: 'When did the Puerto Plata cable car open?',
            a: 'In 1975. Before it closed, the ride from the city to the summit took about 8 minutes.',
          },
        ],
      },
      {
        type: 'sources',
        items: [
          { label: 'Diario Libre, June 6, 2024: the cable car to close for a new system', url: 'https://www.diariolibre.com/actualidad/nacional/2024/06/06/cerraran-teleferico-de-puerto-plata-y-haran-otro-nuevo/2746829' },
          { label: 'Diario Libre, March 30, 2026: the rebuild announced', url: 'https://www.diariolibre.com/economia/turismo/2026/03/30/anuncian-rehabilitacion-del-teleferico-de-puerto-plata-por-us20-mm/3486816' },
          { label: 'El Atlántico, October 3, 2026: work begins, 18 months to finish', url: 'https://elatlantico.do/index.php/2026/10/03/gobierno-y-consorcio-doma-inician-reconstruccion-del-teleferico-de-puerto-plata-garantizan-conclusion-en-18-meses/' },
          { label: 'Inmobiliario.do, October 5, 2026: the new cabins and the first quarter of 2028', url: 'https://inmobiliario.do/en/the-puerto-plata-cable-car-starts-construction-with-cabins-for-55-people-and-reopening-planned-for-the-first-quarter-of-2028/' },
          { label: 'Arecoa, August 20, 2026: 18 to 20 months of work', url: 'https://www.arecoa.com/destinos/2026/08/20/teleferico-de-puerto-plata-sera-reconstruido-por-consorcio-doma-en-18-a-20-meses/' },
          { label: 'Gobernación de Puerto Plata: the summit, its statue and gardens', url: 'https://gobernacionpuertoplata.gob.do/turismo/' },
          { label: 'Law 202-04 on protected areas, article 37: Loma Isabel de Torres, a natural monument', url: 'https://drlawyer.com/espanol/leyes/ley-202-04-sectorial-de-areas-protegidas/' },
        ],
      },
    ],
  }),

  tourPost({
    slug: 'atv-and-buggy-tours-puerto-plata',
    title: 'ATV and Buggy Tours in Puerto Plata: Mud, Rivers and Your Own Guide',
    seoTitle: 'ATV and Buggy Tours in Puerto Plata',
    excerpt: 'Quads and buggies on the dirt tracks and river crossings outside Puerto Plata: an ATV of your own, a buggy for two, or a double ATV with the city or Damajagua.',
    category: 'Adventure',
    image: '/media/partners/lasanc/atv-single/02.webp',
    relatedSlugs: ['damajagua-waterfalls-puerto-plata', 'puerto-plata-city-tour', 'puerto-plata-shore-excursions'],
    body: [
      {
        type: 'p',
        text: `The countryside outside Puerto Plata is dirt tracks, mud and shallow river crossings, and we have ${inWords(RIDES.length)} ways to ride it. ${link(103)} gives each rider an ATV of their own and a helmet, with a safety briefing and a guide on the trail, in ${hours(103)}, for ${pickedUpIn(103, 'puerto_plata', orList(towns(RIDES)))}.`,
      },
      {
        type: 'p',
        text: `Prefer a seat and a steering wheel? ${link(105)} puts two of you in one buggy for ${hours(105)}, at ${blogFrom(105)}${blogNotPerHead(105)}.`,
      },
      { type: 'h2', text: 'ATV or buggy: which should you choose?' },
      {
        type: 'p',
        text: 'On an ATV you sit astride and steer with handlebars, and on the trail ride every rider has one of their own. A buggy has two seats side by side and a steering wheel: one of you drives and the other rides. Either way, expect to come back muddy.',
      },
      { type: 'h2', text: `${cap(inWords(RIDES.length))} ways to ride outside Puerto Plata` },
      {
        type: 'list',
        items: [
          `${link(103)}: ${blogFrom(103)}, ${hours(103)}. Your own ATV and a helmet, a safety briefing and a guide, on dirt tracks, through mud and across shallow rivers. Riders from ${ageRange(103)}.`,
          `${link(105)}: ${blogFrom(105)}, ${hours(105)}. A two-seat buggy and helmets, a guide leading the way and a stop along the route. Ages ${ageRange(105)}. A four-seat buggy is available for families: ask when you book.`,
          `${link(110)}: ${blogFrom(110)}, ${hours(110)}. The old town with your guide first, then the trails on ATVs that seat two, two of you to each. An ATV each costs extra, paid in cash on the day.`,
          `${link(112)}: ${blogFrom(112)}, ${hours(112)}. The Damajagua waterfalls first, then two of you share a two-seat ATV on the trails. Ages ${ageRange(112)}, and not suitable during pregnancy.`,
        ],
      },
      {
        type: 'p',
        text: `${twoOrMore(RIDES, 'Each is for two or more guests.')} All ${inWords(RIDES.length)} are ${PRIVATE}, with bottled water and soft drinks on board.`.trim(),
      },
      { type: 'h2', text: 'What should you wear and bring?' },
      {
        type: 'p',
        text: 'Closed shoes, clothes you do not mind getting muddy, sunglasses and sunscreen. For the Damajagua day, bring swimwear and a change of clothes, a towel, water shoes or trainers that can get wet, a waterproof phone case and sunscreen, with closed shoes for the ATV.',
      },
      { type: 'h2', text: 'How do pickup and booking work?' },
      { type: 'p', text: `${pickup(RIDES)} ${CRUISE} ${BOOK_AND_CANCEL}` },
      {
        type: 'faq',
        items: [
          {
            q: 'How much is an ATV tour in Puerto Plata?',
            a: `${link(103, 'The ATV trail ride')} is ${pickedUpIn(103, 'puerto_plata', orList(towns(RIDES)))}. Two riders pay ${blogPrice(103, 2)} in all, ${blogShare(103, 2)} each.`,
          },
          {
            q: 'Can two people share an ATV?',
            a: `On ${link(110, 'the city tour with a double ATV')} and ${link(112, 'Damajagua with a double ATV')}, yes: the ATVs seat two, and two of you share each one. On ${link(103, 'the ATV trail ride')} every rider has an ATV of their own.`,
          },
          {
            q: 'How old do you have to be to ride an ATV in Puerto Plata?',
            a: `On the ATV trail ride, riders must be aged ${ageRange(103)}. The buggy takes guests aged ${ageRange(105)}, and the Damajagua and ATV day guests aged ${ageRange(112)}.`,
          },
          {
            q: 'Will I get muddy?',
            a: 'Yes. The trails run through mud and shallow rivers, so wear closed shoes and clothes you do not mind getting muddy.',
          },
          {
            q: 'Can I ride an ATV from a cruise ship?',
            a: `Yes. The ATV trail ride takes ${hours(103)}, and it picks you up just outside the Amber Cove or Taino Bay terminal, with the day planned around your ship's all-aboard time: put it in the note when you book.`,
          },
        ],
      },
    ],
  }),
]

/**
 * The tour each tour post books (Dec 12 2026): the post page shows it as a card with its price, length and pickup, and
 * links its page, so a reader who came for Damajagua can book Damajagua without hunting for it. A slug that is not a
 * tour post, or a tour that is not in the catalogue, fails the build here.
 */
export const BLOG_TOUR_CARDS: Record<string, number> = {
  'damajagua-waterfalls-puerto-plata': 104,
  'puerto-plata-shore-excursions': 106,
  'puerto-plata-city-tour': 106,
  'puerto-plata-cable-car': 106,
  'atv-and-buggy-tours-puerto-plata': 103,
}
for (const [slug, id] of Object.entries(BLOG_TOUR_CARDS)) {
  if (!TOUR_POSTS.some((p) => p.slug === slug)) throw new Error(`BLOG_TOUR_CARDS names a post ${slug} that is not a tour post`)
  tour(id)
  if (isTourPaused(id)) throw new Error(`BLOG_TOUR_CARDS books tour ${id} from ${slug}, and it is paused (lib/tour-pause)`)
}
