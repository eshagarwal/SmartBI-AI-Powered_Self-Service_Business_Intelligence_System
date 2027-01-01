import type ApexCharts from 'apexcharts'
import { toCsv } from './format.ts'
import type { Row } from './types.ts'

function save(content: Blob, title: string, extension: string) {
  const name = title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'data'
  const url = URL.createObjectURL(content)
  Object.assign(document.createElement('a'), { href: url, download: `${name}.${extension}` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const saveCsv = (title: string, rows: Row[]) =>
  save(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv;charset=utf-8' }), title, 'csv')

/** Save a chart as an image with its title above it, at twice the screen size. */
export async function savePng(title: string, chart: ApexCharts) {
  const scale = 2, margin = 24 * scale, size = 18 * scale, lineHeight = size * 1.35
  const result = await chart.dataURI({ scale })
  if (!('imgURI' in result)) throw new Error('The chart gave no image')
  const image = new Image()
  image.src = result.imgURI
  await image.decode()

  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')!
  const font = `500 ${size}px ${getComputedStyle(document.body).fontFamily}`
  pen.font = font
  const lines = ['']
  for (const word of title.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim()
    if (lines.at(-1) && pen.measureText(longer).width > image.width) lines.push(word)
    else lines[lines.length - 1] = longer
  }
  const top = margin + lines.length * lineHeight + margin / 2
  canvas.width = image.width + 2 * margin
  canvas.height = top + image.height + margin
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = '#1c1d1f'
  pen.font = font // setting the size of a canvas resets it
  pen.textBaseline = 'top'
  lines.forEach((line, i) => pen.fillText(line, margin, margin + i * lineHeight))
  pen.drawImage(image, margin, top)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('The image could not be made')
  save(blob, title, 'png')
}
