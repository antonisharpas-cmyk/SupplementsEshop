/* ============================================================================
 * Registration, step 1 — spec section 9.
 *
 * Takes the details, checks the email and phone are free, hashes the
 * password, parks the whole thing on a one-time code and emails the code.
 * An email that already has an account is told so ("sign in instead").
 * A corrected email from the code screen (previousEmail) first cancels the
 * code sent to the mistyped address. NO user row is
 * created here: an unverified signup leaves nothing behind but an OTP row that
 * expires in ten minutes.
 *
 * The response never says whether the code was correct, never returns the code,
 * and never echoes the password.
 * ========================================================================== */

import { z } from 'zod'
import { OtpError, OTP_TTL_SECONDS, issueRegistrationOtp, withdrawLatestOtp, withdrawMistypedRegistration } from '@/lib/auth/otp'
import { getTranslator } from '@/i18n/messages'
import { asEmailLocale } from '@/lib/mailer'
import { sendTemplate } from '@/lib/mailer'
import { registerRequestSchema } from '@/lib/validation'
import { clientKey, hitAll } from '@/lib/rate-limit'
import { spamReason } from '@/lib/antispam'

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  /* Every sign-up sends an email: a script inventing addresses would burn the
     shop's sending reputation. A family on one connection still fits. */
  if (!hitAll([[`register:${clientKey(request)}`, 5, 15 * 60], [`register-day:${clientKey(request)}`, 20, 24 * 3600]]).ok) {
    return Response.json({ ok: false, error: 'TOO_MANY', message: 'Too many sign-ups from here. Please try again later.' }, { status: 429 })
  }
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return json({ ok: false, error: 'INVALID_JSON' }, 400)
  }

  const parsed = registerRequestSchema.safeParse(raw)
  if (!parsed.success) {
    /* Field-level messages, so the form can put each one next to its input. */
    const tree = z.treeifyError(parsed.error)
    return json({ ok: false, error: 'INVALID_INPUT', fields: tree }, 422)
  }

  /* No page code, too fast, or a link in the name. A person who was simply
     very quick sees a message and tries again; nothing is sent. */
  if (spamReason(request, 'api/auth/register', { minSeconds: 2, name: `${parsed.data.firstName} ${parsed.data.lastName}` })) {
    const t = getTranslator(asEmailLocale(parsed.data.locale))
    return json({ ok: false, error: 'TRY_AGAIN', message: t('err.tryAgain') }, 400)
  }

  try {
    const { confirmPassword: _confirm, previousEmail, ...details } = parsed.data
    void _confirm
    /* Wrong email corrected on the code screen: the old code stops working. */
    if (previousEmail && previousEmail.toLowerCase() !== details.email.toLowerCase()) {
      await withdrawMistypedRegistration(previousEmail, details.password)
    }
    const { code, expiresAt } = await issueRegistrationOtp(details)

    /* In development EMAIL_PROVIDER=console prints the code to the terminal,
       which is how you finish a signup without a mail service configured. */
    const sent = await sendTemplate('auth_verification', {
      to: parsed.data.email,
      locale: parsed.data.locale,
      vars: { code, minutes: Math.round(OTP_TTL_SECONDS / 60), customer_name: parsed.data.firstName },
    })

    /* Never say "check your inbox" when nothing was sent. On the live site an
       email that did not go (no email service set, or the service refused)
       is an error the customer sees; locally the code is printed in the
       terminal instead ("logged"), which is the documented way to test. */
    const notSent = sent.status === 'failed' || (sent.status === 'logged' && process.env.NODE_ENV === 'production')
    if (notSent) {
      console.error('[api/auth/register] verification email NOT sent:', sent.status, sent.detail ?? 'no email service configured (EMAIL_PROVIDER)')
      await withdrawLatestOtp(parsed.data.email, 'REGISTRATION').catch(() => undefined)
      const t = getTranslator(asEmailLocale(parsed.data.locale))
      return json({ ok: false, error: 'EMAIL_NOT_SENT', message: t('auth.emailNotSent') }, 503)
    }

    return json({
      ok: true,
      email: parsed.data.email,
      expiresAt,
      ttlSeconds: OTP_TTL_SECONDS,
    })
  } catch (err) {
    if (err instanceof OtpError) {
      /* EMAIL_TAKEN / PHONE_TAKEN / RATE_LIMITED / COOLDOWN, each already
         carries a message a customer can act on. */
      const status = err.code === 'RATE_LIMITED' || err.code === 'COOLDOWN' ? 429 : 409
      return json(
        { ok: false, error: err.code, message: err.message, retryAfter: err.retryAfterSeconds },
        status,
      )
    }
    console.error('[api/auth/register] failed', err)
    return json({ ok: false, error: 'REGISTRATION_FAILED', message: 'Something went wrong.' }, 500)
  }
}
