import type { AdkEvent, Chat } from './types.ts'

interface Session { id: string; lastUpdateTime?: number; state?: { title?: string }; events?: AdkEvent[] }

async function call(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/chats${path}`, init)
  if (!response.ok) {
    throw new Error(response.status === 404 ? 'This chat does not exist in this browser.' : `SmartBI did not answer (${response.status}). Try again in a moment.`)
  }
  return response
}
const post = (body: unknown, signal?: AbortSignal): RequestInit =>
  ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })

export async function listChats(): Promise<Chat[]> {
  const sessions: Session[] = await (await call('')).json()
  return sessions
    .map((s) => ({ id: s.id, title: s.state?.title ?? 'Untitled chat', updated: (s.lastUpdateTime ?? 0) * 1000 }))
    .sort((a, b) => b.updated - a.updated)
}
export async function createChat(title: string): Promise<string> {
  return ((await (await call('', post({ title }))).json()) as Session).id
}
export async function loadChat(id: string): Promise<AdkEvent[]> {
  return ((await (await call(`/${id}`)).json()) as Session).events ?? []
}
export async function deleteChat(id: string): Promise<void> {
  await call(`/${id}`, { method: 'DELETE' })
}

/** Ask a question and pass on each event of the answer as it arrives. */
export async function ask(id: string, question: string, signal: AbortSignal, onEvent: (e: AdkEvent) => void) {
  const response = await call(`/${id}/ask`, post({ question }, signal))
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    buffer += value
    const messages = buffer.split(/\r?\n\r?\n/)
    buffer = messages.pop()!
    for (const message of messages) {
      const data = message.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n')
      if (data) onEvent(JSON.parse(data))
    }
  }
}
