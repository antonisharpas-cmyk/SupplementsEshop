/* Track my order: for customers who ordered without an account. The order
   code from the confirmation or email, plus the email or mobile used at
   checkout, open the order's page. Signed in customers have their orders in
   the account, linked from here too. */

import type { Metadata } from 'next'
import { BRAND, isLocale, type Locale } from '@/config/brand'
import { getCurrentUser } from '@/lib/auth/session'
import { TrackOrderForm } from '@/components/TrackOrderForm'

export const metadata: Metadata = { title: 'Track my order', robots: { index: false, follow: false } }

export default async function TrackPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params
  const locale = (isLocale(raw) ? raw : BRAND.market.defaultLocale) as Locale
  const user = await getCurrentUser()
  return <TrackOrderForm locale={locale} signedIn={Boolean(user)} />
}
