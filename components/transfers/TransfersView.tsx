'use client'

import { Fragment, useMemo, useState, useId, isValidElement, cloneElement, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { getImageProps } from 'next/image'
import { HotelDetails, HotelTop, type HotelIntro } from './HotelIntro'
import {
  Plane,
  MapPin,
  Clock,
  ShieldCheck,
  Mail,
  Check,
  ArrowUpDown,
  ArrowLeftRight,
} from 'lucide-react'
import {
  DESTINATIONS,
  ZONES,
  ZONE_ORDER,
  buildQuote,
  type TransferTripType,
  type TransferZone,
  zoneFromPrice,
  zonePriceRange,
  getTransferPrice,
  getDestination,
  MAX_TRANSFER_PASSENGERS,
} from '@/lib/airport-transfers'
import { useTransfersCart } from '@/lib/transfers-cart'
import { trackViewItem, trackLead } from '@/lib/analytics'
import { useI18n } from '@/lib/i18n'
import PlacePicker, { airportCodeOf, airportId, type PlaceOffer } from './PlacePicker'
import { AIRPORTS, AIRPORT_CODES, isAirportCode, type AirportCode } from '@/lib/airports'
import PlaceFinder from './PlaceFinder'
import { pricedAsLine, type PlaceOnRide } from '@/lib/unlisted-place'
import FareTables from './FareTables'
import HotelDirectory from './HotelDirectory'
import Arrow, { RouteText } from '@/components/ui/Arrow'
import {
  TRANSFER_FAQS as FAQS,
} from '@/lib/airport-transfers-content'
import ReviewCarousel from '@/components/ReviewCarousel'
import PickupQuote from './PickupQuote'
import type { AreaLink } from '@/lib/transfer-areas'

/* High-intent shortcut routes, these are the searches that convert. Click
   one and the quote calculator preselects, then we scroll the user there
   so they can hit "Book" in two taps. Prices are read from the live ZONES
   table so they stay in sync with rate changes. */
const POPULAR_ROUTES: Array<{
  destinationId: string
  label: string
  /** SEO + screen-reader copy for the long-tail keyword */
  searchPhrase: string
}> = [
  { destinationId: 'pop-vh-gran-ventana-beach-resort', label: 'POP → Playa Dorada', searchPhrase: 'Puerto Plata airport to Playa Dorada private transfer' },
  { destinationId: 'pop-casa-marina-beach-and-reef', label: 'POP → Sosúa', searchPhrase: 'Puerto Plata airport to Sosúa transfer' },
  { destinationId: 'pop-viva-tangerine-by-wyndham', label: 'POP → Cabarete', searchPhrase: 'Puerto Plata airport to Cabarete transfer' },
  { destinationId: 'pop-riu-bachata', label: 'POP → Maimón', searchPhrase: 'Puerto Plata airport to Maimón and Amber Cove transfer' },
  { destinationId: 'sti-vh-gran-ventana-beach-resort', label: 'STI → Playa Dorada', searchPhrase: 'Santiago airport to Puerto Plata transfer' },
  { destinationId: 'sdq-vh-gran-ventana-beach-resort', label: 'SDQ → Playa Dorada', searchPhrase: 'Santo Domingo airport to Puerto Plata transfer' },
]

/** A zone's drive without its airport, to follow a place name: "about 25 min", "20–25 min". */
const driveIn = (z: TransferZone) => {
  const d = (ZONES[z]?.duration ?? '').replace(/ from [A-Z]{3}$/, '')
  return d.charAt(0).toLowerCase() + d.slice(1)
}
/** True while every area from this airport has one fare, one way and round trip; the route guide says so only then. */
const oneFareFrom = (code: AirportCode) => {
  const zones = ZONE_ORDER.filter((z) => ZONES[z].airport === code)
  const fares = (t: TransferTripType) => new Set(zones.flatMap((z) => { const r = zonePriceRange(z, t); return [r.min, r.max] }))
  return zones.length > 0 && fares('one_way').size === 1 && fares('round_trip').size === 1
}

/**
 * The route guide, in two columns from 1024px: Puerto Plata's airport, then the three farther ones. Each drive is the
 * rate card's; each fare is the round trip to the named hotel (getTransferPrice, as checkout prices it). A sentence
 * that holds only while one fare covers an airport's areas is printed only while it does.
 */
const ROUTE_GUIDE: Array<{ id: string; heading: string; travel: string; destinationId: string; body: string }> = [
  {
    id: 'pop-to-playa-dorada',
    heading: 'Puerto Plata airport (POP) to Playa Dorada and the city',
    travel: `Playa Dorada ${driveIn('POP:playa-dorada')}, the city ${driveIn('POP:puerto-plata')}`,
    destinationId: 'pop-vh-gran-ventana-beach-resort',
    body: "Playa Dorada's resorts share a long beach and a golf course just east of Puerto Plata, with Costa Dorada next door and the city's Malecón and old town a few minutes further west. The fare is per vehicle, so four travelers pay what one does, and your driver is waiting at arrivals with your name.",
  },
  {
    id: 'pop-to-sosua',
    heading: 'Puerto Plata airport (POP) to Sosúa and Cabarete',
    travel: `Sosúa ${driveIn('POP:sosua')}, Cabarete ${driveIn('POP:cabarete')}`,
    destinationId: 'pop-casa-marina-beach-and-reef',
    body: "Puerto Plata's airport sits between Sosúa and the town, so Sosúa is minutes away, Cabarete a little further east, and Playa Dorada and Cofresí to the west. Flying into Santiago instead? Choose Santiago (STI) in the quote card.",
  },
  {
    id: 'pop-to-cofresi-and-maimon',
    heading: 'Puerto Plata airport (POP) to Cofresí and Maimón',
    travel: `Cofresí ${driveIn('POP:cofresi')}, Maimón ${driveIn('POP:maimon')}`,
    destinationId: 'pop-riu-bachata',
    body: 'West of the city are the Lifestyle resort at Cofresí and the Riu hotels at Maimón, beside the Amber Cove cruise terminal: the farthest hotels from the airport, on the other side of Puerto Plata.'
      + (oneFareFrom('POP') ? ' The fare from POP is the same as to the beaches nearer the airport.' : ''),
  },
  {
    id: 'sti-to-puerto-plata',
    heading: 'Santiago airport (STI) to the north coast',
    travel: `Playa Dorada ${driveIn('STI:playa-dorada')}, Sosúa ${driveIn('STI:sosua')}`,
    destinationId: 'sti-vh-gran-ventana-beach-resort',
    body: 'Cibao International Airport in Santiago is on the other side of the mountains from Puerto Plata. If your flight lands there, your driver meets you at arrivals for the drive over the hills to the coast'
      + (oneFareFrom('STI') ? ', and every hotel we serve is on the same fare from Santiago.' : '.'),
  },
  {
    id: 'sdq-to-puerto-plata',
    heading: 'Santo Domingo airport (SDQ) to Puerto Plata',
    travel: `Playa Dorada ${driveIn('SDQ:playa-dorada')}`,
    destinationId: 'sdq-vh-gran-ventana-beach-resort',
    body: 'Las Américas airport serves the capital on the south coast, so the ride north crosses the country. Book the round trip and the ride back to your flight is set from the time it departs.',
  },
  {
    id: 'puj-to-puerto-plata',
    heading: 'Punta Cana airport (PUJ) to Puerto Plata',
    travel: `Playa Dorada ${driveIn('PUJ:playa-dorada')}`,
    destinationId: 'puj-vh-gran-ventana-beach-resort',
    body: 'Landing in Punta Cana and staying on the north coast? This is the longest ride we drive, right across the island in a private air-conditioned minivan, with comfort stops along the way.',
  },
]

/** The drive to a destination, as its zone states it, without the airport ("25–35 min"). */
const driveOf = (destinationId: string) => {
  const d = getDestination(destinationId)
  return d ? ZONES[d.zone].duration.replace(/ from [A-Z]{3}$/, '') : ''
}

/** Text that names one of our airports: its code, or the word "airport". */
const AIRPORT_TEXT = new RegExp(`\\b(${AIRPORT_CODES.join('|')})\\b|\\bairport\\b`, 'i')

/**
 * The areas the hero quotes, all from Puerto Plata airport (the nearest to every hotel we serve), and the strip
 * says so: a fare without its airport misleads (Dec 5 2026). Areas with the same fare are named together, so the
 * strip never repeats one figure three times: today one fare covers every area from POP.
 */
const HERO_AIRPORT: AirportCode = 'POP'

/**
 * The hero's photograph, as MAPL Tours Jamaica's rides page has one (owner, Dec 12 2026: "I need a image onn the right
 * like the Jamaica site"; until then an airports panel stood here, the rides pages having carried no photograph since
 * Dec 5). The Playa Dorada coast from the air (Adobe Stock 185272100, licensed): resort roofs and palms behind a curving
 * beach, the reef in turquoise water. A 4:5 cut of the stock photo, the beach running down it as Jamaica's coast road
 * runs down its own. Adobe Stock's free library has no road on this coast, and no other aerial of it.
 */
const HERO_IMAGE = {
  src: '/media/partners/adobe-stock/playa-dorada-coast-aerial-portrait.webp',
  alt: 'The coast at Playa Dorada, near Puerto Plata, from the air: resort roofs and palms behind a curving beach, and the reef in turquoise water.',
}
// Shown from 901px only (see the hero below), so it is sized for that column.
const heroImageProps = getImageProps({
  src: HERO_IMAGE.src,
  alt: HERO_IMAGE.alt,
  fill: true,
  sizes: '520px',
  style: { objectFit: 'cover' },
}).props
// A 1x1 transparent GIF: the source a hidden picture picks, so a phone fetches nothing.
const EMPTY_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
/** "20–25 min": the drive from POP to Playa Dorada as the ride card gives it, for the photo's caption. */
const HERO_PHOTO_DRIVE = (ZONES['POP:playa-dorada']?.duration ?? '').replace(/ from [A-Z]{3}$/, '')
const HERO_AREAS: { zone: TransferZone; label: string }[] = [
  { zone: 'POP:sosua', label: 'Sosúa' },
  { zone: 'POP:playa-dorada', label: 'Playa Dorada' },
  { zone: 'POP:cabarete', label: 'Cabarete' },
]
const listAnd = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** The hero's fares: each distinct one-way fare, cheapest first, with the areas it takes you to. */
const HERO_FARES: { fare: number; labels: string[] }[] = (() => {
  const byFare = new Map<number, string[]>()
  for (const h of HERO_AREAS) {
    const fare = zoneFromPrice(h.zone, 'one_way')
    if (fare > 0) byFare.set(fare, [...(byFare.get(fare) ?? []), h.label])
  }
  return Array.from(byFare.entries()).sort((a, b) => a[0] - b[0]).map(([fare, labels]) => ({ fare, labels }))
})()

/** The lowest one-way fare from an airport, for the hero's airport list. */
function airportFrom(code: AirportCode): number {
  const fares = DESTINATIONS.filter((d) => d.airport === code).map((d) => getTransferPrice(d.id, 'one_way') ?? 0).filter((n) => n > 0)
  return fares.length ? Math.min(...fares) : 0
}

// Mercy's branch passed an hourly illustrative activity feed here. This
// surface renders the real aggregates from /api/transfers/activity instead
// (LiveActivityLine); fabricated counts were purged by owner instruction.

/**
 * `initialDestinationId` seeds the route picker from the SERVER, for the
 * per-resort landing pages at /transfers/<Resort>. The ?to= deep link below
 * still works and still wins for anything that uses it; this is the same
 * preselection for a URL that carries the resort in its PATH instead of its
 * query string, so a Google Ads final URL can be a real page rather than a
 * redirect. Both guard on getDestination, so an unknown id simply does nothing.
 */
export default function TransfersView({ initialDestinationId, hotelDirectory = false, areas, hotel }: {
  initialDestinationId?: string
  /** /transfers lists every hotel page under the rate card; the hotel pages themselves do not. */
  hotelDirectory?: boolean
  /** The area pages (/transfers/to/<area>), listed above the hotels in that directory (worked out on the server by
   *  app/transfers/page from lib/transfer-areas, so this client bundle never loads the area rules). */
  areas?: AreaLink[]
  /** Set on a hotel page: its own top (components/transfers/HotelIntro) replaces the generic hero, and its details
   *  follow the quote card. Same change as MAPL Tours Jamaica's, Dec 5 2026. */
  hotel?: HotelIntro
} = {}) {
  const router = useRouter()
  const addQuote = useTransfersCart((s) => s.addQuote)
  // Two formatters on purpose. formatPrice converts by a hardcoded rate and
  // swaps the symbol, which is right for the indicative "from" prices a
  // visitor browses. formatUsd is the amount Stripe will actually take: the
  // PaymentIntent is created with currency 'usd' whatever the site language,
  // so a quote or a Book button reading "EUR182" promised a currency and a
  // rate MAPL does not charge in.
  const { formatPrice, formatUsd } = useI18n()

  const [destinationId, setDestinationId] = useState<string>(
    initialDestinationId && getDestination(initialDestinationId) ? initialDestinationId : ''
  )
  // The airport the guest flies into: the chosen hotel row's own, else Puerto Plata's, the nearest
  // to every hotel we serve. Every hotel row belongs to one airport (lib/airport-transfers), so
  // choosing a hotel sets it, and choosing another airport moves the hotel to that airport's row for it.
  const [airport, setAirport] = useState<AirportCode>(
    (initialDestinationId && getDestination(initialDestinationId)?.airport) || HERO_AIRPORT
  )
  const chooseAirport = (code: AirportCode) => {
    setAirport(code)
    const cur = destinationId ? getDestination(destinationId) : undefined
    if (!cur || cur.airport === code) return
    // The same hotel from the new airport, if it is sold from there; its area's "Other" row for an
    // unlisted place; otherwise the hotel box empties, and the guest chooses again.
    const same = DESTINATIONS.find((d) => d.airport === code && (cur.hotelId ? d.hotelId === cur.hotelId : d.zone.endsWith(`:${cur.area}`) && d.hotelId === null))
    setDestinationId(same ? same.id : '')
    if (!same) setPlace(null)
  }
  const chooseHotel = (id: string) => {
    setDestinationId(id)
    const d = getDestination(id)
    if (d) setAirport(d.airport)
  }

  // "My hotel isn't listed". Opens "Find where you're staying" (PlaceFinder):
  // the guest's own place, found on Google, priced as the nearest hotel we
  // price within 3 km (lib/unlisted-place). The fare is that hotel's, so the
  // quote below is an ordinary one for it; `place` only says where the driver
  // goes. Too far, off the island, or Google down: the hand-priced request
  // (`askByHand`), which never produces a quote.
  const [notListed, setNotListed] = useState(false)
  const [askByHand, setAskByHand] = useState(false)
  const [place, setPlace] = useState<PlaceOnRide | null>(null)
  const [askForm, setAskForm] = useState({ hotel: '', email: '' })
  // The last thing typed into a hotel box. When the picker finds nothing and
  // the visitor asks for a price, the form opens with it already filled in.
  const [hotelQuery, setHotelQuery] = useState('')
  const [askState, setAskState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [askError, setAskError] = useState<string | null>(null)
  // Honeypot, matching /api/contact's contract. Real people never fill it.
  const [askWebsite, setAskWebsite] = useState('')

  // Deep links (blog resort reviews, ads) preselect the route via ?to=<id>.
  // Read client-side from location so the page stays fully static; runs once
  // after hydration and never overrides a choice the visitor already made.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const to = params.get('to')
    const toDest = to ? getDestination(to) : undefined
    if (toDest && !destinationId) {
      setDestinationId(toDest.id)
      setAirport(toDest.airport)
    } else {
      // ?from=STI: an airport page's link opens the card on that airport.
      const from = (params.get('from') ?? '').toUpperCase()
      if (!destinationId && isAirportCode(from)) setAirport(from)
    }
    // ?find=1: the checkout's "Change place" and "Find it again" land here
    // with the place search open.
    if (params.get('find') === '1') setNotListed(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /**
   * Which end of the journey the guest starts at.
   *
   * Every fare we sell has an airport at one end, so this is a direction rather
   * than a second destination. It used to be INFERRED server-side from whether
   * arrival details were filled in, which meant a guest booking a hotel to
   * airport run had no way to say so and hoped the inference agreed with them.
   * A round-trip always begins at the airport, so the choice only applies to a
   * one-way.
   */
  const [fromAirport, setFromAirport] = useState(true)

  // The two boxes are one direction plus one hotel, never two free places.
  // The airport is always at exactly one end, so the box that does not hold it
  // is offered hotels only, and the box that holds it offers nothing else.
  const pickupValue = fromAirport ? airportId(airport) : destinationId
  const dropoffValue = fromAirport ? destinationId : airportId(airport)
  const pickupOffer: PlaceOffer = fromAirport ? 'airport' : 'hotels'
  const dropoffOffer: PlaceOffer = fromAirport ? 'hotels' : 'airport'

  // A round trip is arrival plus departure, so it always begins at the
  // airport; flipping the direction is a one-way idea only.
  const chooseTripType = (t: TransferTripType) => {
    setTripType(t)
    if (t === 'round_trip') setFromAirport(true)
  }
  const swapDirection = () => {
    if (tripType === 'one_way') setFromAirport((v) => !v)
  }
  // Clearing the airport out of a box means "I start (or finish) somewhere
  // else": the airport moves to the other box on its own and this one waits
  // for a hotel. Clearing a hotel just empties it; the airport stays put.
  // Choosing or clearing a hotel replaces a place found on the map: the guest
  // is going there instead. Moving the airport between the boxes keeps it.
  const onPickupChange = (v: string) => {
    const code = airportCodeOf(v)
    if (code) { setFromAirport(true); chooseAirport(code); return }
    setPlace(null)
    if (v === '') {
      if (fromAirport) setFromAirport(false)
      setDestinationId('')
      return
    }
    revealFare()
    if (tripType === 'round_trip') { chooseHotel(v); return }
    setFromAirport(false)
    chooseHotel(v)
  }
  const onDropoffChange = (v: string) => {
    const code = airportCodeOf(v)
    if (code) { setFromAirport(false); chooseAirport(code); return }
    setPlace(null)
    if (v === '') {
      if (!fromAirport) setFromAirport(true)
      setDestinationId('')
      return
    }
    revealFare()
    setFromAirport(true)
    chooseHotel(v)
  }
  // A place found on the map rides as the hotel it is priced as.
  const onPlacePriced = (p: PlaceOnRide) => {
    setPlace(p)
    chooseHotel(p.hotelId)
    setNotListed(false)
    setAskByHand(false)
    revealFare()
  }
  // What the boxes, the fare line and the shortcut bar call the hotel end.
  const endName = place ? place.name || place.label : ''

  /**
   * Show the fare a hotel pick just produced. On a phone the pick left focus
   * in the hotel box, so the keyboard stayed up, the page hid its sticky Book
   * bar (it hides while a card field has focus) and the price and the Book
   * button sat below the fold: measured at 390x844, the price at y=939 and
   * Book at y=1041 after choosing Sandals Negril. So on a touch screen the box
   * lets go of focus at once (closing the keyboard), focus moves on to Book
   * once the fare has enabled it (so a keyboard or switch user on a tablet
   * carries on from there, not from the top of the page), and only if Book
   * is off screen or under the sticky strip is it brought to the middle. A
   * desktop is left alone: no keyboard covers the page and no sticky strip
   * sits over the button, so moving it would only scroll the hotel box the
   * guest just used out of view (measured at 1440x900).
   */
  const bookRef = useRef<HTMLButtonElement>(null)
  const revealFare = () => {
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: coarse)').matches) return
    const active = document.activeElement
    if (active instanceof HTMLInputElement && active.getAttribute('role') === 'combobox') active.blur()
    // After the list closes, the fare paints and (on a phone) the keyboard
    // has gone, or the measurement below is taken against the wrong screen.
    window.setTimeout(() => {
      const btn = bookRef.current
      if (!btn) return
      if (!btn.disabled && (document.activeElement === document.body || document.activeElement == null)) btn.focus({ preventScroll: true })
      const r = btn.getBoundingClientRect()
      const vv = window.visualViewport
      const bottom = (vv ? vv.offsetTop + vv.height : window.innerHeight) - 104
      const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 56
      if (r.top >= top && r.bottom <= bottom) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      btn.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    }, 350)
  }
  const [tripType, setTripType] = useState<TransferTripType>('round_trip')
  // Starts at 1, matching the tour cart. Transfer fares are per VEHICLE for
  // Parties of 5+ price per person, so passengers now feeds the quote.
  const [passengers, setPassengers] = useState<number>(1)
  // bio.mapltours.com prices a ride with a trip type and a party size and
  // hands both over as ?trip=round-trip|one-way&pax=N next to ?to=. Read once
  // after hydration, like `to`, so the guest lands on the ride they priced.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const trip = p.get('trip')
    if (trip === 'one-way' || trip === 'one_way') setTripType('one_way')
    else if (trip === 'round-trip' || trip === 'round_trip') setTripType('round_trip')
    const pax = Number(p.get('pax'))
    if (Number.isInteger(pax) && pax >= 1 && pax <= 7) setPassengers(pax)
  }, [])

  const quote = useMemo(
    () => (destinationId ? buildQuote(destinationId, tripType, passengers) : null),
    [destinationId, tripType, passengers],
  )

  // The phone's sticky "Booking shortcut" bar must never sit over a field
  // being filled. On a 390px screen it covered the top of the Drop-off box on
  // the first screen, and while the hotel list was open it floated over the
  // list. So it hides while a field in the fare card has focus, and while the
  // card is on screen with no fare yet, when its only job ("Book now", a
  // scroll to this card) is already done. With a fare it stays, as the Book
  // shortcut for a guest who has scrolled on. Starts hidden: on a phone the
  // card is on the first screen, and a bar that flashed in and out would
  // shift the eye for nothing.
  const quoteCardRef = useRef<HTMLDivElement>(null)
  const [cardInView, setCardInView] = useState(true)
  const [cardFieldFocus, setCardFieldFocus] = useState(false)
  useEffect(() => {
    const card = quoteCardRef.current
    if (!card) return
    const isField = (el: EventTarget | null) => el instanceof Element && el.matches('input, select, textarea')
    const onIn = (e: FocusEvent) => { if (isField(e.target)) setCardFieldFocus(true) }
    const onOut = (e: FocusEvent) => {
      if (!(isField(e.relatedTarget) && card.contains(e.relatedTarget as Node))) setCardFieldFocus(false)
    }
    card.addEventListener('focusin', onIn)
    card.addEventListener('focusout', onOut)
    // In view means above the strip the bar itself occupies.
    const io = typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(([entry]) => setCardInView(entry.isIntersecting), { rootMargin: '0px 0px -96px 0px' })
    io?.observe(card)
    return () => {
      card.removeEventListener('focusin', onIn)
      card.removeEventListener('focusout', onOut)
      io?.disconnect()
    }
  }, [])
  const stickyHidden = cardFieldFocus || (!quote && cardInView)

  // A fare seen for a chosen hotel is the transfer equivalent of viewing a
  // product. Once per hotel, not per toggle of trip type or passengers.
  useEffect(() => {
    if (!destinationId) return
    const q = buildQuote(destinationId, 'round_trip', 1)
    if (!q) return
    trackViewItem({
      value: q.priceUsd,
      currency: 'USD',
      items: [{ id: q.destinationId, name: `Airport transfer, ${q.destinationName}`, category: 'transfer round trip', price: q.priceUsd, quantity: 1 }],
    })
  }, [destinationId])

  const handleBook = () => {
    if (!quote) return
    // One transfer per cart: this REPLACES anything already there. Warn first
    // if it is a different ride, so a guest who came back to add a second leg
    // is not silently swapped out of the one they already had.
    const existing = useTransfersCart.getState().items[0]
    // Direction is part of the ride's identity. A guest who booked
    // airport-to-hotel and comes back, taps Swap and books the ride home is
    // building the SAME destination and trip type in the other direction;
    // comparing without direction treated that as the same ride and silently
    // replaced their outbound with the return, and they only found out when
    // one leg of their holiday had no car. The message says which ride is
    // being given up, and that the two legs cannot share a cart.
    const nextFromAirport = tripType === 'round_trip' ? true : fromAirport
    // Legacy carts predate the direction field. The server decides their
    // direction from arrivalAt ALONE: a legacy one-way with an arrival leg is
    // the ride from the airport, and one without is the ride home, whether or
    // not departureAt happens to be filled in. Mirror that exactly; an extra
    // departureAt condition here made the client call a timestamp-less
    // one-way outbound while the server called it homebound, and the swap
    // warning fired (or stayed silent) against the wrong ride.
    const existingFromAirport =
      existing == null
        ? true
        : existing.fromAirport ?? !(existing.tripType === 'one_way' && !existing.arrivalAt)
    // A place found on the map is part of the ride's identity: two villas
    // priced as one hotel are two different rides.
    const samePlace = (existing?.place?.id ?? null) === (place?.id ?? null)
    const existingName = existing ? (existing.place ? existing.place.name || existing.place.label : existing.destinationName) : ''
    const replacing =
      existing &&
      (existing.destinationId !== quote.destinationId ||
        !samePlace ||
        existing.tripType !== quote.tripType ||
        existingFromAirport !== nextFromAirport)
    if (replacing) {
      const oppositeLeg =
        existing.destinationId === quote.destinationId &&
        samePlace &&
        existing.tripType === quote.tripType &&
        existingFromAirport !== nextFromAirport
      const ok = window.confirm(
        oppositeLeg
          ? `Your cart holds the ${existingFromAirport ? 'airport-to-hotel' : 'hotel-to-airport'} ride to ${existingName}. ` +
            `We book one transfer at a time, so this replaces it with the ${nextFromAirport ? 'airport-to-hotel' : 'hotel-to-airport'} ride. ` +
            `Book the other leg separately afterwards, or choose a round trip to cover both. Continue?`
          : `Your cart already holds a transfer to ${existingName}. ` +
            `We book one transfer at a time, so this will replace it. Continue?`,
      )
      if (!ok) return
    }
    addQuote(quote, { fromAirport: nextFromAirport, ...(place ? { place } : {}) })
    // The cart refuses a place that is not priced as this hotel rather than
    // booking the hotel itself; never go on to pay for what it did not take.
    const added = useTransfersCart.getState().items[0]
    if (!added || added.destinationId !== quote.destinationId || (added.place?.id ?? null) !== (place?.id ?? null)) return
    router.push('/transfers/checkout')
  }

  // `focusHotel` puts the cursor in the hotel field as well, so the "Book now"
  // buttons land the visitor ready to type instead of on an empty card. The
  // focus happens inside the tap (iOS only opens the keyboard for a focus that
  // is part of a user gesture) with preventScroll, and the smooth scroll to
  // the card follows.
  const scrollToQuote = (focusHotel = false) => {
    const card = document.getElementById('quote')
    if (focusHotel && card) {
      const boxes = Array.from(card.querySelectorAll<HTMLInputElement>('input[role="combobox"]'))
      // The empty box, else the one that does not hold an airport (any of them: "Gregorio Luperón International Airport (POP)").
      const hotel = boxes.find((b) => !b.value) ?? boxes.find((b) => !AIRPORT_TEXT.test(b.value))
      hotel?.focus({ preventScroll: true })
    }
    card?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Prefill the calculator from a popular-route tile, then scroll the user
  // to the booking card. Two taps from cold land to checkout: tile, then
  // "Book for $X →".
  /* Put the enquiry form back to a blank slate.
     Without this the panel is one-shot: askForm/askState live here rather than
     in the panel, so unmounting the panel preserves them and re-opening the
     unlisted branch renders a success message about a hotel the visitor is no
     longer asking about, with no form to submit a second one. */
  const resetAsk = () => {
    setAskForm({ hotel: '', email: '' })
    setAskState('idle')
    setAskError(null)
  }
  /** Open the "tell us your hotel" form with whatever the visitor typed. */
  const openNotListed = (typed?: string) => {
    setNotListed(true)
    setAskByHand(false)
    setAskState('idle')
    setAskError(null)
    setAskForm({ hotel: (typed ?? hotelQuery).trim(), email: '' })
  }

  /* Ask us to price an unlisted property.
     Reuses /api/contact exactly as the partner form does: it already carries
     the honeypot, the rate limit, the ops alert and the visitor auto-reply.
     Nothing here creates a booking, a quote or a PaymentIntent. */
  const submitHotelRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (askState === 'sending') return
    setAskError(null)
    setAskState('sending')
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: askForm.email.split('@')[0] || 'Transfer enquiry',
          email: askForm.email,
          subject: `Unlisted hotel · ${askForm.hotel}`,
          message:
            `A visitor could not find their hotel in the transfers picker.\n\n` +
            `Hotel or address: ${askForm.hotel}\n` +
            `Trip type: ${tripType === 'round_trip' ? 'Round-trip' : 'One-way'}\n` +
            `Passengers: ${passengers}\n\n` +
            `Reply with a flat quote, and add the property to DESTINATIONS if we serve it.`,
          website: askWebsite,
          // Lets the server send the guest the price-request reply, not the
          // general one that echoes the internal note above.
          kind: 'price_request',
          hotel: askForm.hotel,
          tripType,
          passengers,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setAskError(
          data.error ||
            'We could not send that. Please email contact@mapltoursdr.com and we will price it.',
        )
        setAskState('idle')
        return
      }
      setAskState('sent')
      trackLead('unlisted_hotel')
    } catch {
      setAskError('Network error. Please check your connection and try again.')
      setAskState('idle')
    }
  }

  const selectRoute = (destId: string, trip: TransferTripType = 'round_trip') => {
    chooseHotel(destId)
    // A pick from the rate card far below scrolls 10,000px up; focus must
    // travel with it or the next Tab starts back at the fare button.
    window.setTimeout(() => document.getElementById('quote')?.focus({ preventScroll: true }), 700)
    // A popular-route tile is a real destination, so leave the unlisted-hotel
    // branch behind or the picker would show one thing and price another.
    setNotListed(false)
    resetAsk()
    setTripType(trip)
    setFromAirport(true)
    // Reset to the site default alongside the trip type. This read
    // `setPassengers((p) => p)`, a no-op that looked like a reset and left the
    // previous tile's passenger count attached to the newly picked route.
    setPassengers(1)
    setTimeout(() => scrollToQuote(), 60)
  }

  const trustItems = (
    <>
              <TrustItem
                icon={<Plane size={17} />}
                title="Flight tracked"
                body="Your driver adjusts to real-time arrivals."
              />
              <TrustItem
                icon={<MapPin size={17} />}
                title="Meet-and-greet"
                body="Your driver waits at arrivals, holding a sign with your name."
              />
              <TrustItem
                icon={<ShieldCheck size={17} />}
                title="Your driver, by name"
                body="Name, vehicle, plate and WhatsApp before pickup."
              />
              <TrustItem
                icon={<Mail size={17} />}
                title="A person on email"
                body="Replies within 24 hours, and your driver on WhatsApp on the day."
              />
    </>
  )

  const routesSection = (
      <section className="xfer-routes-section" aria-label="Popular airport-transfer routes">
        <div className="container" style={{ maxWidth: 1100 }}>
          <div className="xfer-routes-head">
            <Kicker>Most-booked routes</Kicker>
            <h2 className="xfer-routes-h2">Tap a route to book in two taps.</h2>
          </div>
          <div className="xfer-routes-grid">
            {POPULAR_ROUTES.map((r) => {
              const q = buildQuote(r.destinationId, 'round_trip', 1)
              if (!q) return null
              return (
                <button
                  key={r.destinationId}
                  type="button"
                  className="xfer-route-tile"
                  onClick={() => selectRoute(r.destinationId)}
                  aria-label={`${r.searchPhrase}, round-trip from ${formatPrice(q.priceUsd)}`}
                >
                  <div className="xfer-route-tile-top">
                    <span className="xfer-route-tile-label"><RouteText text={r.label} /></span>
                    <span className="xfer-route-tile-time">{driveOf(r.destinationId)}</span>
                  </div>
                  <div className="xfer-route-tile-bottom">
                    <span className="xfer-route-tile-amount">
                      <span className="xfer-route-tile-from">From</span>
                      <span className="xfer-route-tile-price">{formatPrice(q.priceUsd)}</span>
                    </span>
                    <span className="xfer-route-tile-rt">round-trip</span>
                  </div>
                  {/* On a phone the row ends on the arrow alone (styles below). */}
                  <span className="xfer-route-tile-cta"><span className="xfer-route-tile-cta-text">Book</span><Arrow /></span>
                </button>
              )
            })}
          </div>
        </div>
      </section>
  )

  return (
    <div
      className="xfer-page"
      style={{
        minHeight: '100vh',
        paddingTop: 'var(--nav-h)',
        background: 'var(--bg-warm)',
        color: 'var(--text-primary)',
      }}
    >
      {/* ───────────── HERO (a hotel page has its own top) ───────────── */}
      {hotel ? <HotelTop hotel={hotel} /> : (
      <section className="xfer-hero">
        <div className="container xfer-hero-grid" style={{ maxWidth: 1180 }}>
          {/* Copy */}
          <div className="xfer-hero-copy">
            <h1 className="xfer-hero-h1">
              Airport to your hotel.{' '}
              <span style={{ fontStyle: 'italic', fontWeight: 500 }}>
                Avoid the hassle.
              </span>
            </h1>
            <p className="xfer-hero-sub">
              Private vehicle for up to 7 passengers, priced up front. Meet-and-greet
              at arrivals, flight tracking, and a driver who knows the road and
              is named in your email before pickup.
            </p>

            {/* Each figure is the CHEAPEST rate to that area, derived from the
                rate table rather than pinned to one hotel, so a rate change
                can never leave the hero advertising a price we don't offer.
                "From" governs all three. */}
            <p className="xfer-hero-price-strip">
              {HERO_FARES.map((h, i) => (
                <Fragment key={h.fare}>
                  {i > 0 && <span aria-hidden>·</span>}
                  <span>{i === 0 ? 'From ' : ''}<strong>{formatPrice(h.fare)}</strong> to {listAnd(h.labels)}</span>
                </Fragment>
              ))}
              <span aria-hidden>·</span>
              <span style={{ color: 'var(--text-tertiary)' }}>from {AIRPORTS[HERO_AIRPORT].short}, flat per vehicle, one-way</span>
            </p>

            <div className="xfer-hero-cta-row">
              <button
                type="button"
                className="btn-primary"
                onClick={() => scrollToQuote(true)}
                style={{ height: 50, padding: '0 26px', fontSize: 14 }}
              >
                Book now<Arrow />
              </button>
              <div className="xfer-hero-rating">
                <span className="xfer-hero-rating-text">
                  One fare covers 1 to 4. Seats up to 7, priced per person from 5
                </span>
              </div>
            </div>
            {/* The trust strip follows the quote card at every width (below). */}
          </div>

          {/* The photograph, as Jamaica's rides page has it. Phones and tablets hide it (.xfer-hero-image is display none
              to 900px: the quote card comes first there), so they get an empty source and download nothing. */}
          <div className="xfer-hero-image">
            <picture>
              <source media="(max-width: 900px)" srcSet={EMPTY_IMAGE} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...heroImageProps} alt={HERO_IMAGE.alt} loading="eager" fetchPriority="high" />
            </picture>
            <div className="xfer-hero-image-scrim" aria-hidden />
            <div className="xfer-hero-image-caption">
              <span className="xfer-hero-image-caption-kicker">En route</span>
              <p>{HERO_PHOTO_DRIVE ? `Playa Dorada, ${HERO_PHOTO_DRIVE} from Puerto Plata airport` : 'Playa Dorada, near Puerto Plata airport'}</p>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ───────────── QUOTE CARD ───────────── */}
      <section id="quote" className="xfer-quote-section" tabIndex={-1} style={{ outline: 'none' }}>
        <div className="container" style={{ maxWidth: 820 }}>
          {/* data-booking-form: the 5% popup waits while this is being filled
              (components/CouponPopup.tsx). */}
          <div className="xfer-quote-card" ref={quoteCardRef} data-booking-form="">
            {/* Gold hairline, prestige cue matching the email templates */}
            <div
              aria-hidden
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 2,
                background:
                  'linear-gradient(90deg, transparent, var(--gold) 50%, transparent)',
                opacity: 0.7,
              }}
            />

            <div style={{ marginBottom: 24 }}>
              <h2 className="xfer-quote-h2">
                Your ride,{' '}
                <span style={{ fontStyle: 'italic', fontWeight: 500 }}>
                  priced up front.
                </span>
              </h2>
              <LiveActivityLine />
            </div>

            {/* Two ends, stated plainly. One is always the airport, so the box
                that does not hold the airport lists hotels only, and the box
                that holds it lists nothing else: an impossible pair (two
                hotels, two airports) cannot be built, and nobody has to work
                out which box the airport belongs in. Side by side on a wide
                screen with a swap between them; stacked on a phone. */}
            <div className="xfer-route">
              <div className="xfer-route-field">
                <Field label="Pickup">
                  <PlacePicker
                    label="Pickup location"
                    value={pickupValue}
                    valueLabel={!fromAirport && place ? endName : undefined}
                    offer={pickupOffer}
                    otherEnd="drop-off"
                    clearable={tripType === 'one_way' || !fromAirport}
                    onChange={onPickupChange}
                    onQueryChange={setHotelQuery}
                    onNotListed={openNotListed}
                    airport={airport}
                  />
                </Field>
              </div>

              <div className="xfer-route-swap-wrap">
                <button
                  type="button"
                  className="xfer-route-swap"
                  onClick={swapDirection}
                  disabled={tripType === 'round_trip'}
                  aria-label="Swap pickup and drop-off"
                  title={tripType === 'round_trip' ? 'Round trips start at the airport' : 'Swap pickup and drop-off'}
                >
                  <ArrowLeftRight size={17} aria-hidden className="xfer-route-swap-h" />
                  <ArrowUpDown size={17} aria-hidden className="xfer-route-swap-v" />
                  <span className="xfer-route-swap-label">Swap</span>
                </button>
              </div>

              <div className="xfer-route-field">
                <Field label="Drop-off">
                  <PlacePicker
                    label="Drop-off location"
                    value={dropoffValue}
                    valueLabel={fromAirport && place ? endName : undefined}
                    offer={dropoffOffer}
                    otherEnd="pickup"
                    clearable={tripType === 'one_way' || fromAirport}
                    onChange={onDropoffChange}
                    onQueryChange={setHotelQuery}
                    onNotListed={openNotListed}
                    airport={airport}
                  />
                </Field>
              </div>
            </div>

            <p className="xfer-route-note" aria-live="polite">
              {tripType === 'round_trip'
                ? `Round trip: we meet you at ${AIRPORTS[airport].short}, and bring you back for your flight home.`
                : fromAirport
                  ? 'One-way from the airport to your hotel. Going the other way? Tap Swap.'
                  : 'One-way from your hotel to the airport. Arriving instead? Tap Swap.'}
            </p>

            {/* For a place that is not on the list: "Find where you're
                staying" (PlaceFinder). A place within 3 km of a hotel we price
                becomes an ordinary quote for that hotel, carrying the place;
                anything else (a town on no ride area, a place far from
                every hotel) goes to the hand-priced request,
                which never produces a quote. */}
            {!notListed && (
              <button
                type="button"
                onClick={() => openNotListed()}
                style={{
                  alignSelf: 'flex-start', background: 'none', border: 'none',
                  padding: '10px 0', minHeight: 44, cursor: 'pointer',
                  fontFamily: 'var(--font-dm-sans)', fontSize: 14, fontWeight: 600,
                  color: 'var(--text-secondary)', textDecoration: 'underline',
                  textUnderlineOffset: 3,
                }}
              >
                I don&rsquo;t see my hotel
              </button>
            )}

            {/* Mounted at all times, deliberately. A live region that appears
                in the same commit as its text is not announced, because there
                is no mutation for assistive tech to observe (WCAG 2.2 SC
                4.1.3). Keeping it here means the success message is written
                into a region that already exists. */}
            <div role="status" aria-live="polite" className="visually-hidden">
              {askState === 'sent'
                ? `Request sent. We will email a price for ${askForm.hotel} to ${askForm.email}.`
                : ''}
            </div>

            {notListed && !askByHand && (
              <PlaceFinder
                airport={airport}
                initialQuery={askForm.hotel}
                onPriced={onPlacePriced}
                onAskByHand={(text) => {
                  setAskForm((f) => ({ ...f, hotel: text }))
                  setAskState('idle')
                  setAskError(null)
                  setAskByHand(true)
                }}
              />
            )}
            {notListed && askByHand && <UnlistedHotelPanel
              form={askForm}
              setForm={setAskForm}
              state={askState}
              error={askError}
              website={askWebsite}
              setWebsite={setAskWebsite}
              onSubmit={submitHotelRequest}
              onReset={resetAsk}
              onBackToSearch={() => setAskByHand(false)}
            />}

            <Field label="Trip type">
              <div className="xfer-trip-toggles" role="group" aria-label="Trip type">
                <TripToggle
                  active={tripType === 'round_trip'}
                  onClick={() => chooseTripType('round_trip')}
                  title="Round-trip"
                  sub="Arrival + departure"
                  badge="10% off"
                />
                <TripToggle
                  active={tripType === 'one_way'}
                  onClick={() => chooseTripType('one_way')}
                  title="One-way"
                  sub="Single pickup"
                />
              </div>
            </Field>

            <Field label="Passengers">
              <div className="xfer-pax-row" role="group" aria-label="Passengers">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setPassengers((p) => Math.max(1, p - 1))}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--r-md)',
                    padding: 0,
                    fontSize: 16,
                  }}
                  aria-label="Remove passenger"
                >
                  −
                </button>
                <div
                  style={{
                    minWidth: 64,
                    height: 44,
                    borderRadius: 'var(--r-md)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-dm-sans)',
                    fontWeight: 700,
                    fontSize: 18,
                    color: 'var(--text-primary)',
                    background: '#fff',
                  }}
                >
                  {passengers}
                </div>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setPassengers((p) => Math.min(MAX_TRANSFER_PASSENGERS, p + 1))}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--r-md)',
                    padding: 0,
                    fontSize: 16,
                  }}
                  aria-label="Add passenger"
                >
                  +
                </button>
                <span className="xfer-pax-note">
                  {passengers > 4
                    ? `Priced per person for your party of ${passengers}.`
                    : 'One fare covers 1 to 4. Seats up to 7.'}{' '}
                  <Link href="/contact" style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}>
                    Groups of 8+ get a custom quote
                  </Link>
                  .
                </span>
              </div>
            </Field>

            {/* The fare is the answer to everything the guest just typed, and
                it appeared in complete silence: choosing a hotel repaints the
                number with no announcement, so a screen-reader user had to go
                hunting to find out what a transfer costs (SC 4.1.3). Mounted
                unconditionally, because a live region introduced in the same
                commit as its text is never announced. */}
            <div role="status" aria-live="polite" className="visually-hidden">
              {quote
                ? `${formatUsd(quote.priceUsd)} ${quote.tripType === 'round_trip' ? 'round trip' : 'one way'} to ${place ? `${endName}. ${pricedAsLine(place)}` : `${quote.destinationName}, ${quote.zoneLabel}, ${quote.zoneDuration}.`} ${quote.passengers > 4 ? `Price covers all ${quote.passengers} passengers.` : 'One fare covers 1 to 4 passengers.'}`
                : ''}
            </div>

            <div className="xfer-quote-readout">
              <div>
                {/* The label stays put once a fare appears. It used to be
                    replaced by the zone line, which left the number with
                    nothing naming it. Zone and drive time move below, where
                    they read as detail about the route rather than a heading. */}
                <p className="xfer-quote-readout-kicker">Your price</p>
                <p className="xfer-quote-readout-dest">
                  {quote ? (
                    <RouteText
                      text={tripType === 'round_trip'
                        ? `${quote.airport} → ${place ? endName : quote.destinationName} → ${quote.airport}`
                        : fromAirport
                          ? `${quote.airport} → ${place ? endName : quote.destinationName}`
                          : `${place ? endName : quote.destinationName} → ${quote.airport}`}
                    />
                  ) : 'Pick your hotel to see your fare.'}
                </p>
                {quote && place && (
                  <>
                    <p className="xfer-quote-readout-meta" style={{ marginTop: 4 }}>
                      {pricedAsLine(place)}
                    </p>
                    <p style={{ marginTop: 2 }}><span className="gmp-attr" translate="no">Google Maps</span></p>
                  </>
                )}
                {quote && !place && (
                  <p className="xfer-quote-readout-meta" style={{ marginTop: 4 }}>
                    {quote.zoneLabel} &middot; {quote.zoneDuration}
                  </p>
                )}
              </div>
              <div className="xfer-quote-readout-price-block">
                <p className="xfer-quote-readout-price">
                  {quote ? formatUsd(quote.priceUsd) : '-'}
                </p>
                <p className="xfer-quote-readout-meta">
                  {tripType === 'round_trip' ? 'Round-trip' : 'One-way'} · {passengers > 4 ? `${passengers} passengers` : 'per vehicle'}
                </p>
              </div>
            </div>

            <button
              ref={bookRef}
              type="button"
              className="btn-primary"
              onClick={handleBook}
              disabled={!quote}
              style={{
                marginTop: 22,
                width: '100%',
                height: 52,
                fontSize: 14,
                fontWeight: 600,
                letterSpacing: '0.02em',
                opacity: quote ? 1 : 0.4,
                cursor: quote ? 'pointer' : 'not-allowed',
              }}
            >
              {quote ? <>Book for {formatUsd(quote.priceUsd)}<Arrow /></> : 'Select a destination to continue'}
            </button>

            <p
              style={{
                marginTop: 14,
                textAlign: 'center',
                fontFamily: 'var(--font-dm-sans)',
                fontSize: 13,
                color: 'var(--text-tertiary)',
              }}
            >
              <Clock size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />
              Flexible cancellation within 48 hours of booking.
            </p>
            <PickupQuote />
          </div>
        </div>
      </section>

      {hotel ? <HotelDetails hotel={hotel} trustItems={trustItems} /> : null}
      {hotel ? routesSection : null}

      {/* Phones put the quote card first; the trust strip follows it here.
          /transfers does the same on wide screens (--wide, Dec 5 2026): in the
          hero the strip pushed the card below the first screen. A hotel page
          shows it beside its details there (HotelDetails). */}
      <section className={hotel ? 'xfer-trust-mobile' : 'xfer-trust-mobile xfer-trust-mobile--wide'} aria-label="What is included">
        <div className="container xfer-trust-strip" style={hotel ? undefined : { maxWidth: 820 }}>
          {trustItems}
        </div>
      </section>

      {/* ───────────── WHAT TRAVELERS SAY: the local team's Google reviews (Dec 12 2026) ─────────────
          Under the quote card and its trust strip, where the guest decides, on /transfers and every hotel page: a
          navy band of reviews to page through (components/ReviewCarousel). It ends on the card's own action: the
          fare on the card booked as the sticky bar books it, or, before a hotel is chosen, back up to the card. On
          a phone the sticky bar already offers that, so the band does not (.rv--xfer). */}
      <ReviewCarousel
        className="rv--xfer"
        action={
          quote
            ? {
                label: `Book for ${formatUsd(quote.priceUsd)}`,
                onClick: handleBook,
                note: `${quote.tripType === 'round_trip' ? 'Round-trip' : 'One-way'} · ${quote.passengers} ${quote.passengers === 1 ? 'guest' : 'guests'} · Flexible cancellation within 48 hours of booking.`,
              }
            : { label: 'Get your fare', onClick: () => scrollToQuote(true), arrow: 'up', note: 'Flexible cancellation within 48 hours of booking.' }
        }
      />

      {/* ───────────── POPULAR ROUTES (high-intent capture), after the card and its trust strip ───────────── */}
      {hotel ? null : routesSection}

      {/* ───────────── WHY MAPL Tours (value prop) ───────────── */}
      <section className="xfer-why-section">
        <div className="container" style={{ maxWidth: 1100 }}>
          <div className="xfer-center-head">
            <Kicker centered>Why travel with us</Kicker>
            <h2 className="xfer-section-h2">
              The same road.{' '}
              <span style={{ fontStyle: 'italic', fontWeight: 500 }}>
                A very different ride.
              </span>
            </h2>
          </div>
          <div className="xfer-compare-grid">
            <CompareItem
              bold
              title="MAPL Tours Dominican Republic private transfer"
              items={[
                'Fixed zone price, paid up front',
                'Driver waits with your name at arrivals',
                'Flight tracking, no surcharge if you land late',
                'Air-conditioned private vehicle, your party only',
                'Flexible cancellation',
              ]}
            />
            <CompareItem
              title="Airport taxi queue"
              items={[
                'A fare agreed at the rank, after your flight',
                'Wait in the queue after a long flight',
                'No flight tracking, your pickup time is fixed',
                'Vehicle condition varies; comfort not guaranteed',
                'No cancellation window',
              ]}
            />
          </div>

        </div>
      </section>

      {/* ───────────── FARES: the rate card ─────────────
          The page's one fare section (Dec 11 2026). The area cards that stood
          here (airport tabs, six areas, their fares and four hotel names each)
          said what the rate card's tabs and rows say, and the rate card sat
          eight screens further down, under the FAQ. No photographs (owner,
          Dec 5 2026: "We do not use images for our transfers page"). It opens
          on the quote card's airport and its hotel's area, and follows them. */}
      <FareTables onPick={selectRoute} airport={airport} area={destinationId ? getDestination(destinationId)?.zone : undefined} />

      {/* ───────────── ROUTE GUIDE (long-tail SEO + conversion content) ─────────────
          Every drive and fare below is read from the rate card; the words are
          only what is true of the place. Since Dec 11 2026 each route is a
          closed row (route, drive and fare on the row, the paragraph inside,
          still in the HTML): six open articles ran to 2,640px on a phone. */}
      <section className="xfer-routes-content" aria-labelledby="xfer-guide-h">
        <div className="container" style={{ maxWidth: 1100 }}>
          <div className="xfer-center-head" style={{ textAlign: 'left', marginBottom: 24, maxWidth: 'none' }}>
            <Kicker>Route guide</Kicker>
            <h2 id="xfer-guide-h" className="xfer-section-h2" style={{ marginTop: 8 }}>
              From the airport to{' '}
              <span style={{ fontStyle: 'italic', fontWeight: 500 }}>
                wherever you are staying.
              </span>
            </h2>
          </div>
          <div className="xfer-guide-list">
            {[ROUTE_GUIDE.slice(0, 3), ROUTE_GUIDE.slice(3)].map((col, c) => (
              <div key={c} className="xfer-guide-col">
                {col.map((r) => (
                  <RouteSection
                    key={r.id}
                    id={r.id}
                    heading={r.heading}
                    travel={r.travel}
                    price={getTransferPrice(r.destinationId, 'round_trip') ?? 0}
                    destinationId={r.destinationId}
                    onSelect={selectRoute}
                    body={r.body}
                  />
                ))}
              </div>
            ))}
          </div>

          <p className="xfer-routes-content-foot">
            Don’t see your hotel? <Link href="#quote" style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}>Book above</Link>{' '}
            or <Link href="/contact" style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}>request a custom route</Link> for anywhere else.
          </p>
        </div>
      </section>

      {/* ───────────── FAQ (also powers FAQPage schema) ───────────── */}
      {/* Two columns from 1024px (Dec 11 2026), each its own stack, so opening a
          question moves only the questions under it. The questions read down
          the first column, then the second, in the FAQPage data's order. */}
      <section className="xfer-faq-section" aria-labelledby="xfer-faq-h">
        <div className="container" style={{ maxWidth: 1100 }}>
          <div className="xfer-center-head" style={{ textAlign: 'left', marginBottom: 24, maxWidth: 'none' }}>
            <Kicker>Good to know</Kicker>
            <h2 id="xfer-faq-h" className="xfer-section-h2" style={{ marginTop: 8 }}>
              Frequently asked.
            </h2>
          </div>
          <div className="xfer-faq-list">
            {[FAQS.slice(0, Math.ceil(FAQS.length / 2)), FAQS.slice(Math.ceil(FAQS.length / 2))].map((col, c) => (
              <div key={c} className="xfer-faq-col">
                {col.map((f) => (
                  <details key={f.q} className="xfer-faq-item">
                    <summary>{f.q}</summary>
                    <div className="xfer-faq-answer">{f.a}</div>
                  </details>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── EVERY HOTEL PAGE, as links (/transfers only) ───────────── */}
      {hotelDirectory && <HotelDirectory areas={areas} />}

      {/* ───────────── FINAL CTA ───────────── */}
      <section className="xfer-final-cta">
        <div className="container" style={{ maxWidth: 820, textAlign: 'center' }}>
          <Kicker centered>Ready when you land</Kicker>
          <h2 className="xfer-section-h2" style={{ marginTop: 10 }}>
            Book in two minutes.{' '}
            <span style={{ fontStyle: 'italic', fontWeight: 500 }}>
              Cancel within 48 hours of booking.
            </span>
          </h2>
          <button
            type="button"
            className="btn-primary"
            onClick={() => scrollToQuote(true)}
            style={{
              marginTop: 24,
              height: 52,
              padding: '0 32px',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            Book now<Arrow />
          </button>
          <p
            style={{
              marginTop: 14,
              fontFamily: 'var(--font-dm-sans)',
              fontSize: 13,
              color: 'var(--text-tertiary)',
            }}
          >
            <Lock />
            Secure payment via Stripe · Flexible cancellation within 48 hrs of booking
          </p>
        </div>
      </section>

      {/* ───────────── Sticky mobile CTA ─────────────
           Quote selected → "Book · $X" goes straight to checkout.
           No quote yet → "Book now →" scrolls to the calculator.
           Hidden while a fare-card field has focus, and while the card is on
           screen with no fare yet (stickyHidden above). */}
      <div className="xfer-sticky-cta" role="region" aria-label="Booking shortcut" data-hidden={stickyHidden ? 'true' : undefined}>
        {quote ? (
          <>
            <div>
              <p className="xfer-sticky-dest">{place ? endName : quote.destinationName}</p>
              <p className="xfer-sticky-meta">
                {/* No area here, and 'guest' over 'passenger' (the hotel pages' word): the line stays whole at 360px. */}
                {quote.tripType === 'round_trip' ? 'Round-trip' : 'One-way'} · {quote.passengers} {quote.passengers === 1 ? 'guest' : 'guests'}
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={handleBook}
              style={{ height: 46, padding: '0 20px', fontSize: 14, whiteSpace: 'nowrap' }}
            >
              Book · {formatUsd(quote.priceUsd)}
            </button>
          </>
        ) : (
          <>
            <div>
              <p className="xfer-sticky-dest">Airport transfer · {airport}</p>
              <p className="xfer-sticky-meta">From {formatPrice(airportFrom(airport))} · seats up to 7 · flight tracked</p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => scrollToQuote(true)}
              style={{ height: 46, padding: '0 20px', fontSize: 14, whiteSpace: 'nowrap' }}
            >
              Book now<Arrow />
            </button>
          </>
        )}
      </div>

      {/* ───────────── Responsive CSS ───────────── */}
      <style jsx global>{`
        .xfer-hero {
          padding: 72px 20px 56px;
          border-bottom: 1px solid var(--border);
          background: #fff;
        }
        .xfer-hero-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
          gap: 56px;
          align-items: start;
        }
        .xfer-hero-copy { min-width: 0; }
        /* A hotel page's top and details (HotelTop, HotelDetails): one left edge with the 820px quote card. */
        .xfer-hero--hotel { padding: 48px 0 24px; }
        .xfer-crumbs { font-family: var(--font-dm-sans); font-size: 14px; color: var(--text-secondary); margin-bottom: 4px; }
        .xfer-crumbs a { display: inline-block; padding: 12px 0; color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; }
        .xfer-hero-h1--hotel { font-size: clamp(1.75rem, 3.4vw, 2.5rem); line-height: 1.12; margin-bottom: 12px; }
        .xfer-hotel-fare { font-family: var(--font-dm-sans); font-size: 17px; line-height: 1.55; color: var(--text-secondary); max-width: 640px; margin: 0; }
        .xfer-hotel-fare strong { color: var(--text-primary); font-weight: 700; }
        .xfer-hotel-note { display: inline-block; margin: 12px 0 0; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-strong); font-family: var(--font-dm-sans); font-size: 14px; font-weight: 600; color: var(--text-primary); }
        .xfer-hotel-details { padding: 40px 0 16px; }
        .xfer-hotel-details-h2 { font-family: var(--font-dm-sans); font-size: 20px; font-weight: 700; color: var(--text-primary); margin: 0 0 12px; }
        .xfer-hotel-facts { margin: 0; padding-left: 20px; display: grid; gap: 8px; font-family: var(--font-dm-sans); font-size: 16px; line-height: 1.55; color: var(--text-secondary); max-width: 720px; }
        .xfer-hotel-facts a { display: inline-block; padding: 10px 0; color: var(--text-primary); font-weight: 600; text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
        .xfer-trust-strip--hotel { margin-top: 32px; }
        .xfer-hero-h1 {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: clamp(2rem, 5.2vw, 4rem);
          line-height: 1.03;
          letter-spacing: -0.025em;
          color: var(--text-primary);
          margin-bottom: 18px;
        }
        .xfer-hero-sub {
          font-family: var(--font-dm-sans);
          font-style: italic;
          font-size: clamp(1rem, 1.55vw, 1.25rem);
          color: var(--text-secondary);
          line-height: 1.55;
          max-width: 540px;
          margin-bottom: 28px;
        }
        /* The hero copy's last row since the trust strip moved under the
           quote card; its old 36px gap to that strip held the card down. */
        .xfer-hero-cta-row {
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
        }
        .xfer-hero-rating {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .xfer-hero-rating-text {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-secondary);
          font-weight: 600;
        }
        .xfer-trust-strip {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px;
          padding-top: 28px;
          border-top: 1px solid var(--border);
        }
        /* Layout-critical rules (position/width/aspect-ratio/min-height and
           the mobile order) live in globals.css .xfer-hero-image so the hero
           box reserves its height in SSR HTML, no CLS. Cosmetic only here. */
        .xfer-hero-image {
          border-radius: var(--r-xl);
          overflow: hidden;
          box-shadow: var(--shadow-lg);
          border: 1px solid var(--border);
          background: var(--surface);
        }
        .xfer-hero-image-scrim {
          position: absolute;
          inset: 0;
          /* 0.62 at the foot, as the site's photo text plates (Dec 12 2026): over the Playa Dorada aerial's sand the
             caption measures 7.5:1 or more and its white label 6:1 or more, at 1024 to 1920. */
          background: linear-gradient(180deg, transparent 50%, rgba(0, 0, 0, 0.62) 100%);
        }
        .xfer-hero-image-caption {
          position: absolute;
          left: 20px;
          bottom: 20px;
          right: 20px;
          color: #fff;
        }
        .xfer-hero-image-caption-kicker {
          display: block;
          font-family: var(--font-dm-sans);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          color: #fff;
          margin-bottom: 4px;
        }
        .xfer-hero-image-caption p {
          font-family: var(--font-dm-sans);
          font-style: italic;
          font-weight: 500;
          font-size: 15px;
        }

        /* Hero price strip */
        .xfer-hero-price-strip {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          font-family: var(--font-dm-sans);
          font-size: 14px;
          color: var(--text-secondary);
          margin-bottom: 28px;
          align-items: center;
          font-feature-settings: 'tnum' 1;
        }
        .xfer-hero-price-strip strong {
          color: var(--text-primary);
          font-weight: 700;
          font-family: var(--font-dm-sans);
        }

        /* Popular routes section */
        .xfer-routes-section {
          padding: 40px 20px 16px;
        }
        .xfer-routes-head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }
        .xfer-routes-h2 {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: clamp(1.15rem, 2vw, 1.4rem);
          letter-spacing: -0.01em;
          color: var(--text-primary);
        }
        /* Three a row from 900px, so six routes sit 3 + 3 with each route on
           one line (auto-fit gave 4 + 2, with "Playa Dorada" broken over two
           lines); two on a tablet; rows on a phone (below). */
        .xfer-routes-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        @media (min-width: 900px) {
          .xfer-routes-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
        .xfer-route-tile {
          position: relative;
          text-align: left;
          padding: 18px 20px 16px;
          border-radius: var(--r-lg);
          border: 1px solid var(--border);
          background: #fff;
          cursor: pointer;
          transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
          display: flex;
          flex-direction: column;
          gap: 10px;
          font-family: var(--font-dm-sans);
        }
        .xfer-route-tile:hover {
          transform: translateY(-3px);
          box-shadow: var(--shadow-md);
          border-color: var(--border-strong);
        }
        .xfer-route-tile-top {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 10px;
        }
        .xfer-route-tile-label {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: 16px;
          letter-spacing: -0.005em;
          color: var(--text-primary);
        }
        .xfer-route-tile-time {
          font-size: 13px;
          color: var(--text-tertiary);
          font-weight: 600;
          letter-spacing: 0.02em;
        }
        .xfer-route-tile-bottom {
          display: flex;
          align-items: baseline;
          gap: 6px;
        }
        .xfer-route-tile-amount { display: inline-flex; align-items: baseline; gap: 6px; }
        .xfer-route-tile-from {
          font-size: 13px;
          color: var(--text-tertiary);
          letter-spacing: 0.18em;
          text-transform: uppercase;
          font-weight: 700;
        }
        .xfer-route-tile-price {
          font-family: var(--font-dm-sans);
          font-weight: 800;
          font-size: 26px;
          letter-spacing: -0.005em;
          color: var(--text-primary);
          font-feature-settings: 'tnum' 1;
        }
        .xfer-route-tile-rt {
          font-size: 13px;
          color: var(--text-tertiary);
        }
        .xfer-route-tile-cta {
          font-size: 13px;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: 0.04em;
          margin-top: 2px;
        }

        /* Quote-card live activity strip */
        .xfer-quote-activity {
          margin-top: 12px;
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .xfer-quote-activity-dot {
          display: inline-block;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--emerald);
          box-shadow: 0 0 0 0 rgba(29, 122, 80, 0.45);
          /* Two pulses (4s), then still: motion that runs past five seconds
             beside the form needs a pause control (WCAG 2.2.2). */
          animation: maplPulse 2s ease-in-out 2;
        }
        @keyframes maplPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(29, 122, 80, 0.45); }
          50% { box-shadow: 0 0 0 6px rgba(29, 122, 80, 0); }
        }

        .xfer-quote-section { padding: 32px 20px 48px; }
        .xfer-quote-card {
          position: relative;
          border-radius: var(--r-xl);
          background: #fff;
          border: 1px solid var(--border);
          box-shadow: var(--shadow-lg);
          overflow: hidden;
          padding: 40px 36px 32px;
        }
        .xfer-quote-h2 {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: clamp(1.5rem, 2.4vw, 1.75rem);
          letter-spacing: -0.015em;
          margin-top: 8px;
          color: var(--text-primary);
        }
        .xfer-trip-toggles { display: flex; gap: 12px; }
        .xfer-route { display: grid; grid-template-columns: minmax(0, 1fr); }
        .xfer-route-field { min-width: 0; }
        .xfer-route-swap-wrap {
          display: flex;
          justify-content: center;
          margin: -6px 0 12px;
        }
        .xfer-route-swap {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          height: 44px;
          min-width: 44px;
          padding: 0 16px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: #fff;
          color: var(--text-secondary);
          font-family: var(--font-dm-sans);
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: border-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out);
        }
        .xfer-route-swap:hover:not(:disabled) { border-color: var(--accent); color: var(--text-primary); background: var(--bg-warm); }
        .xfer-route-swap:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .xfer-route-swap:disabled { opacity: 0.45; cursor: not-allowed; }
        .xfer-route-swap-h { display: none; }
        .xfer-route-swap-v { display: block; }
        .xfer-route-note {
          font-family: var(--font-dm-sans);
          font-size: 14px;
          line-height: 1.5;
          color: var(--text-tertiary);
          margin: -8px 0 18px;
        }
        @media (min-width: 720px) {
          .xfer-route {
            grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
            column-gap: 12px;
            align-items: end;
          }
          /* Sits level with the two inputs: Field keeps 18px under its
             control, the input is 50px tall, the button 44px. */
          .xfer-route-swap-wrap { margin: 0 0 21px; }
          .xfer-route-swap { width: 44px; padding: 0; }
          .xfer-route-swap-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
          .xfer-route-swap-h { display: block; }
          .xfer-route-swap-v { display: none; }
          .xfer-route-note { margin-top: -4px; }
        }
        .xfer-pax-row { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
        .xfer-pax-note {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
          margin-left: auto;
        }
        .xfer-quote-readout {
          margin-top: 28px;
          padding: 22px 24px;
          border-radius: var(--r-lg);
          background: var(--bg-warm);
          border: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 24px;
          flex-wrap: wrap;
        }
        .xfer-quote-readout-kicker {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          font-weight: 600;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          color: var(--text-tertiary);
          margin-bottom: 6px;
        }
        .xfer-quote-readout-dest {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: clamp(1rem, 1.6vw, 1.25rem);
          letter-spacing: -0.01em;
          color: var(--text-primary);
          line-height: 1.25;
        }
        .xfer-quote-readout-price-block { text-align: right; }
        .xfer-quote-readout-price {
          font-family: var(--font-dm-sans);
          font-weight: 800;
          font-size: clamp(2rem, 5vw, 2.625rem);
          letter-spacing: -0.01em;
          color: var(--text-primary);
          line-height: 1;
          font-feature-settings: 'tnum' 1;
        }
        .xfer-quote-readout-meta {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
          margin-top: 6px;
        }

        .xfer-why-section {
          padding: 72px 20px;
          background: var(--bg-warm);
          border-top: 1px solid var(--border);
          border-bottom: 1px solid var(--border);
        }
        .xfer-center-head {
          text-align: center;
          max-width: 640px;
          margin: 0 auto 40px;
        }
        .xfer-section-h2 {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: clamp(1.75rem, 3vw, 2.4rem);
          letter-spacing: -0.02em;
          color: var(--text-primary);
          margin-top: 10px;
        }
        .xfer-compare-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px;
        }

        /* Compare savings strip */
        .xfer-savings-strip {
          margin-top: 32px;
          padding: 24px 26px;
          border-radius: var(--r-xl);
          background: #fff;
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow-sm);
        }
        .xfer-savings-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
        }
        .xfer-savings-note {
          margin-top: 18px;
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
          line-height: 1.55;
        }
        .xfer-saving-cell {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .xfer-saving-route {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: var(--text-tertiary);
          text-transform: uppercase;
        }
        .xfer-saving-prices {
          display: flex;
          align-items: baseline;
          gap: 14px;
          margin-top: 2px;
        }
        .xfer-saving-mapl {
          font-family: var(--font-dm-sans);
          font-weight: 800;
          font-size: 22px;
          letter-spacing: -0.005em;
          color: var(--text-primary);
          font-feature-settings: 'tnum' 1;
        }
        .xfer-saving-typical {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
        }
        .xfer-saving-tag {
          margin-top: 4px;
          font-family: var(--font-dm-sans);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--emerald);
          text-transform: uppercase;
        }

        /* Route content section */
        .xfer-routes-content {
          padding: 72px 20px;
          background: #fff;
          border-top: 1px solid var(--border);
        }
        /* Route guide (Dec 11 2026): one closed row per route, the route and
           its drive on the left, the fare on the right, the paragraph and
           "Quote this route" inside. Two columns from 1024px, each its own
           stack, so opening a row moves only the rows under it. */
        .xfer-guide-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
        .xfer-guide-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
        .xfer-guide-item {
          border: 1px solid var(--border);
          border-radius: var(--r-lg);
          background: var(--bg-warm);
        }
        .xfer-guide-item[open] { background: #fff; border-color: var(--border-strong); }
        .xfer-guide-item summary {
          display: flex;
          align-items: center;
          gap: 16px;
          min-height: 64px;
          padding: 14px 20px;
          cursor: pointer;
          list-style: none;
          font-family: var(--font-dm-sans);
        }
        .xfer-guide-item summary::-webkit-details-marker { display: none; }
        .xfer-guide-item summary::after {
          content: '+';
          /* Drawn, never read ("plus" after every route). */
          content: '+' / '';
          font-size: 22px;
          font-weight: 400;
          line-height: 1;
          color: var(--text-tertiary);
          transition: transform 0.2s ease;
          flex-shrink: 0;
        }
        .xfer-guide-item[open] summary::after { transform: rotate(45deg); color: var(--gold-text); }
        .xfer-guide-text { display: flex; flex-direction: column; gap: 4px; flex: 1 1 auto; min-width: 0; }
        .xfer-guide-h3 {
          margin: 0;
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: 16px;
          line-height: 1.35;
          letter-spacing: -0.005em;
          color: var(--text-primary);
        }
        .xfer-guide-meta { font-size: 14px; line-height: 1.4; color: var(--text-secondary); }
        .xfer-guide-price {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          flex-shrink: 0;
          text-align: right;
          font-feature-settings: 'tnum' 1;
        }
        .xfer-guide-price-amount { font-size: 18px; font-weight: 800; line-height: 1.2; color: var(--text-primary); white-space: nowrap; }
        .xfer-guide-price-from { font-size: 13px; font-weight: 600; color: var(--text-secondary); }
        .xfer-guide-price-rt { font-size: 13px; line-height: 1.3; color: var(--text-secondary); white-space: nowrap; }
        .xfer-guide-body { padding: 0 20px 8px; }
        .xfer-guide-body p {
          margin: 0;
          font-family: var(--font-dm-sans);
          font-size: 15px;
          line-height: 1.65;
          color: var(--text-secondary);
        }
        @media (min-width: 1024px) {
          .xfer-guide-list { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; }
        }
        /* The underline is drawn with ::after rather than border-bottom so the
           button can carry vertical padding for a 44px touch target without
           pushing the rule away from the text. It measured 125x22 on a phone,
           under the 24px WCAG 2.2 target-size minimum, and well under a
           comfortable thumb. */
        .xfer-route-block-cta {
          position: relative;
          background: none;
          border: none;
          padding: 12px 0 10px;
          min-height: 44px;
          display: inline-flex;
          align-items: center;
          font-family: var(--font-dm-sans);
          font-size: 13px;
          font-weight: 700;
          letter-spacing: 0.04em;
          color: var(--text-primary);
          cursor: pointer;
        }
        .xfer-route-block-cta::after {
          content: '';
          position: absolute;
          left: 0;
          /* Stops at the words: the drawn arrow after them is 1em plus its 0.3em margin. */
          right: 1.3em;
          bottom: 8px;
          height: 1px;
          background: currentColor;
        }
        .xfer-routes-content-foot {
          margin-top: 32px;
          font-family: var(--font-dm-sans);
          font-style: italic;
          font-size: 15px;
          color: var(--text-secondary);
          line-height: 1.55;
        }


        .xfer-faq-section { padding: 72px 20px; background: #fff; }
        .xfer-faq-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
        .xfer-faq-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
        @media (min-width: 1024px) {
          .xfer-faq-list { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; }
        }
        .xfer-faq-item {
          border: 1px solid var(--border);
          border-radius: var(--r-lg);
          background: var(--bg-warm);
          overflow: hidden;
        }
        .xfer-faq-item[open] { background: #fff; border-color: var(--border-strong); }
        .xfer-faq-item summary {
          cursor: pointer;
          padding: 18px 22px;
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: 16px;
          letter-spacing: -0.005em;
          color: var(--text-primary);
          list-style: none;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
        }
        .xfer-faq-item summary::-webkit-details-marker { display: none; }
        .xfer-faq-item summary::after {
          content: '+';
          content: '+' / '';
          font-family: var(--font-dm-sans);
          font-weight: 400;
          font-size: 22px;
          color: var(--text-tertiary);
          transition: transform 0.2s ease;
          flex-shrink: 0;
        }
        .xfer-faq-item[open] summary::after {
          transform: rotate(45deg);
          color: var(--gold-text);
        }
        .xfer-faq-answer {
          padding: 0 22px 20px;
          font-family: var(--font-dm-sans);
          font-size: 15px;
          line-height: 1.65;
          color: var(--text-secondary);
        }

        .xfer-final-cta {
          padding: 88px 20px;
          border-top: 1px solid var(--border);
          background: var(--bg-warm);
        }

        .xfer-sticky-cta {
          display: none;
          position: fixed;
          left: 16px;
          right: 16px;
          /* viewport-fit=cover puts the page under the home indicator; keep
             the bar (and its Book button) above it. */
          bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          z-index: 40;
          background: #fff;
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow-xl);
          border-radius: var(--r-lg);
          padding: 12px 14px 12px 18px;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .xfer-sticky-dest {
          font-family: var(--font-dm-sans);
          font-weight: 700;
          font-size: 14.5px;
          letter-spacing: -0.005em;
          color: var(--text-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 180px;
        }
        .xfer-sticky-meta {
          font-family: var(--font-dm-sans);
          font-size: 13px;
          color: var(--text-tertiary);
          margin-top: 2px;
        }

        .xfer-trust-mobile { display: none; }
        /* /transfers keeps it under the quote card on wide screens too, on
           the card's own edges (the quote section's 20px and 820px). Phones
           restyle it below. */
        .xfer-trust-mobile--wide { display: block; padding: 0 20px 24px; }
        @media (max-width: 900px) {
          /* Phones: the quote card is the first thing after the headline.
             Hotjar showed visitors scrolling 3.7 screens of photo, trust
             bullets and route tiles before they could type a hotel. */
          .xfer-page { display: flex; flex-direction: column; }
          .xfer-page > .xfer-hero { order: 0; }
          .xfer-page > .xfer-quote-section { order: 1; }
          .xfer-page > .xfer-trust-mobile { order: 2; }
          .xfer-page > .xfer-routes-section { order: 3; }
          .xfer-page > .xfer-why-section { order: 4; }
          /* The rate card keeps the page's 48px rhythm on a tablet too (its own rule gives 64/72 from 768). */
          .xfer-page > .fare-section { order: 5; padding: 48px 0; }
          /* The reviews band (components/ReviewCarousel) follows the card's trust strip, as in the markup. */
          .xfer-page > .rv { order: 2; }
          .xfer-page > .xfer-routes-content { order: 7; }
          .xfer-page > .xfer-faq-section { order: 8; }
          /* .xfer-hotels (the hotel pages list) is order 9, in globals.css. */
          .xfer-page > .xfer-final-cta { order: 10; }
          .xfer-hero-image,
          .xfer-hero-price-strip,
          .xfer-hero-cta-row { display: none; }
          /* Side gutters come from .container alone (16px on a phone, 24px
             from 768px), the same edge the checkout card sits on. The
             sections used to add 16 to 20px of their own, so cards sat 32px
             in while the checkout's sat at 16. */
          .xfer-trust-mobile { display: block; padding: 8px 0 24px; }
          .xfer-trust-mobile .xfer-trust-strip { margin-top: 0; }
          .xfer-hero { padding: 28px 0 8px; border-bottom: 0; }
          .xfer-routes-content { padding: 48px 0; }
          .xfer-hero-sub { margin-bottom: 0; }
          .xfer-quote-section { padding-top: 16px; }
          .xfer-page > .xfer-hotel-details { order: 2; }
          .xfer-hero--hotel { padding: 16px 0 0; }
          /* Beats the phone size the generic hero heading gets, wherever that rule sits: two lines, not three. */
          .xfer-hero-h1.xfer-hero-h1--hotel { font-size: 1.75rem; line-height: 1.15; }
          .xfer-hotel-fare { font-size: 16px; }
          .xfer-hotel-details { padding: 24px 0 8px; }
          .xfer-trust-strip--hotel { display: none; }
          .xfer-hero-grid { grid-template-columns: minmax(0, 1fr); gap: 32px; }
          /* .xfer-hero-image mobile aspect-ratio + order:-1 are in globals.css */
          .xfer-trust-strip { gap: 16px; }
          .xfer-quote-section { padding: 40px 0 32px; }
          .xfer-quote-card { padding: 28px 20px 24px; }
          .xfer-why-section,
          .xfer-faq-section,
          .xfer-final-cta { padding: 48px 0; }
          .xfer-compare-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
          .xfer-guide-item summary { padding: 12px 16px; gap: 12px; }
          .xfer-faq-item summary { padding: 14px 16px; }
          .xfer-faq-answer { padding: 0 16px 16px; }
          .xfer-faq-list, .xfer-faq-col, .xfer-guide-list, .xfer-guide-col { gap: 8px; }
          .xfer-guide-body { padding: 0 16px 8px; }
        }
        @media (max-width: 600px) {
          .xfer-hero-h1 { font-size: 2.1rem; }
          .xfer-trust-strip { grid-template-columns: minmax(0, 1fr); }
          .xfer-trip-toggles { flex-direction: column; }
          .xfer-pax-note { margin-left: 0; flex-basis: 100%; }
          .xfer-quote-readout { flex-direction: column; align-items: flex-start; }
          .xfer-quote-readout-price-block { text-align: left; }
          .xfer-sticky-cta { display: flex; }
          .xfer-sticky-cta[data-hidden='true'] { display: none; }
          .xfer-final-cta { padding-bottom: 120px; }
          .xfer-savings-row { grid-template-columns: minmax(0, 1fr); gap: 14px; }
          .xfer-routes-section { padding: 28px 0 8px; }
          /* Route tiles as rows on a phone (Dec 11 2026): the route and its
             drive, the fare, an arrow. Six stacked cards ran to 1,032px. */
          .xfer-routes-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
          .xfer-route-tile {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto auto;
            align-items: center;
            column-gap: 12px;
            min-height: 64px;
            padding: 12px 16px;
          }
          .xfer-route-tile-top { flex-direction: column; align-items: flex-start; gap: 2px; }
          .xfer-route-tile-bottom { flex-direction: column; align-items: flex-end; gap: 0; }
          .xfer-route-tile-price { font-size: 20px; }
          .xfer-route-tile-cta { margin-top: 0; }
          .xfer-route-tile-cta-text { display: none; }
          .xfer-hero-price-strip { font-size: 13px; }
        }
        /* Paragraphs are 16px below 1024px, the site's rule (.body-copy). */
        @media (max-width: 1023px) {
          .xfer-faq-answer,
          .xfer-guide-body p,
          .xfer-routes-content-foot { font-size: 16px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .xfer-faq-item summary::after,
          .xfer-guide-item summary::after,
          .xfer-route-tile { transition: none; }
          .xfer-route-tile:hover { transform: none; }
        }
      `}</style>
    </div>
  )
}


/* ───────────── PRIMITIVES ───────────── */

function Kicker({
  children,
  centered = false,
}: {
  children: React.ReactNode
  centered?: boolean
}) {
  return (
    <p
      style={{
        display: centered ? 'block' : 'inline-block',
        margin: 0,
        fontFamily: 'var(--font-dm-sans)',
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: '0.22em',
        textTransform: 'uppercase',
        color: 'var(--gold-text)',
        textAlign: centered ? 'center' : 'left',
      }}
    >
      {children}
    </p>
  )
}

/**
 * Shown when a visitor picks "I don't see my hotel".
 *
 * Deliberately NOT a booking. An unlisted property has no zone, so it has no
 * price, and inventing one would either undercharge the driver or overcharge
 * the guest. This asks two questions and hands the enquiry to a human via the
 * existing /api/contact route — no quote, no cart write, no PaymentIntent.
 */
function UnlistedHotelPanel({
  form, setForm, state, error, website, setWebsite, onSubmit, onReset, onBackToSearch,
}: {
  form: { hotel: string; email: string }
  setForm: (f: { hotel: string; email: string }) => void
  state: 'idle' | 'sending' | 'sent'
  error: string | null
  website: string
  setWebsite: (v: string) => void
  onSubmit: (e: React.FormEvent) => void
  onReset: () => void
  /** Back to "Find where you're staying", for a guest who came here by mistake. */
  onBackToSearch?: () => void
}) {
  const hotelId = useId()
  const emailId = useId()

  const panelStyle: React.CSSProperties = {
    marginBottom: 18,
    padding: 16,
    borderRadius: 'var(--r-md)',
    background: 'var(--bg-warm)',
    border: '1px solid var(--border)',
  }

  // No live-region role on this branch: the announcement is made by the
  // always-mounted region in the parent, which assistive tech can observe.
  if (state === 'sent') {
    return (
      <div className="animate-fade-up xfer-unlisted-panel" style={panelStyle}>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: 14, fontWeight: 600,
          color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6,
        }}>
          <Check size={16} color="var(--gold-text)" aria-hidden="true" />
          Got it, we&rsquo;re on it
        </p>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: 14, lineHeight: 1.55,
          color: 'var(--text-secondary)', margin: 0,
        }}>
          We&rsquo;ll work out the flat price for {form.hotel || 'your hotel'} and email{' '}
          {form.email} within a day. Nothing has been booked or charged.
        </p>
        {/* Without this the success screen is terminal: a guest with two
            properties to price would have to reload the page. */}
        <button
          type="button"
          onClick={onReset}
          style={{
            marginTop: 12,
            minHeight: 44,
            padding: '0 2px',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontFamily: 'var(--font-dm-sans)',
            fontSize: 14,
            fontWeight: 600,
            color: 'var(--gold-text)',
            textDecoration: 'underline',
            textUnderlineOffset: 3,
          }}
        >
          Ask about another hotel
        </button>
      </div>
    )
  }

  return (
    <form className="animate-fade-up xfer-unlisted-panel" style={panelStyle} onSubmit={onSubmit} noValidate={false}>
      <p style={{
        fontFamily: 'var(--font-dm-sans)', fontSize: 14, fontWeight: 600,
        color: 'var(--text-primary)', marginBottom: 4,
      }}>
        Tell us where you&rsquo;re staying
      </p>
      <p style={{
        fontFamily: 'var(--font-dm-sans)', fontSize: 14, lineHeight: 1.55,
        color: 'var(--text-secondary)', marginBottom: 14,
      }}>
        We drive the whole island. If it&rsquo;s not in the list we&rsquo;ll price it by
        hand and email you a flat rate, usually the same day.
      </p>

      <label htmlFor={hotelId} style={labelStyle}>Hotel, villa or address</label>
      <input
        id={hotelId}
        className="field-input"
        type="text"
        required
        autoComplete="off"
        value={form.hotel}
        onChange={(e) => setForm({ ...form, hotel: e.target.value })}
        placeholder="e.g. Samsara Cliff Resort, West End Road"
        style={askInputStyle}
      />

      <label htmlFor={emailId} style={{ ...labelStyle, marginTop: 12 }}>
        Where we send the price
      </label>
      <input
        id={emailId}
        className="field-input"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
        placeholder="you@email.com"
        style={askInputStyle}
      />

      {/* Honeypot: hidden from people, irresistible to bots. */}
      <input
        type="text" name="mapl_hp_field" tabIndex={-1} autoComplete="off"
        data-1p-ignore="true" data-lpignore="true" data-form-type="other"
        value={website} onChange={(e) => setWebsite(e.target.value)}
        aria-hidden="true"
        // display:none, not off-screen: an off-screen field was autofilled with the visitor's email (Oct 26 2026)
        hidden
        style={{ display: 'none' }}
      />

      {error && (
        <p role="alert" style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: 14, lineHeight: 1.5,
          // Matches the error red already used in the email templates.
          // 6.25:1 on --bg-warm (#FAF9F7), comfortably past WCAG AA.
          color: '#B42318', marginTop: 12, marginBottom: 0,
        }}>
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn-primary"
        disabled={state === 'sending'}
        style={{
          marginTop: 14,
          width: '100%',
          minHeight: 46,
          fontSize: 15,
          opacity: state === 'sending' ? 0.65 : 1,
          cursor: state === 'sending' ? 'progress' : 'pointer',
        }}
      >
        {state === 'sending' ? 'Sending…' : 'Ask for a price'}
      </button>
      {onBackToSearch && (
        <button type="button" className="pf-ask pf-ask-link" onClick={onBackToSearch}>
          Search for it on the map instead
        </button>
      )}
    </form>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontFamily: 'var(--font-dm-sans)',
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--text-secondary)',
  marginBottom: 6,
}

