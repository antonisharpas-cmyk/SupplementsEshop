/* ============================================================================
 * Report: stock by purchase. For every size, each purchase it came in with,
 * what one unit cost and how many are left from it (oldest sold first, see
 * lib/stock-by-purchase.ts). Costs, so only staff who may see the money.
 * ========================================================================== */

import { Fragment } from 'react'
import Link from 'next/link'
import { PagedRowsTable } from '@/components/admin/Paged'
import { guardFinance } from '@/lib/admin'
import { readPeriod } from '@/lib/period'
import { PURCHASE_SORT_DEFAULT, PURCHASE_SORT_KEYS, purchaseStockReport, sortPurchaseRows } from '@/lib/stock-by-purchase'
import { readSort, sortParams } from '@/lib/sort'
import { SortTh } from '@/components/admin/SortTh'
import { formatMoney } from '@/lib/pricing'
import { PeriodFilter } from '@/components/PeriodFilter'
import { Empty, PageHead, Stat, btn, input } from '@/components/admin/ui'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Stock by purchase' }

type SP = Record<string, string | string[] | undefined>

const PATH = '/admin/reports/stock-by-purchase'
const when = (d: Date) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Nicosia' }).format(d)
const money = (c: number) => formatMoney(Math.round(c), 'en')

export default async function StockByPurchasePage({ searchParams }: { searchParams: Promise<SP> }) {
  await guardFinance(PATH)
  const sp = await searchParams
  const get = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string).slice(0, 120) : '')
  const period = readPeriod(sp, 'all')
  const f = { q: get('q'), size: get('size'), flavour: get('flavour'), category: get('category'), supplierId: get('supplier'), onlyLeft: get('left') === '1' }
  const sort = readSort(sp, PURCHASE_SORT_KEYS, PURCHASE_SORT_DEFAULT)
  const report = await purchaseStockReport({ ...f, from: period.from, to: period.to })
  const { options, totals } = report
  const rows = sortPurchaseRows(report.rows, sort)
  /* Sorted by product, each product's purchases sit together under one name. */
  const grouped = sort.key === 'product'
  /* One page item per product when grouped (20 products a page, never split),
     otherwise one per row. */
  const groups: (typeof rows)[] = []
  for (const r of rows) {
    const last = groups[groups.length - 1]
    if (grouped && last && last[0].variantId === r.variantId) last.push(r)
    else groups.push([r])
  }

  /* The other filters, kept when the period changes, and the other way round. */
  const keep: Record<string, string> = Object.fromEntries(
    Object.entries({ q: f.q, size: f.size, flavour: f.flavour, category: f.category, supplier: f.supplierId, left: f.onlyLeft ? '1' : '' }).filter(
      ([, v]) => v,
    ),
  )
  const filters = { ...keep }
  Object.assign(keep, sortParams(sort, PURCHASE_SORT_DEFAULT))
  /* What the column names keep when sorting: the filters and the dates. */
  const sortKeep: Record<string, string> = {
    ...filters,
    ...(period.key === 'custom'
      ? { ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}) }
      : period.key === 'all'
        ? {}
        : { period: period.key }),
  }
  const th = (k: string, label: string, align: 'left' | 'right' = 'right', first: 'asc' | 'desc' = 'desc', extra = '') => (
    <SortTh k={k} label={label} sort={sort} path={PATH} params={sortKeep} align={align} first={first} className={`label px-3 py-3 text-muted ${extra}`} />
  )
  const exportQs = new URLSearchParams({ ...keep, ...(period.from ? { from: period.from } : {}), ...(period.to ? { to: period.to } : {}) })
  const select = (name: string, label: string, value: string, items: { value: string; label: string }[]) => (
    <select name={name} defaultValue={value} className={`${input} max-w-[14rem]`} aria-label={label}>
      <option value="">{label}</option>
      {items.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )

  return (
    <>
      <p className="mb-2 text-sm">
        <Link href="/admin/reports" className="text-muted hover:underline">
          ← Reports
        </Link>
      </p>
      <PageHead
        title="Stock by purchase"
        sub="Every purchase of every size: what one unit cost and how many are left from it. The oldest units count as sold first."
        action={
          <a href={`/api/admin/reports/stock-by-purchase?${exportQs}`} className={btn.secondary}>
            Download Excel
          </a>
        }
      />

      <PeriodFilter path={PATH} period={period} fallback="all" keep={keep} />
      <form action={PATH} className="mb-5 flex flex-wrap items-center gap-2">
        {period.key !== 'all' && period.key !== 'custom' && <input type="hidden" name="period" value={period.key} />}
        {period.key === 'custom' && period.from && <input type="hidden" name="from" value={period.from} />}
        {period.key === 'custom' && period.to && <input type="hidden" name="to" value={period.to} />}
        {Object.entries(sortParams(sort, PURCHASE_SORT_DEFAULT)).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <input name="q" defaultValue={f.q} placeholder="Search product or SKU" className={`${input} max-w-xs`} />
        {select(
          'size',
          'Every size',
          f.size,
          options.sizes.map((s) => ({ value: s, label: s })),
        )}
        {select(
          'flavour',
          'Every flavour',
          f.flavour,
          options.flavours.map((s) => ({ value: s, label: s })),
        )}
        {select(
          'category',
          'Every category',
          f.category,
          options.categories.map((s) => ({ value: s, label: s })),
        )}
        {select(
          'supplier',
          'Every supplier',
          f.supplierId,
          options.suppliers.map((s) => ({ value: s.id, label: s.name })),
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="left" value="1" defaultChecked={f.onlyLeft} />
          Only with stock left
        </label>
        <button type="submit" className={btn.secondary}>
          Filter
        </button>
        {(Object.keys(filters).length > 0 || period.key !== 'all') && (
          <Link href={PATH} className={btn.quiet}>
            Clear
          </Link>
        )}
      </form>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Units left" value={totals.units} />
        <Stat label="What they cost" value={money(totals.valueCents)} />
        <Stat label="Purchases" value={totals.purchases} />
      </div>

      {rows.length === 0 ? (
        <Empty>No purchases match these filters.</Empty>
      ) : (
        <PagedRowsTable
          key={JSON.stringify([sort, f, period])}
          tableClassName="w-full min-w-[64rem] text-sm"
          bodyClassName=""
          head={
            <>
              <tr className="border-b border-line text-left">
                {th('product', 'Product', 'left', 'asc', 'min-w-[16rem] px-4')}
                {th('purchase', 'Purchase', 'left', 'asc')}
                {th('supplier', 'Supplier', 'left', 'asc')}
                {th('invoice', 'Supplier invoice', 'left', 'asc')}
                {th('received', 'Received', 'left')}
                {th('cost', 'Cost / unit')}
                {th('bought', 'Bought')}
                {th('left', 'Left')}
                {th('value', 'Cost of what is left', 'right', 'desc', 'px-4')}
              </tr>
            </>
          }
          foot={
            <>
              <tr className="border-t-2 border-line font-semibold">
                <td className="px-4 py-3" colSpan={7}>
                  Total
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{totals.units}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(totals.valueCents)}</td>
              </tr>
            </>
          }
        >
          {groups.map((g) => (
            <Fragment key={`${g[0].variantId}-${g[0].batch?.lineId ?? 'other'}`}>
              {g.map((r, j) => {
                const first = j === 0
                const b = r.batch
                return (
                  <tr key={`${r.variantId}-${b?.lineId ?? 'other'}`} className={`${first ? 'border-t border-line' : ''} hover:bg-paper-2`}>
                    <td className="px-4 py-3 align-top">
                      {first && (
                        <>
                          <Link href={`/admin/reports/stock/${r.variantId}`} className="hover:underline">
                            {r.product}
                            <span className="text-muted"> {[r.flavour, r.size].filter(Boolean).join(', ')}</span>
                          </Link>
                          <div className="font-mono text-[11px] text-muted">{r.sku}</div>
                        </>
                      )}
                    </td>
                    {b ? (
                      <>
                        <td className="px-3 py-3">
                          <Link href={`/admin/purchases/${b.purchaseId}`} className="font-mono text-heading underline-offset-4 hover:underline">
                            {b.number}
                          </Link>
                        </td>
                        <td className="px-3 py-3">{b.supplierName}</td>
                        <td className="px-3 py-3">{b.supplierInvoiceNo ?? <span className="text-muted">·</span>}</td>
                        <td className="px-3 py-3 whitespace-nowrap">{when(b.receivedAt)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {b.unitCostCents === null ? <span className="text-muted">·</span> : money(b.unitCostCents)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{b.bought}</td>
                      </>
                    ) : (
                      <>
                        <td colSpan={5} className="px-3 py-3 text-muted">
                          Other stock: opening stock, returns and corrections, not from a purchase
                        </td>
                        <td className="px-3 py-3 text-right text-muted">·</td>
                      </>
                    )}
                    <td className={`px-3 py-3 text-right font-semibold tabular-nums ${r.left === 0 ? 'text-muted' : ''}`}>{r.left}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {b?.unitCostCents ? money(r.left * b.unitCostCents) : <span className="text-muted">·</span>}
                    </td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </PagedRowsTable>
      )}
      <p className="mt-3 text-xs text-muted">
        Click a column name to sort by it, click again to turn the order round. Each product's purchases are in the order they were received. Cost per unit is
        the price plus its share of shipping and fees, before VAT. Profit in the other reports uses the average cost of all units, this report only shows where
        the units came from.
      </p>
    </>
  )
}
