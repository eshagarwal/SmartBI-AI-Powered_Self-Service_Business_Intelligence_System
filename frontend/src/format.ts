import type { Row, Unit, Value } from './types.ts'

const full = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 })

export function formatNumber(value: number, unit?: Unit, short = false, decimals?: number): string {
  const large = Math.abs(value) >= 10_000
  const text = decimals !== undefined ? value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : short && large ? compact.format(value) : unit === 'BRL' && !(short && Number.isInteger(value)) ? money.format(value) : full.format(value)
  if (unit === 'BRL') return `R$ ${text}`
  if (unit === 'percent') return `${text}%`
  if (unit === 'days' && !short) return `${text} days`
  return text
}

/** "total_revenue" becomes "Total revenue". */
export function label(name: string): string {
  const words = name.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Codes such as credit_card or auto become "Credit card" and "Auto". IDs and other text stay as they are. */
export const readable = (text: string) => (/^[a-z][a-z0-9_ ]{0,40}$/.test(text) && !/^[0-9a-f]{24,}$/.test(text) ? label(text) : text)

/** The decimals one column needs, so that its numbers line up. */
export const decimalsOf = (values: Value[]) =>
  Math.max(0, ...values.map((v) => (typeof v === 'number' ? Math.min(2, (String(Math.round(v * 100) / 100).split('.')[1] ?? '').length) : 0)))

/** Parse a database date as UTC, so that no time zone moves it to another day. */
export const toTime = (value: Value): number => Date.parse(String(value).replace(' ', 'T') + (String(value).length > 10 ? 'Z' : ''))

/** Choose one date format for a whole column: years, months, days or times. */
export function dateFormatter(values: Value[]): (time: number) => string {
  const dates = values.filter((v) => v !== null).map((v) => new Date(toTime(v)))
  const monthly = dates.every((d) => d.getUTCDate() === 1 && d.getUTCHours() === 0)
  const yearly = monthly && dates.length > 1 && dates.every((d) => d.getUTCMonth() === 0)
  const timed = dates.some((d) => d.getUTCHours() || d.getUTCMinutes())
  const options: Intl.DateTimeFormatOptions = yearly ? { year: 'numeric' }
    : monthly ? { month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short', year: 'numeric', ...(timed && { hour: '2-digit', minute: '2-digit' }) }
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })
  return (time) => (Number.isNaN(time) ? '' : format.format(time))
}

/** Columns that hold numbers but are names: a year, a zip code, an ID. */
export const isIdentifier = (name: string) => /(^|_)(year|month|quarter|week|day|hour|id|zip|prefix|rank)(_|$)/i.test(name)

export function toCsv(rows: Row[]): string {
  if (!rows.length) return ''
  const cell = (v: Value) => {
    // A leading = + - @ in text would run as a formula in a spreadsheet
    const text = v === null ? '' : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v)
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))].map((r) => r.map(cell).join(',')).join('\n')
}
