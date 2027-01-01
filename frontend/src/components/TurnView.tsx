import { Check, ChevronDown, LoaderCircle, TriangleAlert } from 'lucide-react'
import { memo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Step, Turn } from '../types.ts'
import { ChartCard } from './ChartCard.tsx'
import { TableCard } from './TableCard.tsx'

const STEP_NAMES: Record<string, string> = {
  describe_database: 'Read the database structure',
  run_query: 'Queried the sales data',
  show_chart: 'Drew the chart',
  show_table: 'Prepared the table',
}
const RUNNING_NAMES: Record<string, string> = {
  describe_database: 'Reading the database structure',
  run_query: 'Querying the sales data',
  show_chart: 'Drawing the chart',
  show_table: 'Preparing the table',
}

export const TurnView = memo(function TurnView({ turn }: { turn: Turn }) {
  const text = turn.text || turn.draft
  const active = turn.steps.findLast((s) => s.state === 'running')
  const status = active ? RUNNING_NAMES[active.tool] ?? 'Working' : 'Thinking'
  return (
    <article>
      <h2 className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-md bg-inset px-5 py-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{turn.question}</h2>
      <div className="mt-6 space-y-4" aria-busy={turn.running}>
        {turn.steps.length > 0 && !(turn.running && !text) && <Steps steps={turn.steps} />}
        {turn.displays.map((d, i) =>
          d.kind === 'chart' ? <ChartCard key={i} display={d} /> : <TableCard key={i} display={d} />)}
        {text && (
          <div className="answer-text max-w-2xl leading-relaxed">
            <Markdown remarkPlugins={[remarkGfm]} disallowedElements={['img', 'a']} unwrapDisallowed>{text}</Markdown>
          </div>
        )}
        {turn.running && !text && (
          <p role="status" className="flex items-center gap-2.5 text-soft"><LoaderCircle size={17} className="animate-spin text-accent" />{status}…</p>
        )}
        {turn.error && <p role="alert" className="flex items-start gap-2.5"><TriangleAlert size={18} className="mt-0.5 shrink-0 text-accent" />{turn.error}</p>}
      </div>
    </article>
  )
})

function Steps({ steps }: { steps: Step[] }) {
  const queries = steps.filter((s) => s.sql).length
  return (
    <details className="group text-sm">
      <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-1.5 rounded-full text-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        How this was answered{queries > 0 && ` (${queries} ${queries === 1 ? 'query' : 'queries'})`}
        <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
      </summary>
      <ol className="mt-2 space-y-3 rounded-2xl bg-inset p-4">
        {steps.map((step) => (
          <li key={step.id}>
            <p className="flex items-center gap-2">
              {step.state === 'done' ? <Check size={15} className="text-soft" /> : step.state === 'failed' ? <TriangleAlert size={15} className="text-accent" /> : <LoaderCircle size={15} className="animate-spin" />}
              {STEP_NAMES[step.tool] ?? step.tool}{step.state === 'failed' && ', but it did not work'}
            </p>
            {step.sql && <pre className="mt-2 overflow-x-auto rounded-xl bg-white p-3 text-[13px] leading-relaxed whitespace-pre-wrap"><code>{step.sql}</code></pre>}
          </li>
        ))}
      </ol>
    </details>
  )
}
