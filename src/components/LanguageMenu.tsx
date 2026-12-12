'use client'

/* The language switch in the header: a small button with the current
   language (EN ▾) that opens a list. Staying on the same page: /en/products/x
   becomes /el/products/x (LocaleLink). */

import { useEffect, useRef, useState } from 'react'
import { LocaleLink } from './LocaleLink'
import { LOCALES, LOCALE_LABELS, type Locale } from '@/config/brand'

const short = (code: string) => (code === 'el' ? 'ΕΛ' : code.toUpperCase())

export function LanguageMenu({ locale, label }: { locale: Locale; label: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  /* A click anywhere else, or Escape, closes it. */
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${LOCALE_LABELS[locale]}`}
        className="flex h-9 items-center gap-1 rounded-full px-2 text-[11px] font-semibold uppercase text-ink hover:text-accent sm:h-10"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z" />
        </svg>
        {short(locale)}
        <svg aria-hidden viewBox="0 0 20 20" className={`h-3 w-3 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} fill="currentColor">
          <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z" />
        </svg>
      </button>

      {open && (
        <ul role="menu" aria-label={label} className="absolute right-0 top-full z-50 mt-1 min-w-40 rounded-2xl border border-line bg-paper py-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]">
          {LOCALES.map((code) => (
            <li key={code} role="none">
              <LocaleLink
                role="menuitem"
                code={code}
                hrefLang={code}
                aria-current={code === locale ? 'true' : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between gap-4 px-4 py-2 text-sm hover:bg-paper-2 ${code === locale ? 'text-accent' : 'text-ink'}`}
              >
                {LOCALE_LABELS[code]}
                <span className="text-[11px] font-semibold text-muted">{short(code)}</span>
              </LocaleLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
