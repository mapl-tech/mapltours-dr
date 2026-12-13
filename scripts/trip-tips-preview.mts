/**
 * Renders every trip tip for realistic, fictional guests so the copy and the
 * layout can be read before anything is sent. Writes <key>.html and
 * <key>.txt (plus a variant or two where a second context changes the
 * email) to the directory given as the first argument, or to
 * TRIP_TIPS_PREVIEW_DIR, or ./trip-tips-previews.
 *
 *   npx tsx scripts/trip-tips-preview.mts /path/to/previews
 *
 * Pure: sends nothing. The names, flights and the unsubscribe link are made
 * up; the hotels and tours are real rate-card and catalogue entries, so every
 * fare and price is the site's own number. The photos are read from this
 * repo's public/media/partners/lasanc/email-tips/ (the HTML's
 * TIPS_MEDIA_BASE is swapped for that folder), so a preview shows them before
 * they are deployed, which the deploy guard refuses until our partner grants
 * permission.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildTip, TIPS_MEDIA_BASE, type TipContext, type TipKey } from '../lib/trip-tips/emails'

const dir = resolve(process.argv[2] ?? process.env.TRIP_TIPS_PREVIEW_DIR ?? 'trip-tips-previews')
mkdirSync(dir, { recursive: true })
const localMedia = `${pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), '../public/media/partners/lasanc/email-tips')).href}/`

const base = {
  unsubscribeUrl: 'https://mapltoursdr.com/api/trip-tips/unsubscribe?e=preview%40example.com&t=preview-token',
}

/** Maya has not booked anything. */
const prospect: TipContext = { ...base, track: 'PROSPECT', firstName: 'Maya' }

/** Jordan booked a round trip from Puerto Plata airport to a Playa Dorada resort, two travelling. */
const ride: TipContext = {
  ...base,
  track: 'RIDE',
  firstName: 'Jordan',
  hotel: 'Iberostar Waves Costa Dorada',
  zone: 'POP:playa-dorada',
  arrival: { date: '2026-11-14', time: '13:40', flight: 'DL 1234' },
  departure: { date: '2026-11-21', time: '09:15', flight: 'DL 1235' },
  passengers: 2,
}

/** Rosa booked an arrival from Santiago airport to a Sosúa hotel, six travelling, no ride home. */
const rideSantiago: TipContext = {
  ...base,
  track: 'RIDE',
  firstName: 'Rosa',
  hotel: 'Casa Marina Beach & Reef',
  zone: 'STI:sosua',
  arrival: { date: '2027-03-01', time: '00:05', flight: 'B6 2105' },
  departure: null,
  passengers: 6,
}

/** Priya booked one tour picked up at a Sosúa hotel, which every airport serves (the tour's pickup is t1's hotel), three people, no ride yet. */
const tourOne: TipContext = {
  ...base,
  track: 'TOUR',
  firstName: 'Priya',
  hotel: 'Casa Marina Beach & Reef',
  zone: null,
  tours: [{ title: 'Damajagua Falls: Climb, Jump & Slide', date: '2026-12-03', experienceId: 104, travelers: 3 }],
  passengers: 3,
}

/** Sam booked two tours and no hotel we can price, so t1 falls back to the airport table. */
const tourTwo: TipContext = {
  ...base,
  track: 'TOUR',
  firstName: 'Sam',
  hotel: null,
  zone: null,
  tours: [
    { title: 'Countryside Buggy Ride for Two', date: '2026-12-10', experienceId: 105, travelers: 2 },
    { title: 'Monkey Park & Plantation', date: '2026-12-08', experienceId: 108, travelers: 2 },
  ],
  passengers: 2,
}

/** Lee comes in on a cruise ship and booked the city tour with lunch, picked up at the Amber Cove terminal. */
const tourCruise: TipContext = {
  ...base,
  track: 'TOUR',
  firstName: 'Lee',
  hotel: 'Amber Cove Cruise Port',
  zone: null,
  tours: [{ title: 'Puerto Plata City Tour with Lunch', date: '2026-12-12', experienceId: 101, travelers: 2 }],
  passengers: 2,
}

/** Alex booked the ride to a Playa Dorada resort and the city tour. */
const bothOne: TipContext = {
  ...base,
  track: 'BOTH',
  firstName: 'Alex',
  hotel: 'Iberostar Waves Costa Dorada',
  zone: 'POP:playa-dorada',
  arrival: { date: '2027-01-09', time: '11:05', flight: 'AA 0987' },
  departure: { date: '2027-01-16', time: '08:30', flight: 'AA 0988' },
  tours: [{ title: 'Puerto Plata City Tour', date: '2027-01-11', experienceId: 106, travelers: 2 }],
  passengers: 2,
}

