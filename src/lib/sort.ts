/* Sorting report tables by clicking a column name: ?sort=<column>&dir=asc|desc
   in the address, so a sorted table can be shared, kept when filters change
   and downloaded to Excel in the same order. */

export type SortDir = 'asc' | 'desc'
export type Sort<K extends string> = { key: K; dir: SortDir }
type SP = Record<string, string | string[] | null | undefined> | URLSearchParams

export function readSort<K extends string>(sp: SP, keys: readonly K[], fallback: Sort<K>): Sort<K> {
  const get = (k: string) => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k]
    return typeof v === 'string' ? v : ''
  }
  const key = keys.find((k) => k === get('sort'))
  if (!key) return fallback
  return { key, dir: get('dir') === 'desc' ? 'desc' : get('dir') === 'asc' ? 'asc' : fallback.dir }
}

/** A copy, sorted. Stable, so equal rows keep their order; empty values always go last. */
export function sortBy<T>(rows: readonly T[], value: (r: T) => string | number | null | undefined, dir: SortDir): T[] {
  const sign = dir === 'asc' ? 1 : -1
  return rows
    .map((r, i) => ({ r, i, v: value(r) }))
    .sort((a, b) => {
      const ae = a.v === null || a.v === undefined || a.v === ''
      const be = b.v === null || b.v === undefined || b.v === ''
      if (ae || be) return ae && be ? a.i - b.i : ae ? 1 : -1
      const c =
        typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'en', { numeric: true, sensitivity: 'base' })
      return c === 0 ? a.i - b.i : c * sign
    })
    .map((x) => x.r)
}

/** The sort as address parameters, to keep it in other links. */
export const sortParams = (s: Sort<string>, fallback: Sort<string>): Record<string, string> =>
  s.key === fallback.key && s.dir === fallback.dir ? {} : { sort: s.key, dir: s.dir }
