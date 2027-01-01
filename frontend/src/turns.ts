import type { AdkEvent, Display, Step, Turn } from './types.ts'

export const newTurn = (question: string, id: string): Turn =>
  ({ id, question, steps: [], displays: [], text: '', draft: '', running: true })

/** Add one ADK event to a turn. Partial events carry pieces of text; the complete text follows in a full event. */
export function addEvent(turn: Turn, event: AdkEvent): Turn {
  const next = { ...turn }
  if (event.error || event.errorMessage || event.errorCode) {
    next.error = 'The analysis stopped because of a technical problem. Ask again, or try a simpler question.'
  }
  const parts = event.content?.parts ?? []
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('')
  if (event.partial) {
    next.draft = turn.draft + text
    return next
  }
  const calls = parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []))
  const responses = parts.flatMap((p) => (p.functionResponse ? [p.functionResponse] : []))
  if (calls.length) {
    // Text beside a tool call is the model thinking aloud, not the answer
    next.draft = ''
    next.steps = [...turn.steps, ...calls.map((call, i): Step => ({
      id: call.id ?? `${event.id}-${i}`,
      tool: call.name ?? '',
      sql: typeof call.args?.sql === 'string' ? call.args.sql : undefined,
      state: 'running',
    }))]
  } else if (text) {
    next.text = turn.text ? `${turn.text}\n\n${text}` : text
    next.draft = ''
  }
  for (const { id, response } of responses) {
    const ok = response?.status === 'success'
    next.steps = next.steps.map((s) =>
      s.id === id ? { ...s, state: ok ? 'done' : 'failed', queryId: response?.query_id as string | undefined } : s)
    if (ok && (response.kind === 'table' || response.kind === 'chart')) {
      next.displays = [...next.displays, response as unknown as Display]
    }
  }
  return next
}

export const finish = (turn: Turn): Turn => ({
  ...turn,
  running: false,
  text: turn.text || turn.draft,
  draft: '',
  steps: turn.steps.map((s) => (s.state === 'running' ? { ...s, state: 'failed' } : s)),
  error: turn.error ?? (turn.text || turn.draft || turn.displays.length ? undefined : 'No answer was given. Ask again.'),
})

/** Rebuild a saved chat from its events. */
export function turnsFromHistory(events: AdkEvent[]): Turn[] {
  const turns: Turn[] = []
  for (const event of events) {
    const question = event.author === 'user' && event.content?.parts?.find((p) => p.text)?.text
    if (question) turns.push(newTurn(question, event.id ?? String(turns.length)))
    else if (turns.length) turns[turns.length - 1] = addEvent(turns[turns.length - 1], event)
  }
  return turns.map(finish)
}
