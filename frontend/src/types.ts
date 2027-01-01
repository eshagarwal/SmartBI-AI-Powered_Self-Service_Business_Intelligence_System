export type Value = string | number | boolean | null
export type ColumnType = 'integer' | 'number' | 'date' | 'text'
export type Unit = 'BRL' | 'percent' | 'days' | 'stars'
export type Units = Record<string, Unit | undefined>
export type Row = Record<string, Value>

export interface Channel {
  field: string
  type: 'quantitative' | 'temporal' | 'ordinal' | 'nominal'
  title?: string
  stack?: 'normalize' | 'zero' | false | null
}
export interface VegaLiteSpec {
  title: string
  mark: 'line' | 'area' | 'bar' | 'point' | 'arc' | 'rect'
  encoding: Partial<Record<'x' | 'y' | 'color' | 'theta' | 'xOffset' | 'yOffset', Channel>>
  data: { values: Row[] }
  usermeta?: { units?: Units }
}

export interface TableDisplay {
  kind: 'table'
  title: string
  query_id: string
  columns: { name: string; type: ColumnType }[]
  rows: Value[][]
  truncated: boolean
  units: Units
}
export interface ChartDisplay {
  kind: 'chart'
  title: string
  query_id: string
  vega_lite: VegaLiteSpec
}
export type Display = TableDisplay | ChartDisplay

export interface Step {
  id: string
  tool: string
  sql?: string
  queryId?: string
  state: 'running' | 'done' | 'failed'
}
export interface Turn {
  id: string
  question: string
  steps: Step[]
  displays: Display[]
  text: string
  draft: string
  error?: string
  running: boolean
}

/** The parts of an ADK event that the page uses. */
export interface AdkEvent {
  id?: string
  author?: string
  partial?: boolean
  errorMessage?: string
  errorCode?: string
  error?: string
  content?: {
    role?: string
    parts?: {
      text?: string
      thought?: boolean
      functionCall?: { id?: string; name?: string; args?: Record<string, unknown> }
      functionResponse?: { id?: string; name?: string; response?: Record<string, unknown> }
    }[]
  }
}
export interface Chat { id: string; title: string; updated: number }
