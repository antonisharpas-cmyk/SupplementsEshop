/* robots.txt. Until launch (ALLOW_INDEXING not true) crawlers may still read
   the pages, so they see the "noindex" on each one and drop anything they had
   already found; blocking them here would hide that instruction. The admin,
   the API and customer accounts are never for search engines. */

import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/en/account', '/el/account', '/ru/account'] }],
  }
}
