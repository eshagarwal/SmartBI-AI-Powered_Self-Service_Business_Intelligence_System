const QUESTIONS = [
  { text: 'How did monthly revenue develop?', glyph: <path d="M3 27 L13 20 L22 22 L33 11 L45 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /> },
  { text: 'Which product categories earn the most?', glyph: <g fill="currentColor"><rect x="3" y="4" width="42" height="6" rx="3" /><rect x="3" y="14" width="29" height="6" rx="3" /><rect x="3" y="24" width="18" height="6" rx="3" /></g> },
  { text: 'How do customers pay?', glyph: <g fill="none" stroke="currentColor" strokeWidth="6"><path d="M24 5 A12 12 0 1 1 12.6 20.7" /><path d="M12 17 A12 12 0 0 1 20.5 5.5" opacity=".35" /></g> },
  { text: 'Compare sales, delivery time and review score for the top 10 states', glyph: <g fill="currentColor"><rect x="3" y="4" width="42" height="5" rx="2.5" /><g opacity=".35"><rect x="3" y="14" width="18" height="4" rx="2" /><rect x="26" y="14" width="19" height="4" rx="2" /><rect x="3" y="24" width="18" height="4" rx="2" /><rect x="26" y="24" width="19" height="4" rx="2" /></g></g> },
]

/** The first screen. Each glyph shows the form the answer usually takes. */
export function Start({ onAsk }: { onAsk: (question: string) => void }) {
  return (
    <div className="my-auto">
      <h1 className="max-w-xl text-4xl leading-[1.08] font-light tracking-tight md:text-6xl">What do you want to know about sales?</h1>
      <p className="mt-5 max-w-lg text-soft">Ask in your own words. SmartBI looks up the answer in the sales database and shows it as a chart or table.</p>
      <ul className="mt-10 grid gap-2.5 sm:grid-cols-2">
        {QUESTIONS.map(({ text, glyph }) => (
          <li key={text}>
            <button type="button" onClick={() => onAsk(text)} className="group flex h-full min-h-20 w-full items-center gap-5 rounded-2xl bg-inset px-5 py-4 text-left transition-colors hover:bg-white">
              <svg aria-hidden viewBox="0 0 48 34" className="w-11 shrink-0 text-ink transition-colors group-hover:text-accent">{glyph}</svg>
              <span>{text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
