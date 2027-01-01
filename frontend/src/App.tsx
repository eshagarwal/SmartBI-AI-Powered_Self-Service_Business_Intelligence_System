import { Menu } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ask, createChat, deleteChat, listChats, loadChat } from './api.ts'
import { Composer } from './components/Composer.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { Start } from './components/Start.tsx'
import { TurnView } from './components/TurnView.tsx'
import { addEvent, finish, newTurn, turnsFromHistory } from './turns.ts'
import type { Chat, Turn } from './types.ts'

const chatInAddress = () => decodeURIComponent(location.hash.slice(1)) || null
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.')

export function App() {
  const [chats, setChats] = useState<Chat[]>([])
  const [chatId, setChatId] = useState<string | null>(chatInAddress)
  const [turns, setTurns] = useState<Turn[]>([])
  const [loading, setLoading] = useState(Boolean(chatId))
  const [notice, setNotice] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const run = useRef<AbortController | null>(null)
  const shown = useRef<string | null>(null) // the chat whose turns are on screen
  const last = useRef<HTMLDivElement>(null)
  const busy = turns.at(-1)?.running ?? false

  const refresh = useCallback(() => listChats().then(setChats).catch((e) => setNotice(message(e))), [])
  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    const onHash = () => setChatId(chatInAddress())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  // Open the chat in the address, unless its answer is being written right now
  useEffect(() => {
    if (chatId === shown.current) return
    run.current?.abort()
    shown.current = chatId
    setTurns([])
    setNotice(null)
    setLoading(Boolean(chatId))
    if (!chatId) return
    loadChat(chatId)
      .then((events) => { if (shown.current === chatId) setTurns(turnsFromHistory(events)) })
      .catch((e) => { if (shown.current === chatId) setNotice(message(e)) })
      .finally(() => { if (shown.current === chatId) setLoading(false) })
  }, [chatId])

  // A new question goes to the top, and its answer grows below it without moving the page
  useLayoutEffect(() => { last.current?.scrollIntoView({ block: 'start' }) }, [turns.length])

  const open = (id: string | null) => {
    setMenuOpen(false)
    history.pushState(null, '', id ? `#${encodeURIComponent(id)}` : location.pathname)
    setChatId(id)
  }

  async function submit(question: string) {
    if (busy) return
    const controller = new AbortController()
    run.current = controller
    setNotice(null)
    const turn = newTurn(question, crypto.randomUUID())
    setTurns((all) => [...all, turn])
    const update = (change: (t: Turn) => Turn) => {
      if (run.current === controller) setTurns((all) => all.map((t) => (t.id === turn.id ? change(t) : t)))
    }
    let id = shown.current
    try {
      if (!id) {
        id = await createChat(question)
        if (controller.signal.aborted) return
        shown.current = id
        history.pushState(null, '', `#${encodeURIComponent(id)}`)
        setChatId(id)
      }
      await ask(id, question, controller.signal, (event) => update((t) => addEvent(t, event)))
      update(finish)
    } catch (e) {
      update((t) => finish({ ...t, error: controller.signal.aborted ? 'You stopped this answer.' : message(e) }))
    }
    void refresh()
  }

  async function remove(id: string) {
    try {
      if (id === shown.current) open(null)
      await deleteChat(id)
      setChats((all) => all.filter((c) => c.id !== id))
    } catch (e) {
      setNotice(message(e))
    }
  }

  return (
    <div className="flex h-dvh gap-2 bg-gradient-to-b from-[#dcdddf] to-[#b9bbbe] p-2 md:gap-3 md:p-3">
      <Sidebar chats={chats} current={chatId} open={menuOpen} onClose={() => setMenuOpen(false)} onSelect={open} onDelete={remove} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl bg-panel">
        <div className="flex items-center gap-2 px-3 pt-3 md:hidden">
          <button type="button" aria-label="Open chats" onClick={() => setMenuOpen(true)} className="grid size-11 place-items-center rounded-full hover:bg-inset">
            <Menu size={20} />
          </button>
          <span className="font-medium">SmartBI</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] [scrollbar-gutter:stable_both-edges] @container-[size]">
          <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col px-4 py-6 md:px-8 md:py-10">
            {loading ? <p className="m-auto text-soft">Opening chat…</p>
              : turns.length ? turns.map((t, i) => (
                <div key={t.id} ref={i === turns.length - 1 ? last : undefined} className={`scroll-mt-6 ${i === turns.length - 1 ? 'min-h-[calc(100cqh-2.5rem)]' : 'pb-12'}`}>
                  <TurnView turn={t} />
                </div>
              ))
              : !notice && <Start onAsk={submit} />}
          </div>
        </div>
        <div className="mx-auto w-full max-w-4xl px-4 pb-4 md:px-8 md:pb-6">
          {notice && <p role="alert" className="mb-3 rounded-2xl bg-white px-4 py-3 text-sm">{notice}</p>}
          <Composer busy={busy} disabled={loading} onAsk={submit} onStop={() => run.current?.abort()} />
        </div>
      </main>
    </div>
  )
}
