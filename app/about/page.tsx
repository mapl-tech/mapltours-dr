import type { Metadata } from 'next'
import Image from 'next/image'
import { singleExperiences, packageExperiences } from '@/lib/experiences'
import { SITE_IMAGES, SITE_IMAGE_ALT } from '@/lib/images'
import { MAX_TRANSFER_PASSENGERS, ZONES } from '@/lib/airport-transfers'
import { AIRPORTS, AIRPORT_CODES } from '@/lib/airports'
import { ADMIN_CHARGE_PERCENT, CANCELLATION_WINDOW_HOURS } from '@/lib/refund-pricing'
import { BRAND, COUNTRY, SITE_ORIGIN } from '@/lib/region'
import Footer from '@/components/Footer'

/** The tours a guest can book today (a paused tour keeps its page but is not on sale). */
const TOURS_ON_SALE = singleExperiences.length + packageExperiences.length

/** Small counts as the page writes them in a sentence ("four airports"); anything larger stays a numeral. */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const inWords = (n: number) => WORDS[n] ?? String(n)

/** "Puerto Plata, Santiago, Santo Domingo and Punta Cana": the towns of the airports rides start from, read from lib/airports. */
const AIRPORT_TOWNS = (() => {
  const towns = AIRPORT_CODES.map((c) => AIRPORTS[c].city)
  return towns.length < 2 ? towns.join('') : `${towns.slice(0, -1).join(', ')} and ${towns[towns.length - 1]}`
})()

/** The north-coast areas the rides serve, each once (the card has a row per airport): "Puerto Plata city", "Sosúa", ... */
const AREAS_SERVED = Array.from(new Set(Object.values(ZONES).map((z) => z.area))).length

export const metadata: Metadata = {
  // Short, like every other page: the root layout's title template adds " | MAPL Tours Dominican Republic".
  title: 'About',
  description: `Who ${BRAND} is: private airport rides from ${inWords(AIRPORT_CODES.length)} airports to the north coast at one flat price per vehicle for 1 to 4 guests, and ${TOURS_ON_SALE} private tours from Puerto Plata with pickup at your hotel or cruise terminal, booked and paid online.`,
  alternates: { canonical: `${SITE_ORIGIN}/about` },
}

const VALUES = [
  {
    title: 'The whole north coast, not one resort',
    body: `Waterfalls you climb and slide, zip lines through the trees, ATVs and buggies in the mud, monkeys, rum, cigars and the painted streets of Puerto Plata's old town. The ${COUNTRY}'s north coast is not a single category, and a day here rarely is either: several of the tours pair two things, like the Damajagua falls with a zip line, or the city tour with a double ATV.`,
  },
  {
    title: 'Picked up at your hotel or your ship',
    body: 'Choose a tour, pick the day and how many of you are going, and you are picked up at your hotel anywhere from Maimón to Cabarete, or just outside the Amber Cove or Taino Bay cruise terminal, and brought back. Coming in on a cruise? The day is planned around your all-aboard time.',
  },
  {
    title: 'No car to rent',
    body: 'Every tour comes with the ride from your hotel and back in a private air-conditioned vehicle, just your group and your guide, and every airport ride is private, door to door. There is no rental car to arrange and no route to work out.',
  },
  {
    title: 'Honest about what you pay',
    body: `Every price is all-in, and nothing is added at checkout: an airport ride is one price per vehicle for 1 to 4 people and priced per person from 5 to ${MAX_TRANSFER_PASSENGERS}, and each tour shows the price for your party before you book. You book and pay online, and you do not need an account. Cancellations are flexible within ${CANCELLATION_WINDOW_HOURS} hours of booking, less a ${ADMIN_CHARGE_PERCENT} administration charge.`,
  },
]

// Counted from the catalogue and the airport list at build time, so the page
// can never claim a number the site does not sell.
const STATS = [
  { value: String(TOURS_ON_SALE), label: 'Tours' },
  { value: String(AREAS_SERVED), label: 'North-coast areas' },
  { value: String(AIRPORT_CODES.length), label: 'Airports' },
]

const GOLD = 'var(--gold)' // the logo's red bar, as a hairline
/** AA-compliant gold for text on a light surface, mirrors --gold-text. */
const GOLD_TEXT = 'var(--gold-text)'
const GOLD_WARM = 'var(--gold-warm)'
const INK = '#171614'
const INK_WARM = '#1A1917'

