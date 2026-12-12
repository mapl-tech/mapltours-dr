import { AREA_POINTS, MAP_H, MAP_W, POP, ROUTES, landPath, linePath, percentOf, project, type LngLat } from '@/lib/north-coast-map'
import { TRANSFER_AREAS, type TransferArea } from '@/lib/transfer-areas'

/**
 * The area page's map (app/transfers/to/[area]): the north coast from Maimón to Cabarete, Puerto Plata's airport, every
 * area we drive to as a dot, and the road from the airport to this one, drawn once as the page opens (still under
 * reduced motion). Under it, one line: the route and its drive. Geometry: lib/north-coast-map (OpenStreetMap's coast,
 * OSRM's roads). Styles: the .tm block in app/globals.css. Ported from MAPL Tours Jamaica's TownMap (Dec 8 2026).
 *
 * It is a picture, so a screen reader hears one image, named by what it shows; the area links further down are the way
 * to the other areas. Only the airport and this area are named on it, in HTML laid over the SVG, so the two names stay
 * sharp and never meet at any width.
 */

/** Where each area's name sits against its dot: under it by default; at the map's edges, turned inward. */
const PLACE: Record<string, string> = {
  maimon: 'tm-s',
  cabarete: 'tm-s tm-end',
}

/** The open sea's name, in the Atlantic north of the airport. */
const SEA: LngLat = [-70.52, 19.865]

export default function AreaMap({ area, drive }: { area: TransferArea; drive: string }) {
  const route = ROUTES[area.slug]
  const here = AREA_POINTS[area.slug]
  if (!route || !here) return null
  const [hx, hy] = project(here)
  const [ax, ay] = project(POP)
  const at = percentOf(here)
  const pop = percentOf(POP)
  const sea = percentOf(SEA)
  const road = linePath(route)

  return (
    <figure className="tm" role="img" aria-label={`Map of the north coast: the drive from Puerto Plata airport (POP) to ${area.mapName}, ${drive}.`}>
      <div className="tm-map">
        <svg className="tm-svg" viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true" focusable="false">
          <path className="tm-land" d={landPath()} />
          {TRANSFER_AREAS.filter((a) => a.slug !== area.slug).map((a) => {
            const [x, y] = project(AREA_POINTS[a.slug])
            return <circle key={a.slug} className="tm-dot" cx={x} cy={y} r={7} />
          })}
          <path className="tm-road-under" d={road} />
          <path className="tm-road" d={road} pathLength={1} />
          <circle className="tm-airport" cx={ax} cy={ay} r={12} />
          <circle className="tm-here-halo" cx={hx} cy={hy} r={22} />
          <circle className="tm-here" cx={hx} cy={hy} r={12} />
        </svg>
        <span className="tm-sea" style={{ left: `${sea.left}%`, top: `${sea.top}%` }} aria-hidden="true">Atlantic Ocean</span>
        <span className="tm-label tm-label--pop tm-n" style={{ left: `${pop.left}%`, top: `${pop.top}%` }} aria-hidden="true">
          <svg className="tm-plane" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
            <path d="M12 2c.8 0 1.4.7 1.4 1.5V9l7.6 4.4v2l-7.6-2.2v4.9l2.2 1.6V21L12 20.2 8.4 21v-1.3l2.2-1.6v-4.9L3 15.4v-2L10.6 9V3.5C10.6 2.7 11.2 2 12 2z" />
          </svg>
          POP
        </span>
        <span className={`tm-label tm-label--here ${PLACE[area.slug] ?? 'tm-s'}`} style={{ left: `${at.left}%`, top: `${at.top}%` }} aria-hidden="true">
          {area.mapName}
        </span>
      </div>
      <div className="tm-caption" aria-hidden="true">
        <span className="tm-route">POP to {area.mapName}</span>
        <span className="tm-drive">{drive}</span>
      </div>
    </figure>
  )
}