/** Chris booked an arrival-only ride from Santiago airport to Sosúa and two tours; no first name on file. */
const bothTwo: TipContext = {
  ...base,
  track: 'BOTH',
  firstName: null,
  hotel: 'Casa Marina Beach & Reef',
  zone: 'STI:sosua',
  arrival: { date: '2027-02-20', time: '16:25', flight: 'WS 2700' },
  departure: null,
  tours: [
    { title: 'Damajagua Falls, Zip Line & Lunch', date: '2027-02-24', experienceId: 111, travelers: 4 },
    { title: 'ATV Trail Ride in Puerto Plata', date: '2027-02-22', experienceId: 103, travelers: 4 },
  ],
  passengers: 4,
}

/** Sam booked only the ride home from a Maimón resort, and the monkey park the week before it. */
const bothHome: TipContext = {
  ...base,
  track: 'BOTH',
  firstName: 'Sam',
  hotel: 'Senator Puerto Plata Spa Resort',
  zone: 'POP:maimon',
  arrival: null,
  departure: { date: '2026-11-12', time: '09:15', flight: 'AA 456' },
  tours: [{ title: 'Monkey Park & Plantation', date: '2026-11-08', experienceId: 108, travelers: 2 }],
  passengers: 2,
}

/** Dana booked the Damajagua falls and city tour for a party of 6 (priced online, one vehicle) and 9 (a quote), picked up at a Maimón resort. */
const party = (n: number): TipContext => ({
  ...base,
  track: 'TOUR',
  firstName: 'Dana',
  hotel: 'Senator Puerto Plata Spa Resort',
  passengers: n,
  tours: [{ title: 'Damajagua Falls + Puerto Plata City Tour', date: '2026-12-12', experienceId: 113, travelers: n }],
})

const renders: Array<[string, TipKey, TipContext]> = [
  ['p1_ride_costs', 'p1_ride_costs', prospect],
  ['p2_tours', 'p2_tours', prospect],
  ['p3_before_you_land', 'p3_before_you_land', prospect],
  ['p4_booking_rules', 'p4_booking_rules', prospect],
  ['r1_before_you_fly', 'r1_before_you_fly', ride],
  ['r1_before_you_fly--santiago', 'r1_before_you_fly', rideSantiago],
  ['r2_week_before', 'r2_week_before', ride],
  ['t1_airport_ride', 't1_airport_ride', tourOne],
  ['t1_airport_ride--no-hotel-two-tours', 't1_airport_ride', tourTwo],
  ['t1_airport_ride--cruise', 't1_airport_ride', tourCruise],
  ['t1_airport_ride--party-of-6', 't1_airport_ride', party(6)],
  ['t1_airport_ride--party-of-9', 't1_airport_ride', party(9)],
  ['t2_week_before_tour', 't2_week_before_tour', tourOne],
  ['t2_week_before_tour--two-tours', 't2_week_before_tour', tourTwo],
  ['t2_week_before_tour--cruise', 't2_week_before_tour', tourCruise],
  ['b1_before_you_fly', 'b1_before_you_fly', bothOne],
  ['b1_before_you_fly--two-tours', 'b1_before_you_fly', bothTwo],
  ['b2_week_before', 'b2_week_before', bothOne],
  ['b2_week_before--two-tours', 'b2_week_before', bothTwo],
  ['b2_week_before--ride-home-only', 'b2_week_before', bothHome],
]

const index: string[] = []
for (const [name, key, ctx] of renders) {
  const t = buildTip(key, ctx)
  writeFileSync(join(dir, `${name}.html`), t.html.split(TIPS_MEDIA_BASE).join(localMedia))
  writeFileSync(join(dir, `${name}.txt`), `Subject: ${t.subject}\nPreheader: ${t.preheader}\n\n${t.text}`)
  const words = t.text.split(/\s+/).filter(Boolean).length
  const photos = Array.from(t.html.matchAll(/<img src="[^"]*\/([a-z-]+\.jpg)"/g)).map((m) => m[1]).join(', ')
  index.push(`${name.padEnd(38)} ${String(Buffer.byteLength(t.html)).padStart(6)} B html  ${String(words).padStart(4)} words  "${t.subject}"  [${photos}]`)
}
console.log(`Wrote ${renders.length} previews to ${dir}\n${index.join('\n')}`)
