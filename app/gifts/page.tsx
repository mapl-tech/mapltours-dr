import type { Metadata } from 'next'
import GiftCardsView from '@/components/GiftCardsView'

export const metadata: Metadata = {
  title: 'Gift Cards',
  description: 'Give the gift of the Dominican Republic. MAPL Tours Dominican Republic gift cards: good for any tour or airport transfer on the site.',
  alternates: {
    canonical: 'https://mapltoursdr.com/gifts',
  },
}

export default function GiftsPage() {
  return <GiftCardsView />
}
