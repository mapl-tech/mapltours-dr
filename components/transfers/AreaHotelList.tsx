'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'
import Arrow from '@/components/ui/Arrow'

/**
 * An area page's hotels (app/transfers/to/[area]): one compact row per hotel, each a link to that hotel's own page,
 * whose quote card books it. Ported from MAPL Tours Jamaica's TownHotelList (Dec 8 2026), with one thing Jamaica has no
 * need for: four airports. "Flying into" picks one (Puerto Plata's first, every area's home), and the fare line and
 * every row's link follow it, so a guest landing in Punta Cana books the Punta Cana ride. Every hotel here costs the
 * same from a given airport, so the fare is said once, above the rows, not on each.
 *
 * The whole list is in the server's HTML, with the home airport's links, so crawlers and AI readers get every hotel.
 * Once the page is interactive a long list shows its first FIRST_ROWS hotels and "Show all", which hands focus to the
 * first hotel it reveals; without JavaScript every row shows. Areas with more than ten hotels get a search box, which
 * matches the full name and hides rows; the "Any other hotel or villa" row always stays, last.
 * Styles: the .town-* block in app/globals.css.
 */
export interface AreaHotelRow {
  /** The hotel's row without its airport ("casa-marina-beach-and-reef"): from airport X its page is /transfers/x-<key>. */
  key: string
  name: string
  shortName: string
  reopens: string | null
  other: boolean
}

export interface AreaAirportFare {
  code: string
  city: string
  oneWay: string
  roundTrip: string
  drive: string
}

/** Lower case, accents and punctuation off, "&" as "and": "Barcelo" finds "Barceló". */
export const searchText = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

/** The rows a search shows: every word typed is in the full name; the "Other" row always. */
export function matchHotels<T extends { name: string; other: boolean }>(rows: T[], query: string): T[] {
  const words = searchText(query).split(' ').filter(Boolean)
  if (!words.length) return rows
  return rows.filter((h) => h.other || words.every((w) => searchText(h.name).includes(w)))
}

/** Hotels a long list shows before "Show all": three rows of three on a laptop, nine lines on a phone. */
export const FIRST_ROWS = 9

export default function AreaHotelList({ hotels, airports, areaName, search, labelledBy }: {
  hotels: AreaHotelRow[]
  /** Every airport that sells the ride, nearest first; the first is chosen to begin with. */
  airports: AreaAirportFare[]
  areaName: string
  /** Show the search box (areas with more than ten hotels). */
  search: boolean
  /** The id of the visible question above the list ("Where are you staying?"): the search box's name. */
  labelledBy?: string
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const [expanded, setExpanded] = useState(false)
  const [code, setCode] = useState(airports[0]?.code ?? 'POP')
  const focusNext = useRef(false)
  const listRef = useRef<HTMLUListElement>(null)

  const airport = airports.find((a) => a.code === code) ?? airports[0]
  const named = hotels.filter((h) => !h.other).length
  const shown = matchHotels(hotels, query)
  const found = shown.filter((h) => !h.other).length
  const searching = searchText(query) !== ''
  const folded = ready && !expanded && !searching && named > FIRST_ROWS + 3

  useEffect(() => {
    if (!expanded || !focusNext.current) return
    focusNext.current = false
    listRef.current?.querySelectorAll<HTMLAnchorElement>('li > a')[FIRST_ROWS]?.focus()
  }, [expanded])

  return (
    <>
      <fieldset className="town-air">
        <legend className="town-air-legend">Flying into</legend>
        <div className="town-air-options">
          {airports.map((a) => (
            <label key={a.code} className="town-air-option">
              <input
                type="radio"
                name={`${id}-airport`}
                value={a.code}
                checked={a.code === code}
                onChange={() => setCode(a.code)}
                disabled={!ready && a.code !== airports[0]?.code}
              />
              <span className="town-air-chip">
                <span className="town-air-city">{a.city}</span>{' '}
                <span className="town-air-code">{a.code}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* The chosen airport's fare and drive, said once for every row: mounted at all times so a change is announced. */}
      <p className="town-air-fare" role="status" aria-live="polite">
        From {airport.city} ({airport.code}): <strong>{airport.oneWay} one way</strong> or <strong>{airport.roundTrip} round trip</strong>, for 1 to 4 guests, to every hotel in {areaName}. The drive is {airport.drive}.
      </p>

      {search ? (
        <div className="town-find" role="search">
          {labelledBy ? null : <label htmlFor={`${id}-q`} className="visually-hidden">Find your hotel in {areaName}</label>}
          <div className="town-find-box">
            <svg className="town-find-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id={`${id}-q`}
              type="search"
              className="town-find-input"
              placeholder="Type your hotel's name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={!ready}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-labelledby={labelledBy}
              aria-controls={`${id}-list`}
              aria-describedby={`${id}-count`}
            />
            {searching ? (
              <button type="button" className="town-find-clear" onClick={() => setQuery('')}>
                Clear<span className="visually-hidden"> the search</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Mounted at all times, so a change of count is announced (WCAG 4.1.3). */}
      <p id={`${id}-count`} className="town-count" role="status" aria-live="polite">
        {searching
          ? found === 0
            ? `No hotel in ${areaName} matches that. Check the spelling, or choose Any other hotel or villa.`
            : `${found} of ${named} hotels match.`
          : `${named} ${named === 1 ? 'hotel' : 'hotels'}, A to Z, and any other hotel or villa.`}
      </p>

      <ul id={`${id}-list`} className="town-list" ref={listRef}>
        {shown.map((h, i) => (
          <li key={h.key} hidden={folded && !h.other && i >= FIRST_ROWS} className={expanded && !searching && !h.other && i >= FIRST_ROWS ? 'is-new' : undefined}>
            <Link href={`/transfers/${airport.code.toLowerCase()}-${h.key}`} prefetch={false} className={`town-row${h.other ? ' town-row--other' : ''}`}>
              {/* The spaces between the parts are real text, so the link's spoken name never runs words together. */}
              <span className="town-row-name">
                {h.shortName}
                {h.reopens ? <>{' '}<span className="town-row-pill">Reopens {h.reopens}</span></> : null}
              </span>
              <Arrow className="town-row-arrow" />
            </Link>
          </li>
        )).flatMap((li, i) => (folded && i === FIRST_ROWS
          ? [
              <li key="more" className="town-more-li">
                <button type="button" className="town-more" onClick={() => { focusNext.current = true; setExpanded(true) }}>
                  Show all {named} hotels
                  <Arrow dir="down" />
                </button>
              </li>,
              li,
            ]
          : [li]))}
      </ul>
    </>
  )
}
