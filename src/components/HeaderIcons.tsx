'use client'

/* The header icons, and the bag with a live item count.
 *
 * The count starts from the number the server rendered, then follows
 * `bag:count` events (lib/bag-events.ts) sent by Add to bag and the bag as
 * soon as the server confirms a change. A fresh server render (navigation,
 * refresh) also resets it, so it can never drift from the real bag for long. */

import { useEffect, useState } from 'react'
import type { Locale } from '@/config/brand'
import { getTranslator } from '@/i18n/messages'
import { BAG_EVENT, openBag } from '@/lib/bag-events'

/** The live bag count: starts from the server's number, then follows the
 *  `bag:count` events. Shared by the header bag and the phone's bottom bar. */
export function useBagCount(initialCount: number) {
  const [count, setCount] = useState(initialCount)
  const [seen, setSeen] = useState(initialCount)
  /* A new server count wins (adjusting state during render, not in an effect). */
  if (initialCount !== seen) {
    setSeen(initialCount)
    setCount(initialCount)
  }

  useEffect(() => {
    const on = (e: Event) => {
      const n = (e as CustomEvent<{ count?: number }>).detail?.count
      if (typeof n === 'number') setCount(n)
    }
    window.addEventListener(BAG_EVENT, on)
    return () => window.removeEventListener(BAG_EVENT, on)
  }, [])
  return count
}

/** The bag in the header: opens the sliding bag, never a new page. On a phone
 *  it lives in the bottom bar instead (MobileTabBar). */
export function HeaderBag({ locale, initialCount, className = '' }: { locale: Locale; initialCount: number; className?: string }) {
  const t = getTranslator(locale)
  const count = useBagCount(initialCount)
  const label = t('nav.bagCount', { n: count })

  return (
    <a
      href={`/${locale}/cart`}
      onClick={(e) => {
        e.preventDefault()
        openBag()
      }}
      aria-label={label}
      title={label}
      className={`relative grid h-9 w-9 place-items-center hover:text-ink-soft sm:h-10 sm:w-10 ${className}`}
    >
      <BagIcon />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-paper tabular-nums"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </a>
  )
}

/** A parcel with a magnifying glass: Track my order. */
export function TrackIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M20 10.5V7.5L12 3.5 4 7.5v9l8 4 1.5-.75" strokeLinejoin="round" />
      <path d="M4 7.5l8 4 8-4M12 11.5v9" strokeLinejoin="round" />
      <circle cx="17.25" cy="16.75" r="2.75" />
      <path d="M19.25 18.75 21 20.5" strokeLinecap="round" />
    </svg>
  )
}

export function BagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M5 8h14l-1 12.5H6L5 8z" strokeLinejoin="round" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" strokeLinecap="round" />
    </svg>
  )
}

export function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <circle cx="12" cy="8.5" r="3.75" />
      <path d="M4.75 20c.9-3.6 3.8-5.75 7.25-5.75S18.35 16.4 19.25 20" strokeLinecap="round" />
    </svg>
  )
}

export function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <circle cx="10.75" cy="10.75" r="6.25" />
      <path d="M15.5 15.5 20 20" strokeLinecap="round" />
    </svg>
  )
}
