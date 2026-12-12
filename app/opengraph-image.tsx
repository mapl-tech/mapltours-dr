import { ImageResponse } from 'next/og'
import { BRAND, COUNTRY, SITE_HOST } from '@/lib/region'
import { AIRPORT_CODES } from '@/lib/airports'
import { TOUR_ZONES, TOUR_ZONE_LABEL } from '@/lib/tour-zones'

// Dynamically-generated Open Graph image. Next.js builds it once at build
// time and serves it as /opengraph-image. We previously referenced
// /og-image.png in metadata, but no such file was ever committed, so
// every Twitter / Facebook / iMessage preview broke. Generating it here
// keeps it in code review and avoids committing a binary.

export const runtime = 'edge'
export const alt = `${BRAND}, Discover the ${COUNTRY} beyond the resort`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const airports = WORDS[AIRPORT_CODES.length] ?? String(AIRPORT_CODES.length)
/** "Puerto Plata", "Sosúa", "Cabarete": every town the tour regions name, in their order. */
const regions = TOUR_ZONES.flatMap((z) => TOUR_ZONE_LABEL[z].split(/, | & /))

export default async function OG() {
  // The real brand lockup (dark variant, built for dark grounds) instead of
  // tracked-out text. Satori accepts the raw ArrayBuffer as an img src. The
  // module bundles the file it names with new URL(..., import.meta.url), so it
  // reads the Dominican lockup from the brand set directly (MAPL Tours
  // Jamaica's own share logo was removed from this folder on Dec 5 2026).
  const logo = await fetch(
    new URL('../public/brand/mapl-logo-dark-og.png', import.meta.url)
  ).then((r) => r.arrayBuffer())

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          // The logo's own blues (the flag's #002D62); white text reads at about 9:1 on the lightest stop.
          background: 'linear-gradient(135deg, #001a3d 0%, #002D62 55%, #0A44A6 100%)',
          color: '#fff',
          fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        <div style={{ display: 'flex' }}>
          {/* 900 by 469 at source: 173 by 90 keeps its shape at the height the old lockup had. */}
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={logo as unknown as string} width={173} height={90} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 700,
              lineHeight: 1.04,
              letterSpacing: '-0.025em',
              marginBottom: 18,
              maxWidth: 1000,
            }}
          >
            {`Discover the ${COUNTRY} beyond the resort.`}
          </div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 400,
              lineHeight: 1.4,
              color: 'rgba(255, 255, 255, 0.86)',
              maxWidth: 880,
            }}
          >
            {`The waterfalls of Damajagua, ATVs, buggies and Puerto Plata's old town, private for your group. Private airport rides from ${airports} airports. Run by a local partner.`}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            fontSize: 18,
            color: 'rgba(255, 255, 255, 0.72)',
          }}
        >
          <span>{SITE_HOST}</span>
          <span style={{ display: 'flex', gap: 12 }}>
            {regions.flatMap((r, i) => (i === 0 ? [<span key={r}>{r}</span>] : [<span key={`dot-${r}`}>·</span>, <span key={r}>{r}</span>]))}
          </span>
        </div>
      </div>
    ),
    { ...size },
  )
}