// 16px keeps iOS Safari from zooming the viewport on focus.
//
// The fill and border are both overridden on purpose. `.field-input` is warm
// (--bg-warm) so it reads as a recess against the white quote card, but this
// panel is itself warm, so the default field dissolves into it: the fills are
// identical and the only boundary left is a --border hairline at 1.23:1.
// White fill alone does not fix that (1.05:1 against the panel), so the
// boundary is carried by an explicit border instead: #8B8A88 measures 3.28:1
// against the panel and 3.45:1 against the fill, clearing WCAG 2.2 SC 1.4.11.
// Focus still reads distinctly through .field-input:focus's accent ring.
const askInputStyle: React.CSSProperties = {
  height: 46,
  fontSize: 16,
  background: '#fff',
  border: '1px solid #8B8A88',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  // Stable, unique id so the <label> is programmatically tied to its control
  // (WCAG 4.1.2 / axe select-name). We clone the child to inject the id,
  // for the Destination <select> this gives it an accessible name.
  const id = useId()
  const control = isValidElement(children)
    ? cloneElement(children as React.ReactElement, { id })
    : children
  return (
    <div style={{ marginBottom: 18 }}>
      <label
        htmlFor={id}
        style={{
          display: 'block',
          fontFamily: 'var(--font-dm-sans)',
          fontSize: 13,
          fontWeight: 600,
          color: 'var(--text-secondary)',
          marginBottom: 8,
        }}
      >
        {label}
      </label>
      {control}
    </div>
  )
}

