/* GET: a page code for the public forms (see lib/antispam.ts). Asked for when
   a form appears; sent back with the form in the x-form-token header. */

import { issueFormToken } from '@/lib/antispam'

export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ token: issueFormToken() }, { headers: { 'Cache-Control': 'no-store' } })
}
