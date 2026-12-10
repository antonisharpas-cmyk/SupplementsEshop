/* ============================================================================
 * Spam protection for the public forms: customer service chat, newsletter,
 * Notify me, sign up, forgot password and checkout.
 *
 * A bot is caught by any of these:
 *   · No page code. Each form gets a signed code from /api/form-token when the
 *     page opens (header x-form-token). Bots that post straight to the server
 *     do not have one.
 *   · Too fast. People need a few seconds to fill in a form; the code carries
 *     the time it was given.
 *   · Hidden trap field (website), which only bots fill in. Checked by each
 *     route as before.
 *   · Spam links: a link in a name, more than 2 links in a message, or the
 *     link markup spam tools use.
 *   · Repeats: the same email sending the same message twice within a day.
 *
 * What a blocked request gets is up to the route: forms a bot fills in for
 * spam answer "thank you" and do nothing; sign up and checkout show a real
 * message, so a person who was too quick can simply try again. Every block is
 * written to the log as "Spam blocked".
 * ========================================================================== */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { clientKey } from '@/lib/rate-limit'

const SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'aionix-dev-form-secret'
const MAX_AGE_MS = 7 * 24 * 3600 * 1000

const sign = (ts: string) => createHmac('sha256', SECRET).update(`form:${ts}`).digest('base64url').slice(0, 32)

/** A new page code: the time it was given, signed. */
export function issueFormToken(now = Date.now()): string {
  const ts = String(now)
  return `${ts}.${sign(ts)}`
}

/** How old a page code is in milliseconds, or null when it is missing or forged. */
function tokenAge(token: string | null, now = Date.now()): number | null {
  if (!token) return null
  const [ts, sig] = token.split('.')
  if (!ts || !sig || !/^\d{10,16}$/.test(ts)) return null
  const want = Buffer.from(sign(ts))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  return now - Number(ts)
}

const LINK = /(https?:\/\/|www\.)\S+/gi
const MARKUP = /\[url[=\]]|\[link[=\]]|<a\s+href|\]\(https?:/i

/** A name with a link, a message with more than 2 links, or spam tool markup. */
export function looksLikeLinkSpam(fields: { name?: string | null; message?: string | null }): string | null {
  const name = fields.name ?? ''
  const message = fields.message ?? ''
  if (/(https?:\/\/|www\.|\.(com|ru|xyz|top|biz|info|io)\b)/i.test(name)) return 'link in name'
  if (MARKUP.test(name) || MARKUP.test(message)) return 'link markup'
  if ((message.match(LINK) ?? []).length > 2) return 'too many links'
  return null
}

/* The same email with the same message within a day. Kept in memory: the shop
   runs on one server, and a restart only forgets the last day's messages. */
const seen = new Map<string, number>()
const DAY = 24 * 3600 * 1000

function isRepeat(email: string, message: string, now = Date.now()): boolean {
  if (seen.size > 5000) for (const [k, at] of seen) if (now - at > DAY) seen.delete(k)
  const key = createHash('sha256')
    .update(`${email.trim().toLowerCase()}|${message.trim().replace(/\s+/g, ' ').toLowerCase()}`)
    .digest('hex')
  const at = seen.get(key)
  if (at && now - at < DAY) return true
  seen.set(key, now)
  return false
}

export type SpamCheck = {
  /** Seconds a person needs at least, from opening the page to sending. */
  minSeconds?: number
  /** Skip the page code and time checks (a signed in customer). */
  trusted?: boolean
  name?: string | null
  message?: string | null
  /** With message: refuse the same email and message twice within a day. */
  repeatEmail?: string | null
}

/**
 * null: looks like a person. Otherwise the reason it was blocked, already
 * written to the log. Run it after the route's own validation.
 */
export function spamReason(request: Request, route: string, check: SpamCheck = {}): string | null {
  let reason: string | null = null
  if (!check.trusted) {
    const age = tokenAge(request.headers.get('x-form-token'))
    if (age === null) reason = 'no page code'
    else if (age < (check.minSeconds ?? 3) * 1000) reason = 'sent too fast'
    else if (age > MAX_AGE_MS) reason = 'page code too old'
  }
  reason ??= looksLikeLinkSpam(check)
  if (!reason && check.repeatEmail && check.message && isRepeat(check.repeatEmail, check.message)) reason = 'same message twice'
  if (reason) console.warn(`[${route}] Spam blocked: ${reason} (${clientKey(request)})`)
  return reason
}