function TripToggle({
  active,
  onClick,
  title,
  sub,
  badge,
}: {
  active: boolean
  onClick: () => void
  title: string
  sub: string
  badge?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      // Which of the two is chosen, for a screen reader and a browsing agent;
      // the colour alone said it only to someone looking.
      aria-pressed={active}
      style={{
        flex: 1,
        padding: '14px 18px',
        borderRadius: 'var(--r-md)',
        border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
        background: active ? 'var(--accent)' : '#fff',
        color: active ? '#fff' : 'var(--text-primary)',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease',
        position: 'relative',
      }}
    >
      <span
        style={{
          display: 'block',
          fontFamily: 'var(--font-dm-sans)',
          fontWeight: 700,
          fontSize: 15,
          letterSpacing: '-0.005em',
          marginBottom: 2,
        }}
      >
        {title}
      </span>
      <span
        style={{
          display: 'block',
          fontFamily: 'var(--font-dm-sans)',
          fontSize: 13,
          color: active ? 'rgba(255,255,255,0.7)' : 'var(--text-tertiary)',
        }}
      >
        {sub}
      </span>
      {/* The badge comes last in the DOM (it is absolutely positioned, so it
          still sits on the top edge): the button's name then starts with its
          visible label, "Round-trip", not "10% off". */}
      {badge && (
        <span
          style={{
            position: 'absolute',
            top: -9,
            right: 10,
            fontFamily: 'var(--font-dm-sans)',
            fontSize: 13,
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            background: 'var(--gold-text)',
            color: '#fff',
            padding: '3px 8px',
            borderRadius: 9999,
          }}
        >
          {badge}
        </span>
      )}
    </button>
  )
}

