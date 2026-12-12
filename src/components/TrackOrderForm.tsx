'use client'

/* The Track my order form: order code + email or mobile. A match opens the
   order's page (the same private page as the link in the emails). */

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Locale } from '@/config/brand'
import { getTranslator } from '@/i18n/messages'
import { useFormToken } from '@/lib/use-form-token'
import { button } from '@/components/ui'
import { AuthCard, Field, FormError } from './auth/Field'
import { TrackIcon } from './HeaderIcons'

export function TrackOrderForm({ locale, signedIn }: { locale: Locale; signedIn: boolean }) {
  const t = getTranslator(locale)
  const router = useRouter()
  /* The page code that tells people from bots (lib/antispam.ts). */
  const formHeaders = useFormToken()
  const [code, setCode] = useState('')
  const [contact, setContact] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError(null)
    if (!code.trim() || !contact.trim()) {
      setError(t('track.fillBoth'))
      return
    }
    setBusy(true)
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: formHeaders(),
        body: JSON.stringify({ code, contact, locale }),
      })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string }
      if (data.ok && data.url) {
        router.push(data.url)
        return
      }
      setError(data.error === 'TOO_MANY' ? t('track.tooMany') : t('track.notFound'))
    } catch {
      setError(t('err.network'))
    }
    setBusy(false)
  }

  return (
    <AuthCard
      title={t('footer.trackOrder')}
      sub={
        <span className="flex items-start gap-3">
          <span className="mt-0.5 text-accent">
            <TrackIcon />
          </span>
          <span>{t('track.intro')}</span>
        </span>
      }
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormError>{error}</FormError>
        <Field
          label={t('track.code')}
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint={t('track.codeHint')}
          required
        />
        <Field
          label={t('track.contact')}
          name="contact"
          autoComplete="email"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          hint={t('track.contactHint')}
          required
        />
        <button type="submit" disabled={busy} className={`${button.primary} w-full`}>
          {busy ? '…' : t('track.find')}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {signedIn ? (
          <>
            {t('track.signedIn')}{' '}
            <Link href={`/${locale}/account/orders`} className="text-ink underline hover:no-underline">
              {t('track.myOrders')}
            </Link>
          </>
        ) : (
          <>
            {t('track.haveAccount')}{' '}
            <Link href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/account/orders`)}`} className="text-ink underline hover:no-underline">
              {t('auth.signIn')}
            </Link>
          </>
        )}
      </p>
    </AuthCard>
  )
}
