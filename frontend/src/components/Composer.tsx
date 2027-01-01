import { ArrowUp, Square } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'

interface Props { busy: boolean; disabled: boolean; onAsk: (question: string) => void; onStop: () => void }

export function Composer({ busy, disabled, onAsk, onStop }: Props) {
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    field.current!.style.height = 'auto'
    field.current!.style.height = `${Math.min(field.current!.scrollHeight, 180)}px`
  }, [text])
  const send = () => {
    if (!text.trim() || busy || disabled) return
    onAsk(text.trim())
    setText('')
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }}>
      <div className="flex items-end gap-2 rounded-[28px] bg-white p-1.5 pl-5 shadow-[0_2px_16px_rgb(28_29_31/0.07)] focus-within:ring-2 focus-within:ring-ink/25">
        <textarea
          ref={field} rows={1} value={text} maxLength={2000} autoFocus
          aria-label="Your question" placeholder="Ask about the sales data"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
          className="min-h-11 flex-1 resize-none bg-transparent py-2.5 leading-6 outline-none placeholder:text-soft"
        />
        {busy
          ? <button type="button" aria-label="Stop the answer" onClick={onStop} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white"><Square size={14} fill="currentColor" /></button>
          : <button type="submit" aria-label="Ask" disabled={!text.trim() || disabled} className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-white transition-colors hover:bg-[#b53a1d] disabled:bg-inset disabled:text-soft"><ArrowUp size={20} /></button>}
      </div>
      <p className="mt-2.5 text-center text-xs text-soft">SmartBI can misread a question. Check the query behind important figures.</p>
    </form>
  )
}
