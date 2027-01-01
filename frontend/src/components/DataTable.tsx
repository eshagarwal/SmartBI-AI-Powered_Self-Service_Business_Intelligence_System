import { ArrowDown, ArrowUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dateFormatter, decimalsOf, formatNumber, isIdentifier, label, readable, toTime } from '../format.ts'
import type { ColumnType, Row, Units, Value } from '../types.ts'

const PAGE = 10
const compare = (a: Value, b: Value) =>
  a === null ? 1 : b === null ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true })

export function DataTable({ columns, rows, units = {} }: { columns: { name: string; type: ColumnType }[]; rows: Row[]; units?: Units }) {
  const [sort, setSort] = useState<{ name: string; down: boolean } | null>(null)
  const [all, setAll] = useState(false)

  const formats = useMemo(() => Object.fromEntries(columns.map(({ name, type }) => {
    if (type === 'date') {
      const format = dateFormatter(rows.map((r) => r[name]))
      return [name, (v: Value) => format(toTime(v))]
    }
    const decimals = units[name] === 'BRL' ? 2 : decimalsOf(rows.map((r) => r[name]))
    return [name, (v: Value) => (typeof v === 'number' ? (isIdentifier(name) ? String(v) : formatNumber(v, units[name], false, decimals)) : readable(String(v)))]
  })), [columns, rows, units])

  // One measure gets bars in its cells, so that its size can be compared at a glance
  const isMeasure = (c: { name: string; type: ColumnType }) => (c.type === 'number' || c.type === 'integer') && !isIdentifier(c.name)
  const main = columns.find((c) => isMeasure(c) && units[c.name]) ?? columns.find(isMeasure)
  const values = main ? rows.map((r) => Number(r[main.name] ?? 0)) : []
  const largest = values.length > 1 && Math.min(...values) >= 0 ? Math.max(...values) : 0

  const width = largest ? Math.max(...rows.map((r) => (r[main!.name] === null ? 0 : formats[main!.name](r[main!.name]).length))) : 0

  const sorted = sort
    ? [...rows].sort((a, b) => {
        const empty = a[sort.name] === null || b[sort.name] === null
        return compare(a[sort.name], b[sort.name]) * (sort.down && !empty ? -1 : 1)
      })
    : rows
  const visible = all ? sorted : sorted.slice(0, PAGE)

  return (
    <>
      <div className={`overflow-auto ${all ? 'max-h-[28rem]' : ''}`} tabIndex={0} role="region" aria-label="Table">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              {columns.map(({ name, type }) => {
                const numeric = type === 'number' || type === 'integer'
                const active = sort?.name === name
                return (
                  <th key={name} scope="col" aria-sort={active ? (sort.down ? 'descending' : 'ascending') : undefined} className={`sticky top-0 border-b border-line bg-white px-3 first:pl-0 last:pr-0 ${numeric ? 'text-right' : 'text-left'}`}>
                    <button type="button" onClick={() => setSort({ name, down: active ? !sort.down : numeric })} className={`inline-flex min-h-10 items-center gap-1 font-normal whitespace-nowrap hover:text-ink ${active ? 'text-ink' : 'text-soft'} ${numeric ? 'flex-row-reverse' : ''}`}>
                      {label(name)}
                      {active ? (sort.down ? <ArrowDown size={13} /> : <ArrowUp size={13} />) : <span className="w-[13px]" />}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={i} className="hover:bg-panel">
                {columns.map(({ name, type }) => {
                  const value = row[name]
                  const numeric = type === 'number' || type === 'integer'
                  const bar = name === main?.name && largest > 0
                  return (
                    <td key={name} className={`border-b border-line/70 px-3 py-2.5 first:pl-0 last:pr-0 ${numeric ? 'text-right whitespace-nowrap tabular-nums' : 'max-w-72 [overflow-wrap:anywhere]'}`}>
                      {value === null ? <span className="text-soft">None</span> : bar ? (
                        <span className="flex items-center justify-end gap-3">
                          <span aria-hidden className="hidden h-1.5 w-20 rounded-full bg-panel sm:block"><span className="block h-full rounded-full bg-[#DB4E2D]" style={{ width: `${(Number(value) / largest) * 100}%` }} /></span>
                          <span style={{ minWidth: `${width}ch` }}>{formats[name](value)}</span>
                        </span>
                      ) : formats[name](value)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > PAGE && (
        <button type="button" onClick={() => setAll(!all)} className="mt-3 min-h-9 rounded-full bg-panel px-4 text-sm hover:bg-inset">
          {all ? `Show first ${PAGE}` : `Show all ${rows.length} rows`}
        </button>
      )}
    </>
  )
}
