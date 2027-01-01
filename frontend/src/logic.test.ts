import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateFormatter, decimalsOf, formatNumber, readable, toCsv, toTime } from './format.ts'
import { addEvent, finish, newTurn, turnsFromHistory } from './turns.ts'
import type { AdkEvent, VegaLiteSpec } from './types.ts'
import { toApex, trendOf } from './vega.ts'

const months = ['2018-01-01', '2018-02-01', '2018-03-01', '2018-04-01']
const line: VegaLiteSpec = {
  title: 'Revenue', mark: 'line', usermeta: { units: { revenue: 'BRL' } },
  encoding: { x: { field: 'month', type: 'temporal' }, y: { field: 'revenue', type: 'quantitative' } },
  data: { values: months.map((month, i) => ({ month, revenue: 100 * (i + 1) })) },
}

test('a streamed answer keeps the full text once and shows the chart', () => {
  const events: AdkEvent[] = [
    { id: '1', content: { parts: [{ text: 'Let me look' }, { functionCall: { id: 'a', name: 'run_query', args: { sql: 'SELECT 1' } } }] } },
    { id: '2', content: { parts: [{ functionResponse: { id: 'a', name: 'run_query', response: { status: 'success', query_id: 'q_1' } } }] } },
    { id: '3', content: { parts: [{ functionCall: { id: 'b', name: 'show_chart', args: {} } }] } },
    { id: '4', content: { parts: [{ functionResponse: { id: 'b', name: 'show_chart', response: { status: 'success', kind: 'chart', vega_lite: line } } }] } },
    { id: '5', partial: true, content: { parts: [{ text: 'secret', thought: true }] } },
    { id: '6', partial: true, content: { parts: [{ text: 'Revenue ' }] } },
    { id: '7', partial: true, content: { parts: [{ text: 'grew.' }] } },
  ]
  let turn = events.reduce(addEvent, newTurn('q', 't'))
  assert.equal(turn.draft, 'Revenue grew.')
  turn = finish(addEvent(turn, { id: '8', content: { parts: [{ text: 'Revenue grew.' }] } }))
  assert.equal(turn.text, 'Revenue grew.')
  assert.equal(turn.displays.length, 1)
  assert.deepEqual(turn.steps.map((s) => s.state), ['done', 'done'])
  assert.equal(turn.steps[0].sql, 'SELECT 1')
  assert.equal(turn.error, undefined)
})

test('history is split into turns, and a turn without an answer says so', () => {
  const turns = turnsFromHistory([
    { id: '1', author: 'user', content: { parts: [{ text: 'one' }] } }, { id: '2', author: 'smartbi', content: { parts: [{ text: 'answer' }] } },
    { id: '3', author: 'user', content: { parts: [{ text: 'two' }] } }])
  assert.deepEqual(turns.map((t) => t.question), ['one', 'two'])
  assert.equal(turns[0].text, 'answer')
  assert.ok(turns[1].error)
})

test('trend values', () => {
  const trend = trendOf(line)!
  assert.equal(trend.latest, 400)
  assert.equal(trend.latestAt, 'Apr 2018')
  assert.equal(trend.change!.toFixed(1), '33.3')
  assert.equal(trend.average, 250)
  const options = toApex(line, { trend: true })
  assert.equal(options.series!.length, 2)
  const points = (options.series as { data: [number, number][] }[])[1].data
  // Months differ in length, so the line passes near the points, and its errors cancel out
  assert.ok(Math.abs(points.reduce((sum, [, v], i) => sum + v - 100 * (i + 1), 0)) < 1e-6)
  assert.ok(points.every(([, v], i) => Math.abs(v - 100 * (i + 1)) < 10))
})

test('stacked, grouped and horizontal bars', () => {
  const values = [{ y: 2017, s: 'SP', n: 1 }, { y: 2017, s: 'RJ', n: 2 }, { y: 2018, s: 'SP', n: 3 }]
  const bar: VegaLiteSpec = { title: '', mark: 'bar', data: { values }, encoding: { x: { field: 'y', type: 'ordinal' }, y: { field: 'n', type: 'quantitative' }, color: { field: 's', type: 'nominal' } } }
  const stacked = toApex(bar)
  assert.equal(stacked.chart!.stacked, true)
  assert.deepEqual(stacked.series, [{ name: 'SP', data: [1, 3] }, { name: 'RJ', data: [2, null] }])
  assert.equal(toApex({ ...bar, encoding: { ...bar.encoding, xOffset: { field: 's', type: 'nominal' } } }).chart!.stacked, false)
  const flat = toApex({ ...bar, data: { values: values.slice(0, 2) }, encoding: { x: bar.encoding.y, y: { field: 's', type: 'nominal' } } })
  assert.equal(flat.plotOptions!.bar!.horizontal, true)
  assert.deepEqual(flat.xaxis!.categories, ['SP', 'RJ'])
  assert.ok(Number(flat.xaxis!.max) > 2) // room for the value beside the longest bar
})

test('donut, heatmap and scatter', () => {
  const values = [{ a: 'x', b: 'u', n: 1, m: 5 }, { a: 'y', b: 'v', n: 2, m: 6 }]
  const spec = (mark: VegaLiteSpec['mark'], encoding: VegaLiteSpec['encoding']): VegaLiteSpec => ({ title: '', mark, encoding, data: { values } })
  const n = { field: 'n', type: 'quantitative' } as const, a = { field: 'a', type: 'nominal' } as const
  assert.deepEqual(toApex(spec('arc', { theta: n, color: a })).labels, ['X', 'Y'])
  const heat = toApex(spec('rect', { x: a, y: { field: 'b', type: 'nominal' }, color: n })).series as { name: string; data: { y: number | null }[] }[]
  assert.deepEqual(heat.map((s) => [s.name, s.data.map((d) => d.y)]), [['V', [null, 2]], ['U', [1, null]]])
  assert.deepEqual((toApex(spec('point', { x: n, y: { field: 'm', type: 'quantitative' } })).series as { data: unknown }[])[0].data, [[1, 5], [2, 6]])
})

test('formats', () => {
  assert.equal(formatNumber(1234.5, 'BRL'), 'R$ 1,234.50')
  assert.equal(formatNumber(1_250_000, 'BRL', true), 'R$ 1.25M')
  assert.equal(formatNumber(12, 'days', false, 1), '12.0 days')
  assert.equal(readable('credit_card'), 'Credit card')
  assert.equal(readable('auto'), 'Auto')
  assert.equal(readable('São Paulo'), 'São Paulo')
  assert.equal(readable('a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4'), 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4')
  assert.equal(decimalsOf([12, 8.7, null]), 1)
  assert.equal(formatNumber(99441), '99,441')
  assert.equal(dateFormatter(['2017-01-01', '2018-01-01'])(toTime('2018-01-01')), '2018')
  assert.equal(dateFormatter(['2017-01-31'])(toTime('2017-01-31')), '31 Jan 2017')
  assert.equal(toCsv([{ a: '=1+1', b: -2 }, { a: 'x,y', b: null }]), "a,b\n'=1+1,-2\n\"x,y\",")
})
