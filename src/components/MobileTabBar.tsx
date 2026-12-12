'use client'

/* ============================================================================
 * The bar along the bottom of a phone: Account (or Sign in) · Bag · Track
 * order. The bag sits in the middle, raised, with the item count, and opens
 * the sliding bag (BagDrawer) instead of a new page. Hidden from tablet width
 * up, where the header carries these.
 * ========================================================================== */

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { Locale } from '@/config/brand'
import { getTranslator } from '@/i18n/messages'
import { openBag } from '@/lib/bag-events'
import { BagIcon, TrackIcon, UserIcon, useBagCount } from './HeaderIcons'

export function MobileTabBar({ locale, initialCount, signedIn }: { locale: Locale; initialCount: number; signedIn: boolean }) {
  const t = getTranslator(locale)
  const pathname = usePathname()
  const count = useBagCount(initialCount)
  const base = `/${locale}`
  /* Checkout has its own buttons along the bottom; the bar would only be in the way. */
  if (pathname?.startsWith(`${base}/checkout`)) return null

  const accountHref = signedIn ? `${base}/account` : `${base}/sign-in`
  const onAccount = pathname?.startsWith(`${base}/account`) || pathname?.startsWith(`${base}/sign-in`)
  const onTrack = pathname?.startsWith(`${base}/track`)
  const item = (active: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-1 text-[11px] ${active ? 'text-accent' : 'text-muted hover:text-ink'}`

  return (
    <nav
      aria-label={t('nav.quick')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex h-16 max-w-md items-stretch">
        <Link href={accountHref} className={item(Boolean(onAccount))}>
          <span className="relative">
            <UserIcon />
            {signedIn && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-accent" />}
          </span>
          {signedIn ? t('nav.account') : t('auth.signIn')}
        </Link>

        <div className="flex flex-1 justify-center">
          <a
            href={`${base}/cart`}
            onClick={(e) => {
              e.preventDefault()
              openBag()
            }}
            aria-label={t('nav.bagCount', { n: count })}
            className="-mt-5 flex flex-col items-center gap-1 text-[11px] font-semibold text-ink"
          >
            <span className="relative grid h-14 w-14 place-items-center rounded-full border-4 border-paper bg-accent text-accent-ink shadow-lg">
              <BagIcon />
              {count > 0 && (
                <span
                  aria-hidden
                  className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-heading px-1 text-[10px] font-bold leading-none text-paper tabular-nums"
                >
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </span>
            {t('nav.bag')}
          </a>
        </div>

        <Link href={`${base}/track`} className={item(Boolean(onTrack))}>
          <TrackIcon />
          {t('nav.track')}
        </Link>
      </div>
    </nav>
  )
}
