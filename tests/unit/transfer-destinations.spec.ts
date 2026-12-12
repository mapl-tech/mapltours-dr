import { describe, test, expect } from 'vitest'
import {
  DESTINATIONS,
  ZONES,
  searchDestinations,
  getTransferPrice,
  type TransferAirport,
  type TransferZone,
} from '../../lib/airport-transfers'
import { AIRPORT_CODES } from '../../lib/airports'
import card from '../../lib/ride-card.json'
import partnerStatus from '../../lib/partner-status.json'

/**
 * The destination table sells real rides, so the two things that would hurt
 * are a duplicate id (a quote pointing at the wrong hotel) and a rate below
 * what the driver charges for that zone (a booking taken at a loss). Neither
 * is visible by reading the card (lib/ride-card.json, built by
 * scripts/build-ride-card.mts from our ride partner's zones and the hotels in
 * them: 208 rows, one per hotel and airport it is sold from), so they are
 * asserted here.
 */

const byZone = (z: TransferZone) => DESTINATIONS.filter((d) => d.zone === z)
const zones = Object.keys(ZONES) as TransferZone[]

describe('the table itself', () => {
  test('ids are unique', () => {
    const ids = DESTINATIONS.map((d) => d.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('no two entries are the same place twice from one airport', () => {
    // Ids being unique is not enough: the list is swept from a partner's
    // listing that spells resorts in several ways, so the same hotel can
    // arrive twice under two ids and appear twice in the dropdown. Compare
    // the names with the chrome that varies between listings removed
    // ("Hotel", "Resort & Spa", "All Inclusive", "Adults Only") while keeping
    // the town, because two resorts of one brand can differ by their town
    // alone (Riu Palace Bávaro and Riu Palace Macao, on the card before Dec 10
    // 2026, were two hotels, not one). A hotel sold from four airports has a
    // row per airport, so the rule holds per airport.
    const chrome = new Set([
      'hotel', 'hotels', 'resort', 'resorts', 'spa', 'the', 'a', 'and', 'all',
      'inclusive', 'adults', 'only', 'by', 'dominican', 'republic', 'ltd', 'luxury',
    ])
    const key = (name: string) =>
      name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/\(.*?\)/g, ' ')
        .split(/[^a-z0-9]+/)
        .filter((w) => w && !chrome.has(w))
        .sort()
        .join(' ')

    const seen = new Map<string, string>()
    for (const d of DESTINATIONS) {
      const k = `${d.airport} ${key(d.name)}`
      expect(seen.has(k), `${d.name} from ${d.airport} duplicates ${seen.get(k)}`).toBe(false)
      seen.set(k, d.name)
    }
  })

  test('one hotel is one name, province and area, with one row per airport it is sold from', () => {
    const byHotel = new Map<string, typeof DESTINATIONS>()
    for (const d of DESTINATIONS) if (d.hotelId) byHotel.set(d.hotelId, [...(byHotel.get(d.hotelId) ?? []), d])
    // 43 north-coast hotels (Dec 12 2026: the three old Riu names left), each with its 4 rows, and 24 area rows: 196.
    expect(DESTINATIONS).toHaveLength(196)
    expect(byHotel.size).toBe(43)
    let multi = 0
    for (const [hotel, rows] of Array.from(byHotel.entries())) {
      expect(new Set(rows.map((r) => r.name)).size, hotel).toBe(1)
      expect(new Set(rows.map((r) => r.parish)).size, hotel).toBe(1)
      expect(new Set(rows.map((r) => r.area)).size, hotel).toBe(1)
      expect(new Set(rows.map((r) => r.airport)).size, hotel).toBe(rows.length)
      if (rows.length > 1) multi++
    }
    // Every north-coast hotel is sold from all four airports: Puerto Plata, Santiago, Santo Domingo and Punta Cana.
    expect(multi).toBe(43)
    expect(byHotel.get('senator-puerto-plata-spa-resort')!.map((d) => d.id)).toEqual([
      'pop-senator-puerto-plata-spa-resort', 'sti-senator-puerto-plata-spa-resort', 'sdq-senator-puerto-plata-spa-resort', 'puj-senator-puerto-plata-spa-resort',
    ])
  })

  test('every destination has a zone the table knows, and its airport and area are the zone\'s', () => {
    for (const d of DESTINATIONS) {
      expect(ZONES[d.zone], d.id).toBeTruthy()
      expect(d.airport, d.id).toBe(ZONES[d.zone].airport)
      expect(d.area, d.id).toBe(ZONES[d.zone].area)
      expect(d.zone, d.id).toBe(`${d.airport}:${d.area}`)
      // The airport is part of the id: the same resort from Santo Domingo is another ride.
      expect(d.id.startsWith(`${d.airport.toLowerCase()}-`), d.id).toBe(true)
      if (d.hotelId) expect(d.id, d.id).toBe(`${d.airport.toLowerCase()}-${d.hotelId}`)
    }
  })

  test('every destination prices a real quote', () => {
    for (const d of DESTINATIONS) {
      expect(getTransferPrice(d.id, 'one_way')).toBeGreaterThan(0)
      expect(getTransferPrice(d.id, 'round_trip')).toBeGreaterThan(0)
    }
  })
})

describe('rates make sense against their zone', () => {
  test('no rate sits below the cheapest quoted rate in its zone', () => {
    for (const z of zones) {
      const quoted = byZone(z).filter((d) => !d.estimated).map((d) => d.baseRate)
      if (quoted.length === 0) continue
      const floor = Math.min(...quoted)
      for (const d of byZone(z)) {
        expect(
          d.baseRate,
          `${d.name} (zone ${z}) is under the zone's cheapest quoted rate`,
        ).toBeGreaterThanOrEqual(floor)
      }
    }
  })

  test('an estimate is never cheaper than a quote in the same zone', () => {
    // Estimates are guesses; a guess that undercuts a real quote is the one
    // that loses money on every booking it takes.
    for (const z of zones) {
      const quoted = byZone(z).filter((d) => !d.estimated).map((d) => d.baseRate)
      if (quoted.length === 0) continue
      const ceiling = Math.max(...quoted)
      const guessed = byZone(z).filter((d) => d.estimated && d.id.endsWith('-other'))
      for (const d of guessed) {
        expect(d.baseRate, `${d.name} should sit at the top of zone ${z}`).toBeGreaterThanOrEqual(ceiling)
      }
    }
  })

  test('a row is an estimate exactly while the ride partner\'s rates are samples (the two checks above run on every row once they are agreed)', () => {
    // The card's flag and lib/partner-status.json say the same thing, and the
    // deploy guard refuses a build until the partner's rates are agreed.
    expect(card.sample).toBe(partnerStatus.rates.rides.state !== 'agreed')
    for (const d of DESTINATIONS) expect(d.estimated === true, d.id).toBe(card.sample)
    // Dec 10 2026: Lasanc's public fares as samples. Dec 12 2026: the owner accepted them as the rates the site sells
    // at, until Lasanc sends net rates (lib/partner-status.json).
    expect(partnerStatus.rates.rides.state).toBe('agreed')
    expect(card.sample).toBe(false)
  })

  test('every row costs its area\'s fare from its airport: the card prices by area, not by hotel', () => {
    for (const d of DESTINATIONS) {
      expect(d.baseRate, d.id).toBe(ZONES[d.zone].baseRate)
      expect(d.extraPerPerson, d.id).toBe(ZONES[d.zone].extraPerPerson)
    }
  })

  test('from each airport, no area undercuts the one nearest it', () => {
    // Not a ladder from area to area (a longer drive may cost the same), but
    // nothing an airport sells may cost less than the area its own road ends
    // in: Sosúa from POP (10–15 min). From Santiago, Santo Domingo and Punta
    // Cana several areas tie on the top of the range the card shows (75 min,
    // 3½ hrs, 5½ hrs), and the first of them in the card's order, Puerto Plata
    // city, stands for them.
    const nearest: Record<string, TransferZone> = {}
    for (const code of AIRPORT_CODES) {
      const from = zones.filter((z) => ZONES[z].airport === code)
      expect(from.length, code).toBeGreaterThan(0)
      const near = from.reduce((a, b) => (ZONES[b].driveMaxMin < ZONES[a].driveMaxMin ? b : a))
      nearest[code] = near
      for (const z of from) {
        expect(ZONES[z].baseRate, `${z} undercuts ${near}`).toBeGreaterThanOrEqual(ZONES[near].baseRate)
      }
    }
    expect(nearest).toEqual({
      POP: 'POP:sosua', STI: 'STI:puerto-plata', SDQ: 'SDQ:puerto-plata', PUJ: 'PUJ:puerto-plata',
    })
    // Today one fare covers every area from an airport: our ride partner's public fare per vehicle (Dec 10 2026).
    const fares = Object.fromEntries(AIRPORT_CODES.map((code) => [code, Array.from(new Set(zones.filter((z) => ZONES[z].airport === code).map((z) => ZONES[z].baseRate)))]))
    expect(fares).toEqual({ POP: [50], STI: [110], SDQ: [220], PUJ: [460] })
  })

  test('every area a guest might arrive in has one fallback row, from each airport that sells it', () => {
    // The point of the type-ahead: a hotel we have never heard of still gets
    // the right zone through its area.
    for (const z of zones) {
      const others = byZone(z).filter((d) => d.id.endsWith('-other'))
      expect(others.map((d) => d.id), `zone ${z}`).toEqual([`${ZONES[z].airport.toLowerCase()}-${ZONES[z].area}-other`])
      expect(others[0].name).toBe(`Other hotel or villa, ${ZONES[z].label}`)
      expect(others[0].hotelId).toBeNull()
    }
  })
})

describe('closed and rebuilding properties', () => {
  test('the Dominican card carries no reopening label yet (our ride partner\'s list names none)', () => {
    expect(DESTINATIONS.filter((d) => d.reopens)).toEqual([])
  })

  test('are listed, findable and quotable like any other (a made-up label on a real row)', () => {
    // Guests book transfers months ahead of a reopening, so a property that
    // is shut today is still the right pickup point for their date. The list
    // neither hides them nor labels them.
    const d = DESTINATIONS.find((x) => x.id === 'pop-barcelo-puerto-plata')!
    const fare = getTransferPrice(d.id, 'one_way')
    d.reopens = 'Q1 2027'
    try {
      expect(DESTINATIONS.filter((x) => x.reopens)).toEqual([d])
      expect(getTransferPrice(d.id, 'one_way')).toBe(fare)
      expect(fare).toBeGreaterThan(0)
      expect(searchDestinations(d.name).some((r) => r.id === d.id)).toBe(true)
      expect(searchDestinations(d.name, 40, d.airport).some((r) => r.id === d.id)).toBe(true)
    } finally {
      delete d.reopens
    }
  })

  test('a reopening date, where recorded, is readable for the operator', () => {
    for (const d of DESTINATIONS.filter((x) => x.reopens)) {
      expect(d.reopens, `${d.name} has an unreadable reopening label`)
        .toMatch(/^(\d{1,2} \w{3} \d{4}|Q[1-4] \d{4}|\d{4})$/)
    }
  })
})

describe('the type-ahead finds what guests actually type', () => {
  const names = (q: string, airport?: TransferAirport) => searchDestinations(q, 40, airport).map((d) => d.name)

  test('a partial brand name, with or without its accents', () => {
    expect(names('viva wyndham').length).toBeGreaterThan(0)
    expect(names('viva wyndham').every((n) => /^Viva .* by Wyndham$/.test(n))).toBe(true)
    expect(names('barcelo puerto', 'POP')[0]).toContain('Barceló Puerto Plata')
    // Guests rarely type the accent: "barcelo" and "Barceló" are the same search.
    expect(names('barcelo')).toEqual(names('Barceló'))
    expect(names('barcelo').length).toBeGreaterThan(0)
    expect(names('barcelo').every((n) => n.startsWith('Barceló'))).toBe(true)
  })

  test('the airport the guest flies into decides which rows are offered', () => {
    const ids = (q: string, airport?: TransferAirport) => searchDestinations(q, 40, airport).map((d) => d.id)
    // "Riu" is the old name of two hotels at Maimón (Senator since 2017): both, from the airport chosen.
    expect(ids('riu', 'POP').sort()).toEqual(['pop-playabachata-resort', 'pop-senator-puerto-plata-spa-resort'])
    expect(ids('riu', 'SDQ').sort()).toEqual(['sdq-playabachata-resort', 'sdq-senator-puerto-plata-spa-resort'])
    // Without an airport, every airport's row of the hotel is offered, the old name's own hotel first:
    // "riu bachata" is Senator Puerto Plata, ahead of Playabachata, which both words also hit.
    expect(ids('riu bachata').slice(0, 4)).toEqual(['pop-senator-puerto-plata-spa-resort', 'sti-senator-puerto-plata-spa-resort', 'sdq-senator-puerto-plata-spa-resort', 'puj-senator-puerto-plata-spa-resort'])
    expect(ids('riu merengue', 'POP')).toEqual(['pop-playabachata-resort'])
    // Bávaro, near Punta Cana airport, is not on the card from any airport (Dec 10 2026: the north coast only).
    expect(ids('bavaro', 'PUJ')).toEqual([])
    expect(ids('bavaro')).toEqual([])
  })

  test('a resort found under another name it is sold under', () => {
    // Our ride partner sells The Tropical as its own place; it is one of the
    // resorts inside Lifestyle Holidays at Cofresí, and the card keeps the
    // name as an alias of that row (NAME_ALIASES), not in its name.
    expect(names('the tropical', 'POP')[0]).toBe('Lifestyle Holidays Vacation Resort')
    expect(names('tropical at lifestyle holidays', 'POP')[0]).toBe('Lifestyle Holidays Vacation Resort')
  })

  test('words in any order', () => {
    expect(names('holidays tropical', 'POP')[0]).toBe('Lifestyle Holidays Vacation Resort')
    expect(names('dorada costa waves', 'POP')[0]).toBe('Iberostar Waves Costa Dorada')
  })

  test('punctuation does not have to be typed', () => {
    // The ampersand in "Beach & Reef", the comma in "Tucan Apartments,
    // Costambar" and the accent in "Cofresí" are exactly what a guest leaves
    // out. (No name on the north-coast card carries an apostrophe.)
    expect(names('casa marina beach reef', 'POP')[0]).toBe('Casa Marina Beach & Reef')
    expect(names('ahnvee resort sports', 'POP')[0]).toBe('Ahnvee Resort & Sports')
    expect(names('tucan apartments costambar', 'POP')[0]).toBe('Tucan Apartments, Costambar')
    expect(names('cofresi palm beach spa', 'POP')[0]).toBe('Cofresí Palm Beach & Spa Resort')
    expect(DESTINATIONS.filter((d) => /['’]/.test(d.name))).toEqual([])
  })

  test('a town lists its own places first, fallback last among them', () => {
    // "Cofresí" also matches every place in the area through its label
    // "Cofresí & Costambar"; those belong below the hotels named for it.
    const cofresi = searchDestinations('cofresi', 40, 'POP')
    expect(cofresi.length).toBeGreaterThan(5)
    const named = cofresi.filter((d) => /cofres[ií]/i.test(d.name) && !d.id.endsWith('-other'))
    expect(named.map((d) => d.id)).toEqual(['pop-cofresi-eagle-village', 'pop-cofresi-palm-beach-and-spa-resort', 'pop-edificio-coral-cofresi'])
    expect(cofresi.slice(0, named.length)).toEqual(named)
    expect(cofresi.every((d) => d.area === 'cofresi')).toBe(true)
    expect(cofresi[cofresi.length - 1].id).toBe('pop-cofresi-other')
  })

  test('nonsense finds nothing rather than everything', () => {
    expect(searchDestinations('zzzzz')).toHaveLength(0)
  })

  test('an empty query offers the list', () => {
    expect(searchDestinations('').length).toBeGreaterThan(0)
  })
})

describe('the type-ahead forgives what phones produce', () => {
  const ids = (q: string, airport?: TransferAirport) => searchDestinations(q, 40, airport).map((d) => d.id)
  const first = (q: string, airport?: TransferAirport) => searchDestinations(q, 40, airport)[0]?.name ?? ''
  /** The Riu complex at Maimón under today's names (Senator since 2017; the old rows left the card on Dec 12 2026). */
  const RIU_NOW = ['Playabachata Resort', 'Senator Puerto Plata Spa Resort']

  test('a one-letter typo still finds the brand', () => {
    // "Riu" is the complex at Maimón Senator bought in 2017: a typo of it still finds its two hotels by today's names.
    expect(RIU_NOW).toContain(first('Rui', 'POP'))
    expect(first('barclo', 'POP')).toMatch(/^Barceló/)
    expect(first('iberstar', 'POP')).toMatch(/^Iberostar/)
    expect(first('ocidental', 'POP')).toBe('Occidental Allegro Playa Dorada')
    expect(first('viva tangarine', 'POP')).toMatch(/^Viva Tangerine/)
  })

  test('a typo never pollutes an exact list', () => {
    // A three-letter token has to start a word: "bar" (Barceló) is inside
    // "Costambar" and "Cabarete", and "ali" (Alicia) inside "Agualina" and
    // "Bali Hai". "riu" and its typo "Rui" list the two hotels of the Riu complex (their names since 2017), nothing else.
    for (const airport of [undefined, 'SDQ'] as const) {
      for (const q of ['riu', 'Rui']) {
        const r = searchDestinations(q, 40, airport)
        expect(r.length, `${q} ${airport}`).toBeGreaterThan(0)
        expect(r.every((d) => RIU_NOW.includes(d.name)), `${q} ${airport}`).toBe(true)
      }
      const bar = searchDestinations('bar', 40, airport)
      expect(bar.length, `bar ${airport}`).toBeGreaterThan(0)
      expect(bar.every((d) => d.name.startsWith('Barceló')), `bar ${airport}`).toBe(true)
      const ali = searchDestinations('ali', 40, airport)
      expect(ali[0]?.name, `ali ${airport}`).toBe('Alicia Beach Hotel')
      expect(ali.some((d) => d.area === 'cabarete'), `ali ${airport}`).toBe(false)
    }
    expect(ids('riu', 'SDQ').sort()).toEqual(['sdq-playabachata-resort', 'sdq-senator-puerto-plata-spa-resort'])
  })

  test('filler words are ignored', () => {
    expect(RIU_NOW).toContain(first('the riu hotel', 'POP'))
    expect(first('riu resorts merengue', 'POP')).toBe('Playabachata Resort')
    expect(RIU_NOW).toContain(first('hotel riu', 'POP'))
  })

  test('a former name, kept in brackets on the card, finds the row', () => {
    // Our ride partner lists every hotel by its current name, so no row on the
    // north-coast card carries a former name yet (Dec 10 2026). A made-up one,
    // on a real hotel's four rows, shows that the search reads it.
    expect(DESTINATIONS.filter((d) => /\(/.test(d.name))).toEqual([])
    const rows = DESTINATIONS.filter((d) => d.hotelId === 'vh-gran-ventana-beach-resort')
    expect(rows).toHaveLength(4)
    const real = rows[0].name
    for (const d of rows) d.name = `${real} (formerly Zelvora Beach Club)`
    try {
      expect(first('zelvora beach club', 'POP')).toMatch(/^VH Gran Ventana Beach Resort/)
      expect(first('zelvora club', 'SDQ')).toMatch(/^VH Gran Ventana Beach Resort/)
      expect(ids('zelvora beach club')).toEqual(rows.map((d) => d.id))
    } finally {
      for (const d of rows) d.name = real
    }
  })

  test('a beach or district lists its hotels', () => {
    expect(ids('malecon', 'POP')).toContain('pop-aparta-hotel-lomar')
    expect(ids('long beach', 'POP')).toContain('pop-aparta-hotel-lomar')
    expect(ids('taino bay', 'POP')).toContain('pop-aparta-hotel-lomar')
    expect(ids('costa dorada', 'POP')).toContain('pop-vh-gran-ventana-beach-resort')
    expect(ids('bergantin', 'POP')).toContain('pop-iberostar-waves-costa-dorada')
    expect(ids('costambar', 'POP')).toContain('pop-cofresi-eagle-village')
    expect(ids('amber cove', 'POP')).toContain('pop-senator-puerto-plata-spa-resort')
    expect(ids('playa alicia', 'POP')).toContain('pop-casa-marina-beach-and-reef')
    expect(ids('encuentro', 'POP')).toContain('pop-viva-tangerine-by-wyndham')
    expect(ids('kite beach', 'POP')).toContain('pop-agualina-kite-resort')
    // One word, as guests write it.
    expect(ids('playadorada', 'POP')).toContain('pop-occidental-allegro-playa-dorada')
    // Punta Cana, one word or two, is where a flight may land, not a place we drive to (Dec 10 2026).
    expect(ids('puntacana', 'PUJ')).toEqual([])
    expect(ids('punta cana', 'PUJ')).toEqual([])
  })

  test('a resort sold from four airports is found by name from each, and costs that airport\'s area fare', () => {
    // Iberostar Waves Costa Dorada, Playa Dorada, worked out by hand:
    //   Puerto Plata, US$50 a way:  (50 x 1.15 + 0.30) / 0.963 = 60.02, so $61;
    //                               round trip 50 x 1.8 = 90: (90 x 1.15 + 0.30) / 0.963 = 107.79, so $108.
    //   Santiago, US$110:           (110 x 1.15 + 0.30) / 0.963 = 131.67, so $132;
    //                               round trip 198: (198 x 1.15 + 0.30) / 0.963 = 236.76, so $237.
    //   Santo Domingo, US$220:      (220 x 1.15 + 0.30) / 0.963 = 263.03, so $264;
    //                               round trip 396: (396 x 1.15 + 0.30) / 0.963 = 473.21, so $474.
    //   Punta Cana, US$460:         (460 x 1.15 + 0.30) / 0.963 = 549.64, so $550;
    //                               round trip 828: (828 x 1.15 + 0.30) / 0.963 = 989.10, so $990.
    const want: Record<string, [number, number]> = { POP: [61, 108], STI: [132, 237], SDQ: [264, 474], PUJ: [550, 990] }
    expect(Object.keys(want)).toEqual([...AIRPORT_CODES])
    for (const [airport, [oneWay, roundTrip]] of Object.entries(want) as Array<[TransferAirport, [number, number]]>) {
      const id = `${airport.toLowerCase()}-iberostar-waves-costa-dorada`
      for (const q of ['Iberostar Waves Costa Dorada', 'iberostar waves dorada', 'Iberostar Waves Costa Dorada, Puerto Plata, Dominican Republic']) {
        expect(searchDestinations(q, 40, airport)[0]?.id, `${q} from ${airport}`).toBe(id)
      }
      expect(ids('costa dorada', airport), airport).toContain(id)
      for (const trip of ['one_way', 'round_trip'] as const) {
        for (let pax = 1; pax <= 8; pax++) {
          expect(getTransferPrice(id, trip, pax), `${id} ${trip}, ${pax}`).toBe(getTransferPrice(`${airport.toLowerCase()}-playa-dorada-other`, trip, pax))
        }
      }
      expect(getTransferPrice(id, 'one_way', 4)).toBe(oneWay)
      expect(getTransferPrice(id, 'round_trip', 4)).toBe(roundTrip)
    }
    // Bayahibe's Iberostar left the card with its area (Dec 10 2026): not sold from any airport.
    expect(ids('Iberostar Selection Hacienda Dominicus')).toEqual([])
    expect(ids('Iberostar Selection Hacienda Dominicus', 'PUJ')).toEqual([])
  })

  test('a villa or Airbnb guest is offered the area rows of the airport they fly into', () => {
    for (const q of ['airbnb', 'villa', 'private villa', 'apartment']) {
      for (const airport of AIRPORT_CODES) {
        const r = searchDestinations(q, 40, airport)
        expect(r.map((d) => d.id), `${q} from ${airport}`).toEqual(
          zones.filter((z) => ZONES[z].airport === airport).map((z) => `${airport.toLowerCase()}-${ZONES[z].area}-other`),
        )
      }
      // Before an airport is chosen: area rows only, as many as the list shows.
      const all = searchDestinations(q)
      expect(all.length).toBe(Math.min(40, zones.length))
      expect(all.every((d) => d.id.endsWith('-other'))).toBe(true)
    }
  })

  test('a short exact name beats a longer one that starts the same way', () => {
    // "BlueBay Villas Doradas" starts the way "Blue JackTar" does, and
    // "Apartamentos Esmeralda" the way "Aparta Hotel Lomar" does.
    expect(first('blue', 'POP')).toBe('Blue JackTar')
    expect(first('aparta', 'POP')).toBe('Aparta Hotel Lomar')
    // From every airport at once the card runs zone by zone (each airport's
    // Playa Dorada rows in turn), so only the ranking puts all four Blue
    // JackTar rows before the first BlueBay one.
    expect(ids('blue')).toEqual([
      'pop-blue-jacktar', 'sti-blue-jacktar', 'sdq-blue-jacktar', 'puj-blue-jacktar',
      'pop-bluebay-villas-doradas', 'sti-bluebay-villas-doradas', 'sdq-bluebay-villas-doradas', 'puj-bluebay-villas-doradas',
    ])
  })

  test('before anything is typed, the popular resorts come first, then the areas', () => {
    const r = searchDestinations('')
    expect(r[0].id).toBe('pop-senator-puerto-plata-spa-resort')
    // Each from its home airport, Puerto Plata's, the nearest to every hotel we serve.
    expect(r.slice(0, 9).map((d) => d.id)).toEqual([
      'pop-senator-puerto-plata-spa-resort', 'pop-lifestyle-holidays-vacation-resort',
      'pop-iberostar-waves-costa-dorada', 'pop-viva-heavens-by-wyndham',
      'pop-cooee-at-grand-paradise-playa-dorada', 'pop-vh-gran-ventana-beach-resort', 'pop-casa-marina-beach-and-reef',
      'pop-viva-tangerine-by-wyndham', 'pop-playabachata-resort',
    ])
    expect(r[9].id.endsWith('-other')).toBe(true)
    // From Santiago: its popular resorts, then its area rows.
    expect(searchDestinations('', 40, 'STI').slice(0, 15).map((d) => d.id)).toEqual([
      'sti-senator-puerto-plata-spa-resort', 'sti-lifestyle-holidays-vacation-resort',
      'sti-iberostar-waves-costa-dorada', 'sti-viva-heavens-by-wyndham',
      'sti-cooee-at-grand-paradise-playa-dorada', 'sti-vh-gran-ventana-beach-resort', 'sti-casa-marina-beach-and-reef',
      'sti-viva-tangerine-by-wyndham', 'sti-playabachata-resort',
      'sti-puerto-plata-other', 'sti-playa-dorada-other', 'sti-cofresi-other', 'sti-maimon-other', 'sti-sosua-other', 'sti-cabarete-other',
    ])
  })

  test('towns are still browsed in table order, not by whoever starts with the town', () => {
    // "Playabachata Resort" starts with "playa"; the list keeps the card's order (Playa Dorada before Maimón).
    expect(first('playa', 'POP')).toBe('Cooee at Grand Paradise Playa Dorada')
    expect(first('puerto plata', 'POP')).toBe('Aparta Hotel Lomar')
  })
})

/**
 * Dec 1 2026, on MAPL Tours Jamaica: a guest searched for her resort by its
 * full name, found nothing although it was on the card, and priced her ride
 * through the map instead. The last pass finds a row whose own name is inside
 * what was typed; it must never offer a different hotel first, nor one in
 * another town. Here a guest has chosen the airport first, so each search is
 * that airport's.
 */
describe('a full name from a booking finds the row', () => {
  const ids = (q: string, airport?: TransferAirport) => searchDestinations(q, 40, airport).map((d) => d.id)

  test('the names guests paste', () => {
    expect(ids('Viva Heavens by Wyndham, A Trademark All Inclusive', 'POP')).toEqual(['pop-viva-heavens-by-wyndham'])
    expect(ids('Viva Tangerine by Wyndham, A Trademark Adults All Inclusive', 'POP')).toEqual(['pop-viva-tangerine-by-wyndham'])
    expect(ids('Iberostar Waves Costa Dorada - All Inclusive Family Resort', 'POP')).toEqual(['pop-iberostar-waves-costa-dorada'])
    // A former name pasted as the booking site writes it is the hotel it became (Riu Bachata is Senator's since 2017).
    expect(ids('Hotel Riu Bachata - All Inclusive 24h', 'POP')).toEqual(['pop-senator-puerto-plata-spa-resort'])
    // Riu Mambo left the card (what it became is not confirmed): nothing, so the guest books Maimón's "Other" row.
    expect(ids('Hotel Riu Mambo - All Inclusive 24h', 'POP')).toEqual([])
    expect(ids('VH Gran Ventana Beach Resort All Inclusive Family Rooms', 'POP')).toEqual(['pop-vh-gran-ventana-beach-resort'])
    expect(ids('Senator Puerto Plata Spa Resort - All Inclusive Family Resort', 'SDQ')).toEqual(['sdq-senator-puerto-plata-spa-resort'])
    // Before the airport is chosen: that hotel from every airport that sells it, and nothing else.
    expect(ids('Viva Heavens by Wyndham, A Trademark All Inclusive')).toEqual([
      'pop-viva-heavens-by-wyndham', 'sti-viva-heavens-by-wyndham', 'sdq-viva-heavens-by-wyndham', 'puj-viva-heavens-by-wyndham',
    ])
  })

  test('the most specific row wins, and a town in the name is not what decides it', () => {
    expect(ids('Sunscape Puerto Plata All Inclusive Adults Kids Club', 'POP')).toEqual(['pop-sunscape-puerto-plata'])
    expect(ids('Emotions by Hodelpa Puerto Plata All Inclusive Kids Club', 'POP')).toEqual(['pop-emotions-by-hodelpa-puerto-plata'])
    expect(ids('Occidental Allegro Playa Dorada Kids Club', 'POP')).toEqual(['pop-occidental-allegro-playa-dorada'])
    expect(ids('Riu Bachata All Inclusive Adults', 'POP')).toEqual(['pop-senator-puerto-plata-spa-resort'])
    expect(ids('Riu Merengue All Inclusive Kids Club', 'POP')).toEqual(['pop-playabachata-resort'])
  })

  test('a resort\'s own name with the region after it is that resort, not its sibling named for the region', () => {
    // Booking sites and our ride partner's own list write a north-coast
    // resort as "<name>, Puerto Plata". Riu Bachata's guest must not be
    // offered a resort named for the region (Barceló, Sunscape or Senator
    // Puerto Plata) in its place.
    const wrong: string[] = []
    const r0 = ids('Riu Bachata Adults Only Puerto Plata', 'POP')
    if (r0.join() !== 'pop-senator-puerto-plata-spa-resort') wrong.push(`Riu Bachata Adults Only Puerto Plata: ${r0.join(', ') || 'nothing'}`)
    const hotels = DESTINATIONS.filter((x) => x.airport === 'POP' && !x.id.endsWith('-other'))
    expect(hotels).toHaveLength(43)
    for (const d of hotels) {
      const r = searchDestinations(`${d.name}, Puerto Plata`, 40, 'POP')
      if (r.length && r[0].id !== d.id) wrong.push(`${d.name}, Puerto Plata: ${r[0].name}${r.some((x) => x.id === d.id) ? '' : ' (and not offered at all)'}`)
    }
    expect(wrong).toEqual([])
  })

  test('a brand alone, or a place we do not serve, finds nothing', () => {
    expect(ids('Sandals Royal Barbados')).toEqual([])
    expect(ids('Holiday Inn Express Higüey')).toEqual([])
    // Santiago is an airport we meet flights at, not a place we drive to.
    expect(ids('Hilton Garden Inn Santiago de los Caballeros', 'STI')).toEqual([])
    expect(ids('Hilton Garden Inn Santiago de los Caballeros')).toEqual([])
    // Barceló is on the card in Playa Dorada, not in Bávaro, which left the card on Dec 10 2026.
    expect(ids('Barceló Bávaro Palace', 'PUJ')).toEqual([])
    expect(ids('Barceló Bávaro Palace')).toEqual([])
    // Two places that cannot both be true.
    expect(ids('Riu Bachata Adults Only Bávaro', 'PUJ')).toEqual([])
    expect(ids('Riu Bachata Adults Only Bávaro')).toEqual([])
    // Punta Cana and "Dominicana" are places too (Dec 10 2026): these resorts are in Bávaro, and offered the brand's
    // north-coast hotel five hours away, from Punta Cana airport or with no airport.
    for (const q of ['Iberostar Waves Punta Cana', 'Iberostar Waves Dominicana', 'Riu Bachata Adults Only Punta Cana', 'Barceló Punta Cana', 'Viva Heavens Punta Cana']) {
      expect(ids(q, 'PUJ'), q).toEqual([])
      expect(ids(q), q).toEqual([])
    }
    // The country's full name says nothing about which place: the hotel is still found.
    expect(ids('Riu Bachata, Puerto Plata, República Dominicana', 'POP')).toEqual(['pop-senator-puerto-plata-spa-resort'])
    expect(ids('Casa Marina Beach & Reef Sosúa República Dominicana', 'POP')[0]).toBe('pop-casa-marina-beach-and-reef')
    expect(ids('Iberostar Waves Costa Dorada', 'POP')).toEqual(['pop-iberostar-waves-costa-dorada'])
  })

  test('every row, under three booking-site suffixes, is found first or not at all', () => {
    const suffixes = [', An Autograph Collection All-Inclusive Resort - Adults Only', ' Resort & Spa Adults Only Dominican Republic', ' Luxury Collection by Marriott']
    const unnamed: string[] = []
    const wrong: string[] = []
    for (const d of DESTINATIONS) {
      if (d.id.endsWith('-other')) continue
      for (const s of suffixes) {
        const r = searchDestinations(d.name + s, 40, d.airport)
        if (r.length === 0) { unnamed.push(d.id); continue }
        if (r[0].id !== d.id) wrong.push(`${d.name}${s} from ${d.airport}: ${r[0].id}`)
      }
    }
    // Names that are one word and filler, a town and filler, or a number:
    // still found by their plain name, never guessed from a longer one.
    // (Alicia Beach Hotel is a town and filler: "Alicia" is Sosúa's Playa Alicia, "Beach" a place word.)
    expect({ wrong, unnamed: Array.from(new Set(unnamed)).sort() }).toEqual({
      wrong: [],
      unnamed: [
        'pop-alicia-beach-hotel', 'pop-areca-hotel', 'pop-dominican-dream-villas-resort', 'pop-playabachata-resort',
        'puj-alicia-beach-hotel', 'puj-areca-hotel', 'puj-dominican-dream-villas-resort', 'puj-playabachata-resort',
        'sdq-alicia-beach-hotel', 'sdq-areca-hotel', 'sdq-dominican-dream-villas-resort', 'sdq-playabachata-resort',
        'sti-alicia-beach-hotel', 'sti-areca-hotel', 'sti-dominican-dream-villas-resort', 'sti-playabachata-resort',
      ],
    })
  }, 60_000)

  test('a hotel name with another town after it is never offered', () => {
    // Towns on the island we do not serve.
    const towns = ['Higüey', 'Nagua', 'Constanza']
    for (const d of DESTINATIONS) {
      if (d.id.endsWith('-other')) continue
      for (const town of towns) {
        expect(searchDestinations(`${d.name} Adults Only ${town}`, 40, d.airport), `${d.name} … ${town}`).toEqual([])
      }
    }
    // Before an airport is chosen (an assistant's search): every row of a hotel asks the same question, so once per name.
    for (const name of Array.from(new Set(DESTINATIONS.filter((d) => !d.id.endsWith('-other')).map((d) => d.name)))) {
      for (const town of towns) {
        expect(searchDestinations(`${name} Adults Only ${town}`), `${name} … ${town}, no airport`).toEqual([])
      }
    }
  }, 60_000)
})

/**
 * Nov 13 2026 (MAPL Tours Jamaica): in November the hotel pages, the fare
 * tables, llms.txt and the agents' tools were still saying "reopens 25 Aug
 * 2026". A reopening label is said only while its date is ahead.
 */
describe('a reopening date that has passed is no longer said', () => {
  const at = (iso: string) => new Date(iso)
  test('a day: said through that day on the local clock, not after', async () => {
    const { reopensAhead } = await import('../../lib/airport-transfers')
    expect(reopensAhead('25 Aug 2026', at('2026-08-25T12:00:00Z'))).toBe('25 Aug 2026')
    // 11:59 pm on the 25th, local time (UTC-4), is 03:59 UTC on the 26th.
    expect(reopensAhead('25 Aug 2026', at('2026-08-26T03:59:00Z'))).toBe('25 Aug 2026')
    expect(reopensAhead('25 Aug 2026', at('2026-08-26T04:00:00Z'))).toBeNull()
    expect(reopensAhead('25 Aug 2026', at('2026-11-13T12:00:00Z'))).toBeNull()
    expect(reopensAhead('1 Dec 2026', at('2026-11-13T12:00:00Z'))).toBe('1 Dec 2026')
  })
  test('a quarter and a year: said to the end of each', async () => {
    const { reopensAhead } = await import('../../lib/airport-transfers')
    expect(reopensAhead('Q1 2027', at('2027-04-01T03:59:00Z'))).toBe('Q1 2027')
    expect(reopensAhead('Q1 2027', at('2027-04-01T04:00:00Z'))).toBeNull()
    expect(reopensAhead('2027', at('2028-01-01T03:59:00Z'))).toBe('2027')
    expect(reopensAhead('2027', at('2028-01-01T04:00:00Z'))).toBeNull()
  })
  test('nothing recorded says nothing, and a label in another shape is said as written', async () => {
    const { reopensAhead } = await import('../../lib/airport-transfers')
    expect(reopensAhead(undefined)).toBeNull()
    expect(reopensAhead('')).toBeNull()
    expect(reopensAhead('early 2027', at('2030-01-01T00:00:00Z'))).toBe('early 2027')
  })
  test('every label on the rate card is in a shape this reads', async () => {
    const { reopensAhead, DESTINATIONS } = await import('../../lib/airport-transfers')
    for (const d of DESTINATIONS.filter((x) => x.reopens)) {
      // Far enough ahead that every dated label has passed: only an unreadable one would survive.
      expect(reopensAhead(d.reopens, at('2040-01-01T00:00:00Z')), `${d.name}: "${d.reopens}"`).toBeNull()
    }
  })
})
