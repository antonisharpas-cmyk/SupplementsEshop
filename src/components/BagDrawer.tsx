'use client'

/* ============================================================================
 * The bag, sliding in over the page instead of opening a new one.
 *
 * On a phone it rises from the bottom (a sheet with a handle); on a larger
 * screen it slides in from the right. It opens on the `bag:open` event
 * (lib/bag-events.ts) from the header bag and the phone's bottom bar, loads
 * the bag from the server (GET /api/cart) and changes quantities the same way
 * the bag page does (POST /api/cart), so the totals are always the server's.
 *
 * Checkout goes to the checkout page; "Keep browsing" just closes it. The
 * full bag page (/cart) still exists for promo codes and delivery details.
 * ========================================================================== */

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { Locale } from '@/config/brand'
import { getTranslator } from '@/i18n/messages'
import { tField as tr } from '@/i18n/field'
import type { CartView } from '@/lib/cart'
import { BAG_OPEN_EVENT, announceBagCount } from '@/lib/bag-events'
import { button } from '@/components/ui'

export function BagDrawer({ locale }: { locale: Locale }) {
  const t = getTranslator(locale)
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<CartView | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const money = (c: number) =>
    new Intl.NumberFormat(locale === 'el' ? 'el-GR' : locale === 'ru' ? 'ru-RU' : 'en-IE', {
      style: 'currency',
      currency: view?.totals.currency ?? 'EUR',
    }).format(c / 100)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/cart', { cache: 'no-store' })
      const data = (await res.json()) as { ok?: boolean } & CartView
      if (data.ok) {
        setView(data)
        announceBagCount(data.totals.itemCount)
      } else setError(t('err.generic'))
    } catch {
      setError(t('err.network'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    const on = () => {
      setOpen(true)
      void load()
    }
    window.addEventListener(BAG_OPEN_EVENT, on)
    return () => window.removeEventListener(BAG_OPEN_EVENT, on)
  }, [load])

  /* Close when the page changes (Checkout, a product link). */
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setOpen(false)
  }

  /* Escape closes; the page behind does not scroll while it is open. */
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', key)
      document.body.style.overflow = overflow
    }
  }, [open])

  async function setQuantity(variantId: string, quantity: number) {
    setBusy(variantId)
    setError(null)
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId, quantity }),
      })
      const data = (await res.json()) as { ok?: boolean; message?: string; cartCount?: number }
      if (!res.ok || !data.ok) setError(data.message ?? t('err.generic'))
      else announceBagCount(data.cartCount)
      await load()
      router.refresh()
    } catch {
      setError(t('err.network'))
    } finally {
      setBusy(null)
    }
  }

  if (!open) return null
  const lines = view?.lines ?? []
  const empty = !loading && view !== null && lines.length === 0
  const total = view ? view.totals.totalCents - view.totals.deliveryCents : 0

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={t('cart.title')}>
      <button type="button" className="absolute inset-0 bg-black/60" aria-label={t('nav.close')} onClick={() => setOpen(false)} />

      <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl border-t border-line bg-paper shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[26rem] md:rounded-none md:border-t-0 md:border-l">
        {/* the handle, on a phone */}
        <div className="flex justify-center pt-3 md:hidden" aria-hidden>
          <span className="h-1.5 w-12 rounded-full bg-line-strong" />
        </div>

        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-xl font-semibold">{t('cart.title')}</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label={t('nav.close')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-paper-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5">
          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-sale/40 bg-sale/5 px-4 py-3 text-sm text-sale">
              {error}
            </p>
          )}
          {loading && !view && <p className="py-10 text-center text-sm text-muted">{t('cart.updating')}</p>}
          {empty && (
            <div className="py-12 text-center">
              <p className="text-sm text-muted">{t('cart.empty')}</p>
              <button type="button" onClick={() => setOpen(false)} className={`${button.secondary} mt-5`}>
                {t('cart.emptyCta')}
              </button>
            </div>
          )}
          <ul className="divide-y divide-[var(--color-line)]">
            {lines.map((line) => {
              const name = tr(line.productName, locale)
              const lineBusy = busy === line.variantId
              return (
                <li key={line.variantId} className="flex gap-4 py-4">
                  <Link href={`/${locale}/products/${line.productSlug}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-paper-2">
                    {line.imageUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={line.imageUrl} alt={name} className="h-full w-full object-contain" />
                    )}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-heading">{name}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {[line.colorName ? tr(line.colorName, locale) : null, line.size].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void setQuantity(line.variantId, 0)}
                        disabled={lineBusy}
                        aria-label={`${t('cart.remove')}: ${name}`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-sale disabled:opacity-40"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                    {!line.isAvailable && <p className="mt-1 text-xs text-sale">{t('cart.lineUnavailable', { n: line.availableIncludingThisCart })}</p>}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                      <div className="flex items-center rounded-full border border-line">
                        <button
                          type="button"
                          disabled={lineBusy}
                          onClick={() => void setQuantity(line.variantId, line.quantity - 1)}
                          className="h-9 w-9 rounded-full text-sm hover:bg-paper-2 disabled:opacity-40"
                          aria-label="−"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-sm tabular-nums">{line.quantity}</span>
                        <button
                          type="button"
                          disabled={lineBusy || line.quantity >= Math.min(20, line.availableIncludingThisCart)}
                          onClick={() => void setQuantity(line.variantId, line.quantity + 1)}
                          className="h-9 w-9 rounded-full text-sm hover:bg-paper-2 disabled:opacity-40"
                          aria-label="+"
                        >
                          +
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums">{money(line.lineFinalCents)}</p>
                        {line.unitDiscountCents > 0 && <p className="text-xs text-muted line-through">{money(line.listCents * line.quantity)}</p>}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        {lines.length > 0 && (
          <div className="border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex items-baseline justify-between">
              <span className="text-base">{t('bag.totalVat')}</span>
              <span className="text-lg font-semibold tabular-nums">{money(total)}</span>
            </div>
            <p className="mt-1 text-xs text-muted">{t('bag.deliveryAtCheckout')}</p>
            <Link href={`/${locale}/checkout`} className={`${button.primary} mt-4 w-full`}>
              {t('cart.checkout')}
            </Link>
            <div className="mt-2 flex items-center justify-between">
              <button type="button" onClick={() => setOpen(false)} className="py-2 text-sm font-semibold hover:underline">
                {t('bag.keepBrowsing')}
              </button>
              <Link href={`/${locale}/cart`} className="py-2 text-sm text-muted underline hover:text-ink">
                {t('bag.viewBag')}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
