import { Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'

interface Props {
  title: string
  format: 'PNG' | 'CSV'
  onDownload: () => void | Promise<void>
  controls?: ReactNode
  children: ReactNode
}

/** White surface for a chart or table, with its title and controls. */
export function Card({ title, format, onDownload, controls, children }: Props) {
  const [failed, setFailed] = useState(false)
  const download = async () => {
    setFailed(false)
    try { await onDownload() } catch { setFailed(true) }
  }
  return (
    <section aria-label={title} className="rounded-3xl bg-white p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-40 flex-1 text-lg leading-snug font-medium">{title}</h3>
        {controls}
        <button type="button" aria-label={`Download as ${format}`} title={`Download as ${format}`} onClick={download} className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm text-soft hover:bg-panel hover:text-ink"><Download size={16} /> {format}</button>
      </div>
      {failed && <p role="alert" className="mb-3 text-sm">The {format} file could not be made. Try again when the {format === 'PNG' ? 'chart' : 'table'} has loaded.</p>}
      {children}
    </section>
  )
}
