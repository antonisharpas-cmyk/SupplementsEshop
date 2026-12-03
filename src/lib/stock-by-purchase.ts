/* ============================================================================
 * Stock by purchase: how many units are left from each purchase.
 *
 * All units of a size sit in one stock count, so the split is worked out with
 * "first in, first out": the oldest units are taken as sold first. The units
 * on the shelf now therefore belong to the newest purchases:
 *
 *   on shelf 114, bought 24 (3 Oct) then 120 (21 Nov)
 *   21 Nov: 114 of 120 left, 3 Oct: 0 of 24 left
 *
 * Purchases are ordered by the date and time they were received. Stock that
 * did not come from a purchase (opening stock, customer returns, count
 * corrections, free goods) shows as "Other stock" and is taken as the oldest.
 *
 * This is a view only: profit still uses the average cost (lib/stock.ts).
 * ========================================================================== */

import { inArray, sql } from 'drizzle-orm'
import { db } from '@/db'
import { purchaseLines } from '@/db/schema'
import { sortBy, type Sort } from '@/lib/sort'

export type Batch = {
  lineId: string
  purchaseId: string
  number: string
  supplierInvoiceNo: string | null
  supplierId: string
  supplierName: string
  receivedAt: Date
  /** Price plus its share of shipping and fees, per unit. */
  unitCostCents: number | null
  bought: number
  left: number
}

export type VariantStock = {
  variantId: string
  product: Record<string, string>
  flavour: Record<string, string> | null
  size: string
  sku: string
  category: string | null
  onHand: number
  /** Oldest first. */
  batches: Batch[]
  /** Units on the shelf that no purchase explains. */
  other: number
}

/** The pure split, kept apart so it can be tested. `bought` is oldest first. */
export function fifoLeft(onHand: number, bought: number[]): { left: number[]; other: number } {
  let rest = Math.max(0, onHand)
  const left = bought.map(() => 0)
  for (let i = bought.length - 1; i >= 0 && rest > 0; i--) {
    left[i] = Math.min(Math.max(0, bought[i]), rest)
    rest -= left[i]
  }
  return { left, other: rest }
}

type VariantRow = {
  id: string
  product: Record<string, string>
  flavour: Record<string, string> | null
  size: string
  sku: string
  category: string | null
  on_hand: number
}
type LineRow = {
  line_id: string
  variant_id: string
  purchase_id: string
  number: string
  supplier_invoice_no: string | null
  supplier_id: string
  supplier_name: string
  received_at: Date | string
  landed: number | null
  bought: number
}

