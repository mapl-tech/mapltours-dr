/**
 * The six ride areas, west to east, with no data behind them: what a page needs to name and link an area without
 * loading the ride card. The footer, on every page and in the browser, reads this; lib/transfer-areas re-exports it
 * and adds the fares, hotels and drives (split out Dec 12 2026, when the footer began linking the area pages).
 * tests/unit/transfer-areas.spec.ts holds the list to the card's areas.
 */
export interface TransferArea {
  /** The path segment, /transfers/to/<slug>, and the ride area's own key ("sosua", "playa-dorada"). */
  slug: string
  /** The page title before " | MAPL Tours Dominican Republic". */
  title: string
  /** The area's short name, on the map and in its caption ("Playa Dorada" for Playa Dorada & Costa Dorada). */
  mapName: string
  /** The name in a list of links, where the short name would say something else: "Puerto Plata city" beside the
   *  footer's "Puerto Plata" tours link (two links of one name to two places). Else the short name. */
  linkName?: string
}

/** West to east along the coast. */
export const TRANSFER_AREAS: TransferArea[] = [
  { slug: 'maimon', title: 'Puerto Plata Airport to Maimón & Amber Cove Transfers', mapName: 'Maimón' },
  { slug: 'cofresi', title: 'Puerto Plata Airport to Cofresí & Costambar Transfers', mapName: 'Cofresí' },
  { slug: 'puerto-plata', title: 'Puerto Plata Airport to Puerto Plata City Transfers', mapName: 'Puerto Plata', linkName: 'Puerto Plata city' },
  { slug: 'playa-dorada', title: 'Puerto Plata Airport to Playa Dorada Transfers', mapName: 'Playa Dorada' },
  { slug: 'sosua', title: 'Puerto Plata Airport to Sosúa Transfers', mapName: 'Sosúa' },
  { slug: 'cabarete', title: 'Puerto Plata Airport to Cabarete Transfers', mapName: 'Cabarete' },
]

export const areaPath = (area: Pick<TransferArea, 'slug'>) => `/transfers/to/${area.slug}`