export default function AboutPage() {
  return (
    <div style={{ minHeight: '100vh', paddingTop: 'var(--nav-h)', background: 'var(--bg)', color: INK }}>
      {/* ═══════════════════════════════════
         HERO, cinematic full-bleed
         ═══════════════════════════════════ */}
      <section style={{
        position: 'relative',
        height: 'min(78vh, 760px)',
        minHeight: 520,
        width: '100%',
        overflow: 'hidden',
        background: INK,
      }}>
        <Image
          src={SITE_IMAGES.about}
          alt={SITE_IMAGE_ALT.about}
          fill priority sizes="100vw"
          style={{ objectFit: 'cover', objectPosition: 'center 55%' }}
        />
        {/* Ink wash, readable without washing out the image: the middle, where the heading
            wraps on a phone, is darker than Jamaica's photo needed (Dec 5 2026). */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(180deg, rgba(23,22,20,0.55) 0%, rgba(23,22,20,0.35) 30%, rgba(23,22,20,0.55) 55%, rgba(23,22,20,0.88) 100%)',
        }} />
        {/* Fine hairline at top, editorial chrome */}
        <div style={{
          position: 'absolute', top: 28,
          left: '6vw', right: '6vw',
          height: 1, background: 'rgba(255,255,255,0.22)',
        }} />

        {/* Kicker + masthead marque */}
        <div style={{
          position: 'absolute',
          top: 48,
          left: '6vw', right: '6vw',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          color: 'rgba(255,255,255,0.86)',
        }}>
          {/* Small labels over a bright photo: each on its own ink chip, so they
              read at 4.5:1 or better whatever lies under them. */}
          <span style={{
            fontFamily: 'var(--font-dm-sans)', fontSize: 12,
            fontWeight: 600, textTransform: 'uppercase',
            letterSpacing: '0.22em', color: GOLD_WARM,
            background: 'rgba(23,22,20,0.85)', padding: '5px 10px', borderRadius: 9999,
          }}>
            Our Story
          </span>
          <span style={{
            fontFamily: 'var(--font-dm-sans)', fontSize: 12,
            fontWeight: 500, textTransform: 'uppercase',
            letterSpacing: '0.26em', color: 'rgba(255,255,255,0.86)',
            background: 'rgba(23,22,20,0.85)', padding: '5px 10px', borderRadius: 9999,
          }}>
            {COUNTRY}
          </span>
        </div>

        {/* Title block, anchored bottom-left, editorial hang */}
        <div style={{
          position: 'absolute',
          bottom: 'clamp(40px, 7vh, 88px)',
          left: '6vw', right: '6vw',
          maxWidth: 1040,
        }}>
          <h1 style={{
            fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
            fontSize: 'clamp(2.75rem, 8.2vw, 6.75rem)',
            lineHeight: 0.96,
            letterSpacing: '-0.035em',
            color: '#fff',
            textWrap: 'balance',
          }}>
            Explore the {COUNTRY},<br />
            {/* White, not the gold: over the bright falls gold cannot reach 3:1. */}
            <span style={{ fontStyle: 'italic', fontWeight: 700, color: '#fff' }}>your way</span>.
          </h1>
          <p style={{
            marginTop: 'clamp(18px, 2.5vh, 28px)',
            maxWidth: 580,
            fontFamily: 'var(--font-dm-sans)',
            fontSize: 'clamp(14.5px, 1.6vw, 17px)',
            lineHeight: 1.55,
            color: 'rgba(255,255,255,0.82)',
            fontWeight: 400,
          }}>
            For visitors who would rather see the country than the inside of a resort, and would rather not rent a car to do it.
          </p>
        </div>
      </section>

      {/* ═══════════════════════════════════
         MANIFESTO, oversized pull quote
         ═══════════════════════════════════ */}
      <section style={{
        maxWidth: 1100, margin: '0 auto',
        padding: 'clamp(72px, 10vh, 140px) 6vw clamp(48px, 6vh, 80px)',
      }}>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: 12,
          fontWeight: 600, textTransform: 'uppercase',
          letterSpacing: '0.24em', color: 'var(--gold-text)',
          marginBottom: 28,
        }}>
          <span style={{ display: 'inline-block', width: 32, height: 1, background: GOLD, verticalAlign: 'middle', marginRight: 14 }} />
          Manifesto
        </p>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
          fontSize: 'clamp(1.75rem, 3.8vw, 3.1rem)',
          lineHeight: 1.12,
          letterSpacing: '-0.022em',
          color: INK,
          textWrap: 'balance',
          maxWidth: 940,
        }}>
          Pick the waterfalls, beaches and days out you want, and
          {' '}
          <span style={{ fontStyle: 'italic', color: GOLD_TEXT }}>you are picked up at your hotel and brought back</span>.
          {' '}
          Airport pickups too, timed to your flight.
        </p>
      </section>

      {/* ═══════════════════════════════════
         TWO-COLUMN: IMAGE + LONG-FORM
         ═══════════════════════════════════ */}
      <section style={{
        maxWidth: 1260, margin: '0 auto',
        padding: '0 6vw clamp(72px, 10vh, 140px)',
      }}>
        <div className="about-split">
          <div className="about-split-img">
            <Image
              src={SITE_IMAGES.aboutStory}
              alt={SITE_IMAGE_ALT.aboutStory}
              fill sizes="(max-width: 768px) 100vw, 45vw"
              style={{ objectFit: 'cover' }}
            />
            <div style={{
              position: 'absolute', left: 20, bottom: 20,
              padding: '7px 12px', borderRadius: 9999,
              background: 'rgba(23,22,20,0.72)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              color: 'rgba(255,255,255,0.92)',
              fontFamily: 'var(--font-dm-sans)', fontSize: 12,
              fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase',
            }}>
              Umbrella Street · Puerto Plata
            </div>
          </div>

          <div className="about-split-copy">
            <p style={{
              fontFamily: 'var(--font-dm-sans)', fontSize: 12,
              fontWeight: 600, textTransform: 'uppercase',
              letterSpacing: '0.24em', color: 'var(--gold-text)', marginBottom: 18,
            }}>
              What we do
            </p>
            <h2 style={{
              fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
              fontSize: 'clamp(1.5rem, 2.6vw, 2.25rem)',
              lineHeight: 1.12, letterSpacing: '-0.018em',
              color: INK, marginBottom: 24, textWrap: 'balance',
            }}>
              One coast, and everything you came for on it.
            </h2>
            <p style={{ fontSize: 16, lineHeight: 1.8, color: 'var(--text-secondary)', fontFamily: 'var(--font-dm-sans)', marginBottom: 20 }}>
              The best of the {COUNTRY}&rsquo;s north coast is a short drive from your hotel, and almost none of it is at the pool. It&rsquo;s the Damajagua waterfalls you climb, jump and slide down, the 16th-century Spanish fort at the mouth of Puerto Plata&rsquo;s harbour, the umbrellas over Umbrella Street, and the trails behind Puerto Plata on an ATV or a buggy.
            </p>
            <p style={{ fontSize: 16, lineHeight: 1.8, color: 'var(--text-secondary)', fontFamily: 'var(--font-dm-sans)', marginBottom: 20 }}>
              {BRAND} is how you reach it. Choose from {TOURS_ON_SALE} tours, each private for your group with your own guide and vehicle, picked up at your hotel or your cruise terminal and run by a local operator in Puerto Plata. You see the full price for your party before you pay.
            </p>
            <p style={{ fontSize: 16, lineHeight: 1.8, color: 'var(--text-secondary)', fontFamily: 'var(--font-dm-sans)' }}>
              We also sell private airport rides from {inWords(AIRPORT_CODES.length)} airports ({AIRPORT_TOWNS}) to hotels from Maimón to Cabarete, at one flat price per vehicle for 1 to 4 guests. The same local partner runs them with its own drivers and air-conditioned minivans. Your flight is tracked, your driver holds a sign with your name, and their name, vehicle, plate and WhatsApp reach you by email before pickup, whether or not you book anything else.
            </p>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════
         VALUES, numbered editorial list (no cards)
         ═══════════════════════════════════ */}
      <section style={{ background: '#FAF9F7' }}>
        <div style={{
          maxWidth: 1260, margin: '0 auto',
          padding: 'clamp(72px, 10vh, 140px) 6vw',
        }}>
          <div style={{
            display: 'flex', alignItems: 'baseline',
            justifyContent: 'space-between', flexWrap: 'wrap',
            gap: 24, marginBottom: 56,
          }}>
            <div>
              <p style={{
                fontFamily: 'var(--font-dm-sans)', fontSize: 12,
                fontWeight: 600, textTransform: 'uppercase',
                letterSpacing: '0.24em', color: 'var(--gold-text)', marginBottom: 14,
              }}>
                How it works
              </p>
              <h2 style={{
                fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
                fontSize: 'var(--fs-h2)',
                lineHeight: 1.08, letterSpacing: '-0.02em',
                color: INK, textWrap: 'balance', maxWidth: 720,
              }}>
                The whole country within reach, at a price you can see.
              </h2>
            </div>
            <p style={{
              fontFamily: 'var(--font-dm-sans)', fontSize: 12,
              fontWeight: 500, letterSpacing: '0.22em', textTransform: 'uppercase',
              color: 'var(--text-tertiary)',
            }}>
              Four things
            </p>
          </div>

          <ol style={{ listStyle: 'none', padding: 0, margin: 0, borderTop: '1px solid rgba(23,22,20,0.12)' }}>
            {VALUES.map((v, i) => (
              <li key={v.title} style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(56px, 92px) 1fr',
                gap: 'clamp(16px, 3vw, 48px)',
                padding: 'clamp(28px, 4.5vh, 48px) 0',
                borderBottom: '1px solid rgba(23,22,20,0.12)',
                alignItems: 'baseline',
              }}>
                <span style={{
                  fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
                  fontSize: 'clamp(1.1rem, 1.5vw, 1.35rem)',
                  letterSpacing: '0.08em',
                  color: GOLD_TEXT,
                }}>
                  {toRoman(i + 1)}.
                </span>
                <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr', maxWidth: 880 }}>
                  <h3 style={{
                    fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
                    fontSize: 'clamp(1.2rem, 2vw, 1.6rem)',
                    lineHeight: 1.2, letterSpacing: '-0.014em',
                    color: INK, textWrap: 'balance',
                  }}>
                    {v.title}
                  </h3>
                  <p style={{
                    fontFamily: 'var(--font-dm-sans)',
                    fontSize: 'clamp(14.5px, 1.2vw, 16px)',
                    lineHeight: 1.7,
                    color: 'var(--text-secondary)',
                  }}>
                    {v.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ═══════════════════════════════════
         BY THE NUMBERS, hairline-ruled row
         ═══════════════════════════════════ */}
      <section style={{
        maxWidth: 1260, margin: '0 auto',
        padding: 'clamp(72px, 10vh, 140px) 6vw',
      }}>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: 12,
          fontWeight: 600, textTransform: 'uppercase',
          letterSpacing: '0.24em', color: 'var(--gold-text)', marginBottom: 14,
          textAlign: 'center',
        }}>
          By the Numbers
        </p>
        <h2 style={{
          fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
          fontSize: 'clamp(1.5rem, 2.4vw, 2rem)',
          lineHeight: 1.12, letterSpacing: '-0.015em',
          color: INK, marginBottom: 'clamp(40px, 6vh, 72px)',
          textAlign: 'center', textWrap: 'balance',
        }}>
          Counted from what you can book.
        </h2>
        <div className="about-stats">
          {STATS.map((s) => (
            <div key={s.label} style={{
              flex: 1, padding: 'clamp(24px, 4vh, 40px) 8px',
              textAlign: 'center', position: 'relative',
            }}>
              <p style={{
                fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
                fontSize: 'clamp(3rem, 7vw, 5.5rem)',
                lineHeight: 1,
                letterSpacing: '-0.04em',
                color: INK, marginBottom: 14,
              }}>
                {s.value}
              </p>
              <p style={{
                fontFamily: 'var(--font-dm-sans)', fontSize: 12,
                fontWeight: 500, textTransform: 'uppercase',
                letterSpacing: '0.22em', color: 'var(--text-tertiary)',
              }}>
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ═══════════════════════════════════
         SIGNED CLOSING, ink band
         ═══════════════════════════════════ */}
      <section style={{
        background: INK_WARM, color: '#fff',
        padding: 'clamp(80px, 12vh, 160px) 6vw',
      }}>
        <div style={{ maxWidth: 880, margin: '0 auto', textAlign: 'center' }}>
          <p style={{
            fontFamily: 'var(--font-dm-sans)', fontSize: 12,
            fontWeight: 600, textTransform: 'uppercase',
            letterSpacing: '0.28em', color: GOLD_WARM, marginBottom: 28,
          }}>
            <span style={{ display: 'inline-block', width: 24, height: 1, background: GOLD_WARM, verticalAlign: 'middle', marginRight: 12 }} />
            A Letter
            <span style={{ display: 'inline-block', width: 24, height: 1, background: GOLD_WARM, verticalAlign: 'middle', marginLeft: 12 }} />
          </p>
          <p style={{
            fontFamily: 'var(--font-dm-sans)', fontWeight: 700,
            fontStyle: 'italic',
            fontSize: 'clamp(1.4rem, 2.6vw, 2rem)',
            lineHeight: 1.32,
            letterSpacing: '-0.01em',
            color: '#fff',
            textWrap: 'balance',
            marginBottom: 32,
          }}>
            &ldquo;Come for the beach. Stay for the waterfalls at Damajagua, the trails on an ATV and the umbrellas over Puerto Plata&rsquo;s old&nbsp;town. That is the {COUNTRY} worth the flight.&rdquo;
          </p>
          <div style={{
            display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6,
          }}>
            <span style={{
              fontFamily: 'var(--font-dm-sans)', fontWeight: 700, fontSize: 15,
              color: '#fff', letterSpacing: '-0.005em',
            }}>
              The {BRAND} Team
            </span>
            <span style={{
              fontFamily: 'var(--font-dm-sans)', fontSize: 12,
              fontWeight: 500, textTransform: 'uppercase',
              letterSpacing: '0.24em', color: 'rgba(255,255,255,0.55)',
            }}>
              Sister of MAPL Tours Jamaica
</span>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

function toRoman(n: number): string {
  const table: Array<[number, string]> = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ]
  let out = ''
  for (const [v, s] of table) {
    while (n >= v) { out += s; n -= v }
  }
  return out
}