/** Every size that was ever bought or has stock now, or only the ones given. */
export async function stockByPurchase(variantIds?: string[]): Promise<VariantStock[]> {
  if (variantIds && variantIds.length === 0) return []
  const only = variantIds ? sql`and v.id in (${sql.join(variantIds.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``
  const onlyLines = variantIds ? sql`and l.variant_id in (${sql.join(variantIds.map((id) => sql`${id}::uuid`), sql`, `)})` : sql``
  const [variants, lines] = await Promise.all([
    db.execute<VariantRow>(sql`
      select v.id, p.name as product, v.color_name as flavour, v.size, v.sku, coalesce(i.on_hand, 0)::int as on_hand,
        (select coalesce(top.name->>'en', c.name->>'en') from categories c left join categories top on top.id = c.parent_id where c.id = p.category_id) as category
      from product_variants v join products p on p.id = v.product_id left join inventory i on i.variant_id = v.id
      where true ${only}
      order by p.name->>'en', v.position, v.sku`),
    db.execute<LineRow>(sql`
      select l.id as line_id, l.variant_id, p.id as purchase_id, p.number, p.supplier_invoice_no, s.id as supplier_id, s.name as supplier_name,
        p.received_at, l.landed_unit_cents as landed, (l.quantity + l.free_quantity)::int as bought
      from purchase_lines l join purchases p on p.id = l.purchase_id join suppliers s on s.id = p.supplier_id
      where p.status = 'RECEIVED' and p.received_at is not null and l.variant_id is not null ${onlyLines}
      order by p.received_at, p.number, l.position`),
  ])

  const byVariant = new Map<string, LineRow[]>()
  for (const l of lines.rows) byVariant.set(l.variant_id, [...(byVariant.get(l.variant_id) ?? []), l])

  return variants.rows
    .filter((v) => byVariant.has(v.id) || Number(v.on_hand) > 0)
    .map((v) => {
      const own = byVariant.get(v.id) ?? []
      const onHand = Number(v.on_hand)
      const split = fifoLeft(
        onHand,
        own.map((l) => Number(l.bought)),
      )
      return {
        variantId: v.id,
        product: v.product,
        flavour: v.flavour,
        size: v.size,
        sku: v.sku,
        category: v.category,
        onHand,
        other: split.other,
        batches: own.map((l, i) => ({
          lineId: l.line_id,
          purchaseId: l.purchase_id,
          number: l.number,
          supplierInvoiceNo: l.supplier_invoice_no,
          supplierId: l.supplier_id,
          supplierName: l.supplier_name,
          receivedAt: new Date(l.received_at),
          unitCostCents: l.landed === null ? null : Number(l.landed),
          bought: Number(l.bought),
          left: split.left[i],
        })),
      }
    })
}

/** For one purchase's page: units left from each of its lines. */
export async function leftForPurchase(purchaseId: string): Promise<Map<string, number>> {
  const lines = await db.select({ variantId: purchaseLines.variantId }).from(purchaseLines).where(inArray(purchaseLines.purchaseId, [purchaseId]))
  const ids = [...new Set(lines.map((l) => l.variantId).filter((x): x is string => Boolean(x)))]
  const out = new Map<string, number>()
  for (const v of await stockByPurchase(ids)) for (const b of v.batches) if (b.purchaseId === purchaseId) out.set(b.lineId, b.left)
  return out
}

/* ------------------------------------------------------------ the report -- */

export type ReportFilter = {
  q?: string
  size?: string
  flavour?: string
  category?: string
  supplierId?: string
  from?: string | null
  to?: string | null
  onlyLeft?: boolean
}

export type ReportRow = {
  variantId: string
  product: string
  flavour: string
  size: string
  sku: string
  category: string
  /** null: "Other stock", not from a purchase. */
  batch: Batch | null
  left: number
}

const cyDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Nicosia', year: 'numeric', month: '2-digit', day: '2-digit' })
const en = (m: Record<string, string> | null) => (m ? (m.en ?? Object.values(m)[0] ?? '') : '')

export async function purchaseStockReport(f: ReportFilter) {
  const all = await stockByPurchase()
  const options = {
    sizes: [...new Set(all.map((v) => v.size).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    flavours: [...new Set(all.map((v) => en(v.flavour)).filter(Boolean))].sort(),
    categories: [...new Set(all.map((v) => v.category ?? '').filter(Boolean))].sort(),
    suppliers: [...new Map(all.flatMap((v) => v.batches.map((b) => [b.supplierId, b.supplierName] as const))).entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }

  const q = f.q?.trim().toLowerCase()
  const byDates = Boolean(f.from || f.to)
  const rows: ReportRow[] = []
  for (const v of all) {
    const head = { variantId: v.variantId, product: en(v.product), flavour: en(v.flavour), size: v.size, sku: v.sku, category: v.category ?? '' }
    if (q && ![head.product, head.flavour, head.size, head.sku].some((s) => s.toLowerCase().includes(q))) continue
    if (f.size && head.size !== f.size) continue
    if (f.flavour && head.flavour !== f.flavour) continue
    if (f.category && head.category !== f.category) continue
    for (const b of v.batches) {
      if (f.supplierId && b.supplierId !== f.supplierId) continue
      const day = cyDay.format(b.receivedAt)
      if (f.from && day < f.from) continue
      if (f.to && day > f.to) continue
      if (f.onlyLeft && b.left <= 0) continue
      rows.push({ ...head, batch: b, left: b.left })
    }
    /* Stock with no purchase has no supplier or date, so it shows only when neither is filtered. */
    if (v.other > 0 && !f.supplierId && !byDates) rows.push({ ...head, batch: null, left: v.other })
  }
  const units = rows.reduce((n, r) => n + r.left, 0)
  const value = rows.reduce((n, r) => n + r.left * (r.batch?.unitCostCents ?? 0), 0)
  return { rows, options, totals: { units, valueCents: Math.round(value), purchases: new Set(rows.map((r) => r.batch?.purchaseId).filter(Boolean)).size } }
}

/* --------------------------------------------------------------- sorting -- */

export const PURCHASE_SORT_KEYS = ['product', 'purchase', 'supplier', 'invoice', 'received', 'cost', 'bought', 'left', 'value'] as const
export type PurchaseSortKey = (typeof PURCHASE_SORT_KEYS)[number]
/* Product first, then each product's purchases oldest first: the report's own order. */
export const PURCHASE_SORT_DEFAULT = { key: 'product', dir: 'asc' } as const

export function sortPurchaseRows(rows: ReportRow[], s: Sort<PurchaseSortKey>): ReportRow[] {
  const value = (r: ReportRow): string | number | null => {
    const b = r.batch
    switch (s.key) {
      case 'product':
        return `${r.product} ${r.flavour} ${r.size}`
      case 'purchase':
        return b?.number ?? null
      case 'supplier':
        return b?.supplierName ?? null
      case 'invoice':
        return b?.supplierInvoiceNo ?? null
      case 'received':
        return b ? b.receivedAt.getTime() : null
      case 'cost':
        return b?.unitCostCents ?? null
      case 'bought':
        return b?.bought ?? null
      case 'left':
        return r.left
      case 'value':
        return b?.unitCostCents ? r.left * b.unitCostCents : null
    }
  }
  return sortBy(rows, value, s.dir)
}
