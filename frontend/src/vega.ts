/** Translates the Vega-Lite subset that the agent writes into ApexCharts options. */
import type { ApexOptions } from 'apexcharts'
import { dateFormatter, formatNumber, label, readable, toTime } from './format.ts'
import type { Channel, Row, Value, VegaLiteSpec } from './types.ts'

export const COLORS = ['#DB4E2D', '#2F6FB3', '#C98A00', '#8A4FB0', '#1E8A6E']
const OTHER = '#8B8F95'
// Named in full, because a saved PNG cannot inherit the font of the page
const FONT = "'Host Grotesk Variable', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const INK = '#1C1D1F', SOFT = '#5C5F64', GRID = '#E6E6E5'

// ApexCharts writes names into the page as HTML
const clean = (value: Value) => (value === null ? 'None' : readable(String(value)).replace(/[<>&]/g, ''))
const unique = (values: Value[]) => [...new Set(values)]
const colorOf = (name: string, i: number) => (/^others?$/i.test(name) ? OTHER : COLORS[i % COLORS.length])

export interface Trend { latest: number; change: number | null; peak: number; peakAt: string; average: number; latestAt: string; previousAt: string }

/** One measure over time, oldest first, or null when the chart is something else. */
export function timeSeries(spec: VegaLiteSpec): { time: number; value: number }[] | null {
  const { x, y, color } = spec.encoding
  if (!['line', 'area', 'bar'].includes(spec.mark) || x?.type !== 'temporal' || y?.type !== 'quantitative') return null
  if (color && unique(spec.data.values.map((r) => r[color.field])).length > 1) return null
  const points = spec.data.values
    .filter((r) => typeof r[y.field] === 'number' && !Number.isNaN(toTime(r[x.field])))
    .map((r) => ({ time: toTime(r[x.field]), value: r[y.field] as number }))
    .sort((a, b) => a.time - b.time)
  return points.length >= 4 ? points : null
}

export function trendOf(spec: VegaLiteSpec): Trend | null {
  const points = timeSeries(spec)
  if (!points) return null
  const name = dateFormatter(spec.data.values.map((r) => r[spec.encoding.x!.field]))
  const [previous, latest] = points.slice(-2)
  const peak = points.reduce((a, b) => (b.value > a.value ? b : a))
  return {
    latest: latest.value, latestAt: name(latest.time), previousAt: name(previous.time),
    change: previous.value ? (latest.value / previous.value - 1) * 100 : null,
    peak: peak.value, peakAt: name(peak.time),
    average: points.reduce((sum, p) => sum + p.value, 0) / points.length,
  }
}

/** Least-squares line through the points. */
export function trendLine(points: { time: number; value: number }[]): [number, number][] {
  const n = points.length
  const mx = points.reduce((s, p) => s + p.time, 0) / n
  const my = points.reduce((s, p) => s + p.value, 0) / n
  const spread = points.reduce((s, p) => s + (p.time - mx) ** 2, 0)
  const slope = spread ? points.reduce((s, p) => s + (p.time - mx) * (p.value - my), 0) / spread : 0
  return points.map((p) => [p.time, my + slope * (p.time - mx)])
}

