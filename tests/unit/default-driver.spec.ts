import { describe, test, expect, vi, beforeEach } from 'vitest'

/**
 * The driver a new paid ride is given (lib/default-driver): the saved, working
 * driver named as DEFAULT_DRIVER, with the details saved now, or the constant
 * whenever that cannot be read cleanly. The paid path never waits long or
 * fails because of it. Made-up details.
 *
 * This site's default driver is Alfredo, who runs the ride partner's fleet
 * (lib/dispatch DEFAULT_DRIVER, Dec 12 2026). The rules are held with a
 * made-up default driver in place of the constant (never MAPL Tours
 * Jamaica's), and the last block holds the real one.
 */
const dd = vi.hoisted(() => ({
  synthetic: { driver_name: 'Rafael Peña', driver_phone: '+1 809 555 0123', driver_vehicle: 'Hyundai H-1 van, silver', driver_plate: 'A 000123' },
  useSynthetic: true,
}))
vi.mock('@/lib/dispatch', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/dispatch')>()
  return {
    ...real,
    get DEFAULT_DRIVER() {
      return dd.useSynthetic ? dd.synthetic : real.DEFAULT_DRIVER
    },
  }
})

import { defaultDriverColumns, DEFAULT_DRIVER_WAIT_MS } from '@/lib/default-driver'

const DEFAULT_DRIVER = dd.synthetic
const row = (over: Record<string, unknown> = {}) => ({ name: DEFAULT_DRIVER.driver_name, whatsapp: '+1 809 555 0177', vehicle: 'Toyota Hiace', colour: 'white', plate: 'A 000177', active: true, ...over })
function svc(answer: unknown, opts: { throwOnFrom?: boolean; delayMs?: number } = {}) {
  const seen: Array<[string, unknown]> = []
  return {
    seen,
    from: (table: string) => {
      if (opts.throwOnFrom) throw new Error('no table')
      seen.push(['from', table])
      const q: Record<string, unknown> = {}
      q.select = (cols: string) => { seen.push(['select', cols]); return q }
      q.eq = (k: string, v: unknown) => { seen.push([`eq:${k}`, v]); return q }
      q.then = (ok: (v: unknown) => unknown) => new Promise((r) => setTimeout(() => r(answer), opts.delayMs ?? 0)).then(ok)
      return q
    },
  }
}

beforeEach(() => { dd.useSynthetic = true })

describe('defaultDriverColumns', () => {
  test('one working row: its details as a booking stores them', async () => {
    const s = svc({ data: [row()], error: null })
    expect(await defaultDriverColumns(s)).toEqual({ driver_name: DEFAULT_DRIVER.driver_name, driver_phone: '+1 809 555 0177', driver_vehicle: 'Toyota Hiace, white', driver_plate: 'A 000177' })
    expect(s.seen).toContainEqual(['from', 'drivers'])
    expect(s.seen).toContainEqual(['eq:active', true])
    expect(s.seen).toContainEqual(['eq:name', DEFAULT_DRIVER.driver_name])
  })

  test('anything else is the constant: no row, two rows, an error, a thrown read, a missing detail', async () => {
    for (const s of [
      svc({ data: [], error: null }),
      svc({ data: [row(), row({ plate: 'A 000178' })], error: null }),
      svc({ data: null, error: { message: 'down' } }),
      svc(null, { throwOnFrom: true }),
      svc({ data: [row({ plate: '' })], error: null }),
      svc({ data: [row({ active: false })], error: null }),
    ]) expect(await defaultDriverColumns(s)).toEqual({ ...DEFAULT_DRIVER })
  })

  test('a read that does not answer in time is the constant, and the paid path is not held', async () => {
    vi.useFakeTimers()
    const p = defaultDriverColumns(svc({ data: [row()], error: null }, { delayMs: 10_000 }))
    await vi.advanceTimersByTimeAsync(DEFAULT_DRIVER_WAIT_MS + 1)
    expect(await p).toEqual({ ...DEFAULT_DRIVER })
    vi.useRealTimers()
    expect(DEFAULT_DRIVER_WAIT_MS).toBeLessThanOrEqual(1500)
  })
})

describe('this site: Alfredo, the fleet manager, is the default driver (owner, Dec 12 2026)', () => {
  test('the constant names him, with the partner\'s WhatsApp, a van every party rides in, and the plate still to come', async () => {
    const real = await vi.importActual<typeof import('@/lib/dispatch')>('@/lib/dispatch')
    expect(real.DEFAULT_DRIVER).toEqual({ driver_name: 'Alfredo', driver_phone: '+1 829 964 2322', driver_vehicle: 'Air-conditioned minivan', driver_plate: '' })
  })

  test('his van and plate, once saved in the roster, are what a paid ride is stamped with', async () => {
    dd.useSynthetic = false
    const saved = svc({ data: [row({ name: 'Alfredo', whatsapp: '+1 829 964 2322', vehicle: 'Toyota Sienna', colour: 'white', plate: 'A 123456' })], error: null })
    expect(await defaultDriverColumns(saved)).toEqual({ driver_name: 'Alfredo', driver_phone: '+1 829 964 2322', driver_vehicle: 'Toyota Sienna, white', driver_plate: 'A 123456' })
    expect(saved.seen).toContainEqual(['eq:name', 'Alfredo'])
  })

  test('until then the constant, whose empty plate the day-of email reads as being confirmed', async () => {
    dd.useSynthetic = false
    const real = await vi.importActual<typeof import('@/lib/dispatch')>('@/lib/dispatch')
    expect(await defaultDriverColumns(svc({ data: [], error: null }))).toEqual({ ...real.DEFAULT_DRIVER })
    expect(await defaultDriverColumns(svc(null, { throwOnFrom: true }))).toEqual({ ...real.DEFAULT_DRIVER })
  })
})
