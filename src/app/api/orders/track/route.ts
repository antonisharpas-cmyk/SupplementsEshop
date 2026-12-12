/* ============================================================================
 * POST /api/orders/track: a customer without an account finds their order.
 *
 * Needs the order code (the random code on the confirmation and in every
 * email, for example AX-7K2M9QX4) AND the email or mobile number used at
 * checkout. A match answers with the order's private link; anything else gets
 * the same "we could not find it", so the form cannot be used to test codes
 * or contact details. Limited per visitor, with the bot checks of the other
 * public forms (lib/antispam.ts).
 * ========================================================================== */

import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { orders } from '@/db/schema'
import { clientKey, hitAll } from '@/lib/rate-limit'
import { spamReason } from '@/lib/antispam'
import { normalisePhone } from '@/lib/validation'
import { getSetting } from '@/lib/settings'

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const schema = z.object({
  code: z.string().trim().min(4).max(30),
  contact: z.string().trim().min(3).max(255),
  locale: z.enum(['en', 'el', 'ru']).default('en'),
})

/** "ax-7k2m 9qx4", "7K2M9QX4" and "AX-7K2M9QX4" are the same code. */
function cleanCode(raw: string) {
  return raw.toUpperCase().replace(/[\s_]+/g, '').replace(/^#/, '')
}

const lastDigits = (phone: string) => phone.replace(/\D/g, '').slice(-8)

export async function POST(request: Request) {
  const ip = clientKey(request)
  const limited = hitAll([
    [`track:${ip}`, 10, 15 * 60],
    [`track-day:${ip}`, 40, 24 * 3600],
  ])
  if (!limited.ok) return json({ ok: false, error: 'TOO_MANY' }, 429)

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ ok: false, error: 'NOT_FOUND' }, 404)
  if (spamReason(request, 'api/orders/track', { minSeconds: 2 })) return json({ ok: false, error: 'NOT_FOUND' }, 404)

  const code = cleanCode(parsed.data.code)
  /* With or without the shop's prefix in front. */
  const prefix = String(await getSetting('order_number_prefix')).toUpperCase()
  const candidates = code.includes('-') ? [code] : [code, `${prefix}-${code}`]
  const contact = parsed.data.contact
  const isEmail = contact.includes('@')

  const rows = await db
    .select({ orderNumber: orders.orderNumber, email: orders.email, phone: orders.phone, accessToken: orders.accessToken })
    .from(orders)
    .where(sql`upper(${orders.orderNumber}) in (${sql.join(candidates.map((c) => sql`${c}`), sql`, `)})`)
    .limit(3)

  const phone = isEmail ? null : normalisePhone(contact)
  const found = rows.find((o) =>
    isEmail
      ? o.email.trim().toLowerCase() === contact.toLowerCase()
      : Boolean(phone) && lastDigits(o.phone) === lastDigits(phone!) && lastDigits(phone!).length === 8,
  )
  if (!found?.accessToken) {
    console.warn(`[api/orders/track] not found (${ip})`)
    return json({ ok: false, error: 'NOT_FOUND' }, 404)
  }
  return json({ ok: true, url: `/${parsed.data.locale}/order/${found.orderNumber}?t=${found.accessToken}` })
}
