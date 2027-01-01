import { Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { Chat } from '../types.ts'

interface Props {
  chats: Chat[]
  current: string | null
  open: boolean
  onClose: () => void
  onSelect: (id: string | null) => void
  onDelete: (id: string) => void
}

export function Sidebar({ chats, current, open, onClose, onSelect, onDelete }: Props) {
  const [asking, setAsking] = useState<string | null>(null)
  return (
    <>
      {open && <div className="fixed inset-0 z-10 bg-ink/40 md:hidden" onClick={onClose} />}
      <aside
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className={`${open ? 'fixed inset-y-2 left-2 z-20 flex' : 'hidden'} w-64 shrink-0 flex-col rounded-3xl bg-gradient-to-b from-[#333436] to-[#202123] p-3 text-white md:static md:flex`}
      >
        <div className="flex items-center gap-2.5 px-2 pt-2 pb-6">
          <span aria-hidden className="flex size-8 items-end justify-center gap-[3px] rounded-full bg-accent pb-2.5">
            <i className="h-1.5 w-[3px] rounded-full bg-white" /><i className="h-3 w-[3px] rounded-full bg-white" /><i className="h-2 w-[3px] rounded-full bg-white" />
          </span>
          <span className="text-lg font-medium">SmartBI</span>
          <button type="button" aria-label="Close chats" onClick={onClose} className="ml-auto grid size-11 place-items-center rounded-full hover:bg-white/10 md:hidden"><X size={18} /></button>
        </div>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="flex min-h-11 items-center gap-2.5 rounded-full bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-[#e9e9e8]"
        >
          <Plus size={17} /> New chat
        </button>
        <h2 className="px-3 pt-7 pb-2 text-sm text-rail-soft">Your chats</h2>
        <nav aria-label="Your chats" className="min-h-0 flex-1 overflow-y-auto">
          {!chats.length && <p className="px-3 text-sm text-rail-soft">Chats you start in this browser appear here.</p>}
          <ul className="space-y-0.5">
            {chats.map((chat) => (
              <li key={chat.id} className={`group flex items-center rounded-2xl ${chat.id === current ? 'bg-white/14' : 'hover:bg-white/7'}`}>
                {asking === chat.id ? (
                  <div className="flex w-full items-center gap-1 py-1 pr-1 pl-3 text-sm">
                    <span className="flex-1">Delete chat?</span>
                    <button type="button" autoFocus onClick={() => setAsking(null)} className="min-h-9 rounded-full px-3 hover:bg-white/10">Keep</button>
                    <button type="button" onClick={() => { setAsking(null); onDelete(chat.id) }} className="min-h-9 rounded-full bg-white px-3 text-ink">Delete</button>
                  </div>
                ) : (
                  <>
                    <button type="button" title={chat.title} aria-current={chat.id === current ? 'page' : undefined} onClick={() => onSelect(chat.id)} className="min-h-11 min-w-0 flex-1 truncate rounded-2xl pl-3 text-left text-sm">
                      {chat.title}
                    </button>
                    <button type="button" aria-label={`Delete ${chat.title}`} onClick={() => setAsking(chat.id)} className="grid size-10 shrink-0 place-items-center rounded-full text-rail-soft hover:text-white focus-visible:opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <p className="px-3 pt-4 pb-2 text-xs leading-relaxed text-rail-soft">Sales data from Olist, a marketplace in Brazil. September 2016 to October 2018.</p>
      </aside>
    </>
  )
}