export function toApex(spec: VegaLiteSpec, options: { trend?: boolean; narrow?: boolean } = {}): ApexOptions {
  const rows = spec.data.values
  const units = spec.usermeta?.units ?? {}
  const { x, y, color, theta } = spec.encoding
  const title = (c: Channel) => c.title ?? label(c.field)
  const number = (c: Channel, short = false) => (v: unknown) =>
    typeof v === 'number' ? formatNumber(v, units[c.field], short) : v === null || v === undefined ? 'No data' : String(v)
  const naming = (c: Channel) => {
    if (c.type !== 'temporal') return (v: Value) => clean(v)
    const format = dateFormatter(rows.map((r) => r[c.field]))
    return (v: Value) => format(toTime(v))
  }
  const text = { style: { colors: SOFT, fontSize: '12px' } }
  const axisTitle = (c: Channel) => ({ text: clean(title(c)), style: { color: SOFT, fontSize: '12px', fontWeight: 400 } })

  const base: ApexOptions = {
    chart: {
      fontFamily: FONT, foreColor: INK, toolbar: { show: false }, zoom: { enabled: false },
      animations: { enabled: !matchesReducedMotion(), speed: 350 }, parentHeightOffset: 0,
    },
    dataLabels: { enabled: false },
    grid: { borderColor: GRID, padding: { left: 8, right: 12 } },
    legend: { position: 'top', horizontalAlign: 'left', fontSize: '13px', labels: { colors: INK }, markers: { size: 5 }, onItemHover: { highlightDataSeries: true } },
    states: { active: { filter: { type: 'none' } } },
  }

  if (spec.mark === 'arc' && theta && color) {
    const names = rows.map((r) => naming(color)(r[color.field]))
    return {
      ...base,
      chart: { ...base.chart, type: 'donut', height: 300 },
      series: rows.map((r) => Number(r[theta.field] ?? 0)),
      labels: names,
      colors: names.map(colorOf),
      stroke: { width: 2, colors: ['#fff'] },
      legend: {
        ...base.legend, position: options.narrow ? 'bottom' : 'right',
        formatter: (name, o) => `${name}  ${(o?.w.globals.seriesPercent[o.seriesIndex]?.[0] ?? 0).toFixed(1)}%`,
      },
      plotOptions: { pie: { expandOnClick: false, donut: { size: '68%', labels: {
        show: true, value: { fontSize: '20px', color: INK, formatter: (v) => formatNumber(Number(v), units[theta.field], true) },
        total: { show: units[theta.field] !== 'percent', label: 'Total', color: SOFT, formatter: (w) => formatNumber(w.globals.seriesTotals.reduce((a: number, b: number) => a + b, 0), units[theta.field], true) },
      } } } },
      tooltip: { y: { formatter: number(theta) }, fillSeriesColor: false },
    }
  }
  if (!x || !y) throw new Error('The chart has no axes')

  const groups = color && spec.mark !== 'rect' ? unique(rows.map((r) => r[color.field])) : [null]
  const inGroup = (g: Value) => (color && spec.mark !== 'rect' ? rows.filter((r) => r[color.field] === g) : rows)
  const groupName = (g: Value, measure: Channel) => (color ? naming(color)(g) : clean(title(measure)))

  if (spec.mark === 'rect' && color) {
    const xs = unique(rows.map((r) => r[x.field])), ys = unique(rows.map((r) => r[y.field]))
    const cells = new Map(rows.map((r) => [JSON.stringify([r[x.field], r[y.field]]), r[color.field]]))
    return {
      ...base,
      chart: { ...base.chart, type: 'heatmap', height: Math.max(220, ys.length * 34 + 90) },
      series: [...ys].reverse().map((yv) => ({ // ApexCharts draws the first row at the bottom
        name: naming(y)(yv),
        data: xs.map((xv) => ({ x: naming(x)(xv), y: (cells.get(JSON.stringify([xv, yv])) ?? null) as number })),
      })),
      colors: [COLORS[0]],
      stroke: { width: 2, colors: ['#fff'] },
      plotOptions: { heatmap: { radius: 4, shadeIntensity: 0.6, enableShades: true } },
      xaxis: { labels: { ...text, hideOverlappingLabels: true }, axisTicks: { show: false }, axisBorder: { show: false } },
      yaxis: { labels: { ...text, maxWidth: 180 } },
      tooltip: { y: { formatter: number(color) } },
    }
  }

  if (spec.mark === 'point') {
    return {
      ...base,
      chart: { ...base.chart, type: 'scatter', height: 340 },
      series: groups.map((g) => ({
        name: groupName(g, y),
        data: inGroup(g).filter((r) => r[x.field] !== null && r[y.field] !== null).map((r) => [Number(r[x.field]), Number(r[y.field])] as [number, number]),
      })),
      colors: groups.map((g, i) => colorOf(groupName(g, y), i)),
      markers: { size: 5, strokeWidth: 1.5, strokeColors: '#fff' },
      legend: { ...base.legend, show: groups.length > 1 },
      xaxis: { type: 'numeric', title: axisTitle(x), labels: { ...text, formatter: (v) => number(x, true)(Number(v)) }, tooltip: { enabled: false } },
      yaxis: { title: axisTitle(y), labels: { ...text, formatter: number(y, true) } },
      tooltip: { x: { formatter: (v) => `${clean(title(x))}: ${number(x)(v)}` }, y: { formatter: number(y) } },
    }
  }

  if (spec.mark === 'bar') {
    const horizontal = x.type === 'quantitative'
    const category = horizontal ? y : x, measure = horizontal ? x : y
    const categories = unique(rows.map((r) => r[category.field]))
    if (category.type === 'temporal') categories.sort((a, b) => toTime(a) - toTime(b))
    const split = color && color.field !== category.field
    const names = split ? groups : [null]
    const grouped = Boolean(spec.encoding.xOffset || spec.encoding.yOffset) || measure.stack === false || measure.stack === null
    const find = (g: Value, c: Value) =>
      (rows.find((r) => r[category.field] === c && (!split || r[color.field] === g))?.[measure.field] ?? null) as number | null
    const perCategory = split && grouped ? names.length : 1
    const totals = names.length === 1 && categories.length <= 15
    const numbers = rows.map((r) => Number(r[measure.field] ?? 0))
    const room = horizontal && totals && Math.min(...numbers) >= 0 // for the values beside the bars
    return {
      ...base,
      chart: {
        ...base.chart, type: 'bar', stacked: Boolean(split && !grouped), ...(measure.stack === 'normalize' && { stackType: '100%' as const }),
        height: horizontal ? Math.max(180, categories.length * Math.max(34, perCategory * 18) + 70) : 320,
      },
      series: names.map((g) => ({ name: split ? groupName(g, measure) : clean(title(measure)), data: categories.map((c) => find(g, c)) as number[] })),
      colors: names.map((g, i) => colorOf(split ? groupName(g, measure) : '', i)),
      stroke: { show: true, width: split ? 2 : 0, colors: ['#fff'] },
      plotOptions: { bar: {
        horizontal, borderRadius: 4, borderRadiusApplication: 'end', borderRadiusWhenStacked: 'last',
        ...(horizontal ? { barHeight: '62%' } : { columnWidth: categories.length < 5 ? '28%' : '62%' }),
        dataLabels: { position: 'top' },
      } },
      dataLabels: {
        enabled: horizontal && totals, textAnchor: 'start', offsetX: 6, formatter: (v) => number(measure, true)(v as number),
        style: { colors: [INK], fontSize: '12px', fontWeight: 500 }, background: { enabled: false }, dropShadow: { enabled: false },
      },
      legend: { ...base.legend, show: names.length > 1 },
      grid: { ...base.grid, xaxis: { lines: { show: horizontal && !totals } }, yaxis: { lines: { show: !horizontal } }, padding: { left: 8, right: horizontal && !room ? 56 : 12 } },
      xaxis: {
        categories: categories.map(naming(category)),
        ...(room && { max: Math.max(...numbers) * (options.narrow ? 1.7 : 1.15) }),
        labels: { ...text, show: !(horizontal && totals), hideOverlappingLabels: true, rotate: -35, trim: true, ...(horizontal && { formatter: (v: string) => number(measure, true)(Number(v)) }) },
        axisTicks: { show: false }, axisBorder: { show: !horizontal, color: GRID }, tickAmount: horizontal ? 5 : undefined, tooltip: { enabled: false },
      },
      yaxis: { labels: { ...text, maxWidth: options.narrow ? 110 : 200, formatter: (v) => (horizontal ? String(v) : number(measure, true)(v)) } },
      tooltip: { shared: !horizontal && names.length > 1, intersect: horizontal || names.length === 1, y: { formatter: number(measure) } },
    }
  }

  // Lines and areas
  const temporal = x.type === 'temporal'
  const numeric = x.type === 'quantitative'
  const xs = unique(rows.map((r) => r[x.field]))
  const position = (v: Value) => (temporal ? toTime(v) : Number(v))
  const series = groups.map((g) => {
    const byX = new Map(inGroup(g).map((r) => [r[x.field], r[y.field] as number | null]))
    return {
      name: groupName(g, y),
      data: temporal || numeric
        ? [...byX].map(([k, v]) => [position(k), v] as [number, number | null]).sort((a, b) => a[0] - b[0])
        : xs.map((k) => byX.get(k) ?? null),
    }
  })
  const points = options.trend ? timeSeries(spec) : null
  const all = points ? [...series, { name: 'Trend', data: trendLine(points) }] : series
  const name = naming(x)
  const dateName = temporal ? dateFormatter(rows.map((r) => r[x.field])) : null
  const values = rows.map((r) => r[y.field]).filter((v): v is number => typeof v === 'number')
  const low = Math.min(...values), high = Math.max(...values)
  const stacked = spec.mark === 'area' && groups.length > 1 && y.stack !== false && y.stack !== null
  return {
    ...base,
    chart: { ...base.chart, type: spec.mark === 'area' ? 'area' : 'line', height: 320, stacked },
    series: all as ApexOptions['series'],
    colors: [...groups.map((g, i) => colorOf(groupName(g, y), i)), SOFT],
    stroke: { width: all.map((_, i) => (i < series.length ? 2 : 1.5)), curve: 'straight', lineCap: 'round', dashArray: all.map((_, i) => (i < series.length ? 0 : 6)) },
    fill: spec.mark === 'area' ? { type: 'solid', opacity: stacked ? 0.35 : all.map((_, i) => (i < series.length ? 0.1 : 0)) } : { type: 'solid', opacity: 1 },
    markers: { size: xs.length <= 1 ? 5 : 0, hover: { size: 5 }, strokeWidth: 2, strokeColors: '#fff' },
    legend: { ...base.legend, show: all.length > 1 },
    xaxis: {
      type: temporal ? 'datetime' : numeric ? 'numeric' : 'category',
      ...(!temporal && !numeric && { categories: xs.map(name) }),
      labels: { ...text, hideOverlappingLabels: true, rotate: 0, datetimeUTC: true,
        datetimeFormatter: { year: 'yyyy', month: "MMM 'yy", day: 'd MMM' } },
      axisTicks: { show: false }, axisBorder: { color: GRID }, tooltip: { enabled: false }, crosshairs: { stroke: { color: SOFT, dashArray: 0 } },
    },
    yaxis: { min: low >= 0 && (stacked || low < high * 0.6) ? 0 : undefined, labels: { ...text, formatter: number(y, true) } },
    tooltip: { shared: true, intersect: false, x: { formatter: (v) => (dateName ? dateName(Number(v)) : numeric ? String(v) : name(xs[Number(v) - 1] ?? null)) }, y: { formatter: number(y) } },
  }
}

const matchesReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The chart's rows as table columns, in the order of the query. */
export function columnsOf(rows: Row[]) {
  return Object.keys(rows[0] ?? {}).map((name) => {
    const values = rows.map((r) => r[name]).filter((v) => v !== null)
    const type = values.length && values.every((v) => typeof v === 'number') ? 'number' as const
      : values.length && values.every((v) => /^\d{4}-\d\d-\d\d( |$)/.test(String(v))) ? 'date' as const : 'text' as const
    return { name, type }
  })
}