function TrustItem({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode
  title: string
  body: string
}) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span
        style={{
          flexShrink: 0,
          width: 34,
          height: 34,
          borderRadius: 10,
          background: 'var(--bg-warm)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--accent)',
        }}
      >
        {icon}
      </span>
      <div>
        <p
          style={{
            fontFamily: 'var(--font-dm-sans)',
            fontWeight: 700,
            fontSize: 14,
            letterSpacing: '-0.005em',
            color: 'var(--text-primary)',
            marginBottom: 2,
          }}
        >
          {title}
        </p>
        <p
          style={{
            fontFamily: 'var(--font-dm-sans)',
            fontSize: 13,
            color: 'var(--text-tertiary)',
            lineHeight: 1.5,
          }}
        >
          {body}
        </p>
      </div>
    </div>
  )
}

function CompareItem({
  title,
  items,
  bold,
}: {
  title: string
  items: string[]
  bold?: boolean
}) {
  return (
    <div
      style={{
        padding: '26px 28px',
        borderRadius: 'var(--r-xl)',
        background: bold ? '#fff' : 'var(--surface)',
        border: bold ? '1px solid var(--border-strong)' : '1px solid var(--border)',
        boxShadow: bold ? 'var(--shadow-sm)' : 'none',
        // No container opacity on the muted (taxi) card, it dimmed the body
        // text below WCAG AA (4.22:1). The de-emphasis is already carried by
        // the surface background + no shadow.
      }}
    >
      <p
        style={{
          fontFamily: 'var(--font-dm-sans)',
          fontWeight: 700,
          fontSize: 17,
          letterSpacing: '-0.01em',
          color: 'var(--text-primary)',
          marginBottom: 16,
        }}
      >
        {title}
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {items.map((item, i) => (
          <li
            key={i}
            style={{
              display: 'flex',
              gap: 10,
              fontFamily: 'var(--font-dm-sans)',
              fontSize: 14,
              color: 'var(--text-secondary)',
              lineHeight: 1.55,
            }}
          >
            <span
              style={{
                flexShrink: 0,
                marginTop: 3,
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: bold ? 'var(--emerald-dim)' : 'transparent',
                color: bold ? 'var(--emerald)' : 'var(--text-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {bold ? <Check size={12} /> : '·'}
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Lock() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }}
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

/**
 * Live social proof from real bookings, via /api/transfers/activity.
 * Tiered: the strongest claim the actual numbers make true, or nothing.
 * Never invented: every figure shown is a database count.
 */
function LiveActivityLine() {
  const [line, setLine] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/transfers/activity')
      .then((r) => (r.ok ? r.json() : null))
      .then((a) => {
        if (!alive || !a) return
        const ago = (min: number) =>
          min < 60 ? `${min} minutes ago`
          : min < 36 * 60 ? `${Math.round(min / 60)} hours ago`
          : `${Math.round(min / 1440)} days ago`
        if (a.count24h >= 2 && a.lastAgoMin != null) {
          setLine(`${a.count24h} transfers booked in the last 24 hours · last one ${ago(a.lastAgoMin)}`)
        } else if (a.lastAgoMin != null && a.lastAgoMin < 4320 && a.lastHotel) {
          setLine(`Latest booking: ${a.lastTrip} to ${a.lastHotel} · ${ago(a.lastAgoMin)}`)
        } else if (a.count30d >= 2) {
          setLine(`${a.count30d} transfers booked in the last 30 days`)
        } else if (a.lastAgoMin != null && a.lastHotel) {
          setLine(`Latest booking: ${a.lastTrip} to ${a.lastHotel}`)
        }
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  if (!line) return null
  return (
    <p className="xfer-quote-activity">
      <span className="xfer-quote-activity-dot" aria-hidden />
      {line}
    </p>
  )
}

function RouteSection({
  id,
  heading,
  travel,
  price,
  destinationId,
  body,
  onSelect,
}: {
  id: string
  heading: string
  travel: string
  price: number
  destinationId: string
  body: string
  onSelect: (destId: string) => void
}) {
  const { formatPrice } = useI18n()
  // A closed row (Dec 11 2026): the route, its drive and its fare on the row, the paragraph inside. The heading sits
  // in the summary, which HTML allows, so the route stays a heading for search and for heading navigation.
  return (
    <details id={id} className="xfer-guide-item">
      <summary>
        <span className="xfer-guide-text">
          <h3 className="xfer-guide-h3">{heading}</h3>
          <span className="xfer-guide-meta">{travel}</span>
        </span>
        <span className="xfer-guide-price">
          {/* " $108" is one text node with its space: a lone space node drops out of the row's spoken name ("From$108"). */}
          <span className="xfer-guide-price-amount"><span className="xfer-guide-price-from">From</span>{` ${formatPrice(price)}`}</span>
          <span className="xfer-guide-price-rt">round-trip</span>
        </span>
      </summary>
      <div className="xfer-guide-body">
        <p>{body}</p>
        <button
          type="button"
          className="xfer-route-block-cta"
          onClick={() => onSelect(destinationId)}
        >
          Quote this route<Arrow />
        </button>
      </div>
    </details>
  )
}
