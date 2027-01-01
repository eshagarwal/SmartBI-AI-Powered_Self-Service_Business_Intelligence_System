import type ApexCharts from 'apexcharts'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { saveCsv, savePng } from '../download.ts'
import { formatNumber } from '../format.ts'
import type { ChartDisplay, Unit } from '../types.ts'
import { columnsOf, toApex, trendOf } from '../vega.ts'
import { Card } from './Card.tsx'
import { DataTable } from './DataTable.tsx'

export function ChartCard({ display }: { display: ChartDisplay }) {
  const { vega_lite: spec, title } = display
  const rows = spec.data.values
  const units = spec.usermeta?.units ?? {}
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [showTrend, setShowTrend] = useState(false)
  const chart = useRef<ApexCharts | null>(null)
  const trend = useMemo(() => trendOf(spec), [spec])
  const columns = useMemo(() => columnsOf(rows), [rows])
  const table = <DataTable columns={columns} rows={rows} units={units} />
  return (
    <Card
      title={title}
      format={view === 'chart' ? 'PNG' : 'CSV'}
      onDownload={() => {
        if (view === 'table') return saveCsv(title, rows)
        if (!chart.current) throw new Error('The chart has not loaded')
        return savePng(title, chart.current)
      }}
      controls={<>
      {trend && spec.mark !== 'bar' && view === 'chart' && (
        <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={showTrend} onChange={(e) => setShowTrend(e.target.checked)} className="size-4 accent-ink" /> Trend line
        </label>
      )}
      <div role="group" aria-label="View" className="flex rounded-full bg-panel p-1 text-sm">
        {(['chart', 'table'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-8 rounded-full px-3.5 capitalize ${view === v ? 'bg-white shadow-sm' : 'text-soft hover:text-ink'}`}>{v}</button>
        ))}
      </div>
    </>}>
      {view === 'table' ? table : (
        <ChartFallback fallback={table}>
          {trend && <TrendSummary trend={trend} unit={units[spec.encoding.y!.field]} />}
          <Chart display={display} trend={showTrend} chart={chart} />
        </ChartFallback>
      )}
    </Card>
  )
}

function TrendSummary({ trend, unit }: { trend: NonNullable<ReturnType<typeof trendOf>>; unit?: Unit }) {
  const change = trend.change === null ? null : `${trend.change >= 0 ? '+' : '−'}${Math.abs(trend.change).toFixed(1)}%`
  const items = [
    { name: trend.latestAt, value: formatNumber(trend.latest, unit, true), note: change && `${change} from ${trend.previousAt}` },
    { name: 'Highest', value: formatNumber(trend.peak, unit, true), note: trend.peakAt },
    { name: 'Average', value: formatNumber(trend.average, unit, true), note: null },
  ]
  return (
    <dl className="mb-3 flex flex-wrap gap-x-10 gap-y-3">
      {items.map((item) => (
        <div key={item.name}>
          <dt className="text-sm text-soft">{item.name}</dt>
          <dd className="text-2xl tracking-tight">{item.value}</dd>
          {item.note && <dd className="text-sm text-soft">{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

function Chart({ display, trend, chart: shared }: { display: ChartDisplay; trend: boolean; chart: RefObject<ApexCharts | null> }) {
  const element = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<Error | null>(null)
  const [narrow, setNarrow] = useState<boolean | null>(null)
  if (error) throw error
  // Reserve the space, so that the page does not move when the chart appears
  const height = useMemo(() => Number(toApex(display.vega_lite).chart?.height ?? 320), [display])
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 520))
    observer.observe(element.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (narrow === null) return
    let chart: ApexCharts | undefined
    let closed = false
    import('apexcharts').then(async ({ default: Apex }) => {
      if (closed || !element.current) return
      chart = new Apex(element.current, toApex(display.vega_lite, { trend, narrow }))
      await chart.render()
      if (!closed) shared.current = chart
    }).catch((e) => { if (!closed) setError(e instanceof Error ? e : new Error(String(e))) })
    return () => { closed = true; shared.current = null; chart?.destroy() }
  }, [display, trend, narrow, shared])
  return <div ref={element} role="img" aria-label={`Chart: ${display.title}. Switch to Table to read the values.`} style={{ minHeight: height + 15 }} />
}

/** A chart that cannot be drawn is shown as a table instead. */
class ChartFallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <><p className="mb-3 text-sm text-soft">This chart could not be drawn, so here are its values.</p>{this.props.fallback}</>
      : this.props.children
  }
}
