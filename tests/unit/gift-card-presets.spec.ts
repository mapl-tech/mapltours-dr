import { describe, expect, test } from 'vitest'
import { GIFT_PRESETS } from '@/components/GiftCardsView'
import { experiences, tourPrice, zonesSold } from '@/lib/experiences'
import { isTourPaused } from '@/lib/tour-pause'

/**
 * A gift card's preset amount must buy what its line says: "A tour for two, like the cable car up Mount Isabel de
 * Torres" on a $150 card is a promise. Each line that names a tour carries `buys` (its catalogue id and the party),
 * and the tour's price for that party, from the zone it is sold in, has to fit in the amount. When the partner's net
 * rates or a published rate card move a price past an amount, this fails and the line is rewritten (Dec 10 2026: the
 * lines were rewritten for Lasanc Transfers Tours' catalogue).
 */
describe('gift card presets buy what they say', () => {
  test('every line but the first names the tour and party it is priced on', () => {
    for (const p of GIFT_PRESETS.slice(1)) expect(p.buys, p.desc).toBeDefined()
  })

  test.each(GIFT_PRESETS.filter((p) => p.buys))('$amount: $desc', (p) => {
    const tour = experiences.find((e) => e.id === p.buys!.tour)
    expect(tour, `tour ${p.buys!.tour}`).toBeDefined()
    expect(isTourPaused(tour!.id), `${tour!.title} is paused`).toBe(false)
    const zone = zonesSold(tour!.pricing)[0] ?? null
    const price = tourPrice(tour!.pricing, p.buys!.party, zone)
    expect(price, `${tour!.title} for ${p.buys!.party}`).toBeLessThanOrEqual(p.amount)
  })

  test('the amounts rise and each label is its amount', () => {
    for (let i = 1; i < GIFT_PRESETS.length; i++) expect(GIFT_PRESETS[i].amount).toBeGreaterThan(GIFT_PRESETS[i - 1].amount)
    for (const p of GIFT_PRESETS) expect(p.label).toBe(`$${p.amount}`)
  })
})
