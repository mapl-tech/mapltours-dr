/**
 * Per-tour detail: what actually happens, what the price covers, what to bring,
 * and who it suits. Written from the operator's rate card and the well-known
 * facts of each attraction.
 *
 * NO LONGER RENDERED. The details dialog (components/TourDetailsSheet.tsx) now
 * reads the detail fields on Experience itself, which cover the whole
 * catalogue; this module only ever covered ids 1 to 15. Kept for
 * `confirmWithOperator` — the checklist of facts a human still needs to verify
 * with Collin.
 *
 * Kept OUT of lib/experiences.ts on purpose. That file is the pricing source of
 * truth and is read by /api/checkout on every request; copy has no business
 * being in the hot path of the money flow, and keeping them apart means editing
 * a description can never disturb a price.
 *
 * `confirmWithOperator` is the honest part: things a human should verify with
 * Collin before they are treated as promises (third-party minimum ages, whether
 * a party of three needs two rafts, wet-weather policy). They are NOT rendered
 * to guests.
 */

export interface TourDetail {
  /** What happens, in order, in 2-3 sentences. */
  about: string
  included: string[]
  bring: string[]
  minAge: string
  maxGroup: string
  fitness: string
  goodToKnow: string[]
  /** Internal only. Never rendered. */
  confirmWithOperator: string[]
}

/** None: MAPL Tours Jamaica's notes were for its own tours, by ids this catalogue reuses. */
export const TOUR_DETAILS: Record<number, TourDetail> = {}

export function getTourDetail(id: number): TourDetail | undefined {
  return TOUR_DETAILS[id]
}
