/* A column name that sorts the table when clicked. The arrow shows the order:
   ↑ smallest or A first, ↓ largest or Z first. Clicking again turns it round. */

import Link from 'next/link'
import type { Sort } from '@/lib/sort'

export function SortTh({
  label,
  k,
  sort,
  path,
  params = {},
  align = 'right',
  first = 'desc',
  className = '',
  title,
}: {
  label: React.ReactNode
  k: string
  sort: Sort<string>
  path: string
  /** The other filters on the page, kept when sorting. */
  params?: Record<string, string>
  align?: 'left' | 'right'
  /** The order on the first click: numbers largest first, names A first. */
  first?: 'asc' | 'desc'
  className?: string
  title?: string
}) {
  const on = sort.key === k
  const dir = on ? (sort.dir === 'asc' ? 'desc' : 'asc') : first
  const qs = new URLSearchParams({ ...params, sort: k, dir }).toString()
  return (
    <th
      className={`${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
      aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      title={title}
    >
      <Link
        href={`${path}?${qs}`}
        scroll={false}
        className={`inline-flex items-center gap-1 hover:text-ink ${align === 'right' ? 'flex-row-reverse' : ''} ${on ? 'text-accent' : ''}`}
      >
        <span>{label}</span>
        <span aria-hidden className={`text-[10px] ${on ? '' : 'opacity-30'}`}>
          {on ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </Link>
    </th>
  )
}
