/* GET: "Stock by purchase" as an Excel file, with the filters chosen. */

import { requireFinanceApi } from '@/lib/admin'
import { PURCHASE_SORT_DEFAULT, PURCHASE_SORT_KEYS, purchaseStockReport, sortPurchaseRows } from '@/lib/stock-by-purchase'
import { readSort } from '@/lib/sort'
import { toXlsx } from '@/lib/spreadsheet'

const DAY = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  const guard = await requireFinanceApi()
  if ('response' in guard) return guard.response
  const p = new URL(request.url).searchParams
  const get = (k: string) => (p.get(k) ?? '').slice(0, 120)
  const from = DAY.test(get('from')) ? get('from') : null
  const to = DAY.test(get('to')) ? get('to') : null
  const report = await purchaseStockReport({
    q: get('q'),
    size: get('size'),
    flavour: get('flavour'),
    category: get('category'),
    supplierId: get('supplier'),
    onlyLeft: get('left') === '1',
    from,
    to,
  })
  const totals = report.totals
  const rows = sortPurchaseRows(report.rows, readSort(p, PURCHASE_SORT_KEYS, PURCHASE_SORT_DEFAULT))
  const euros = (c: number | null) => (c === null ? null : Math.round(c) / 100)
  const file = toXlsx([
    {
      name: 'Stock by purchase',
      columns: [
        { header: 'Product', kind: 'text', width: 34 },
        { header: 'Flavour', kind: 'text' },
        { header: 'Size', kind: 'text' },
        { header: 'SKU', kind: 'text' },
        { header: 'Category', kind: 'text' },
        { header: 'Purchase', kind: 'text' },
        { header: 'Supplier', kind: 'text' },
        { header: 'Supplier invoice', kind: 'text' },
        { header: 'Received', kind: 'date' },
        { header: 'Cost per unit', kind: 'money' },
        { header: 'Bought', kind: 'int' },
        { header: 'Left', kind: 'int' },
        { header: 'Cost of what is left', kind: 'money' },
      ],
      rows: [
        ...rows.map((r) => [
          r.product,
          r.flavour,
          r.size,
          r.sku,
          r.category,
          r.batch?.number ?? 'Other stock, not from a purchase',
          r.batch?.supplierName ?? '',
          r.batch?.supplierInvoiceNo ?? '',
          r.batch?.receivedAt ?? null,
          euros(r.batch?.unitCostCents ?? null),
          r.batch?.bought ?? null,
          r.left,
          r.batch?.unitCostCents ? euros(r.left * r.batch.unitCostCents) : null,
        ]),
        ['Total', '', '', '', '', '', '', '', null, null, null, totals.units, euros(totals.valueCents)],
      ],
    },
  ])
  const name = `stock-by-purchase${from ? `-${from}` : ''}${to ? `-to-${to}` : ''}.xlsx`
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'no-store',
    },
  })
}
