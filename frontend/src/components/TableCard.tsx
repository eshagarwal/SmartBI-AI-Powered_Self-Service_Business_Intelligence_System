import { saveCsv } from '../download.ts'
import type { Row, TableDisplay } from '../types.ts'
import { Card } from './Card.tsx'
import { DataTable } from './DataTable.tsx'

export function TableCard({ display }: { display: TableDisplay }) {
  const rows = display.rows.map((r): Row => Object.fromEntries(display.columns.map((c, i) => [c.name, r[i]])))
  return (
    <Card title={display.title} format="CSV" onDownload={() => saveCsv(display.title, rows)}>
      <DataTable columns={display.columns} rows={rows} units={display.units} />
      {display.truncated && <p className="mt-3 text-sm text-soft">Only the first 1,000 rows are included. Ask for a narrower selection to see the rest.</p>}
    </Card>
  )
}
