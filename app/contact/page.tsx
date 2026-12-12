import type { Metadata } from 'next'
import ContactView from '@/components/ContactView'

export const metadata: Metadata = {
  title: 'Contact Us',
  description: 'Get in touch with MAPL Tours Dominican Republic about an airport ride, a tour or a booking. We answer every message.',
  alternates: {
    canonical: 'https://mapltoursdr.com/contact',
  },
}

export default function ContactPage() {
  return <ContactView />
}
