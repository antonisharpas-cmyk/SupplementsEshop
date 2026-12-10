'use client'

/* The page code for a public form (lib/antispam.ts): fetched once when the
   form appears, sent with the form as the x-form-token header.

     const formHeaders = useFormToken()
     fetch('/api/…', { method: 'POST', headers: formHeaders(), body })
*/

import { useCallback, useEffect, useRef } from 'react'

export function useFormToken() {
  const token = useRef('')
  useEffect(() => {
    let live = true
    fetch('/api/form-token', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { token?: string }) => {
        if (live && d.token) token.current = d.token
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return useCallback(
    (extra: Record<string, string> = {}): Record<string, string> => ({ 'Content-Type': 'application/json', 'x-form-token': token.current, ...extra }),
    [],
  )
}
