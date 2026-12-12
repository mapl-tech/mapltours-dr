import { pageMetadata } from '@/lib/page-metadata'
import { GIFT_MIN, GIFT_MAX } from '@/lib/gift-cards'
import { BRAND } from '@/lib/region'
import GiftCardsView from '@/components/GiftCardsView'

export const metadata = pageMetadata({
  title: 'Dominican Republic Gift Cards for Tours and Transfers',
  description: `Give a ${BRAND} gift card from $${GIFT_MIN} to $${GIFT_MAX.toLocaleString('en-US')}, good for any private tour or airport ride on the north coast.`,
  path: '/gifts',
})

export default function GiftsPage() {
  return <GiftCardsView />
}
