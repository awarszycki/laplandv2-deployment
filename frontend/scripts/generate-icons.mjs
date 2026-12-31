// Generuje ikony aplikacji (favicon, ekran główny telefonu) do public/.
// Uruchomienie: npm run icons — po zmianie znaku (src/lib/logo.js) albo tokenów kolorów w App.css.
// Potem podnieś ?v= w index.html i public/manifest.webmanifest.
import { readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { DETAILED, FAVICON, ICON, MINI, SIMPLE, VIEW } from '../src/lib/logo.js'

const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const token = (name) => {
  const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`))
  if (!m) throw new Error(`Brak tokenu ${name} w App.css`)
  return m[1]
}
const BG = token('--bg')
const LINE = token('--text-on-fill')
const DOT = token('--highlight')
const SIZE = 512

const solid = (d) => `<path d="${d}" fill="${LINE}"/>`
const stroke = (d, w) =>
  `<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const circle = ({ x, y }, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${DOT}"/>`

const detailed = [
  ...DETAILED.lit.map(solid),
  ...DETAILED.crag.map((d) => stroke(d, DETAILED.cragWidth)),
  stroke(DETAILED.line, DETAILED.lineWidth),
  stroke(DETAILED.rest, DETAILED.lineWidth),
  ...DETAILED.tent.map(solid),
  circle(DETAILED.dot, DETAILED.dot.r),
].join('')
const plain = (shape, { line, r }) => shape.fill.map(solid).join('') + stroke(shape.line, line) + circle(shape.dot, r)

// Obrys znaku razem z grubością linii i kropką
function bounds(mark) {
  const { x, y, width, height } = VIEW
  return new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}">${mark}</svg>`,
  ).getBBox()   // we współrzędnych rysunku
}

// fill: szerokość znaku jako część ikony (środek obrysu = środek ikony), rx: zaokrąglenie tła jako część ikony
function icon(mark, { fill = 0.8, rx = 0.22 } = {}) {
  const box = bounds(mark)
  const n = (v) => +v.toFixed(4)
  const s = (SIZE * fill) / box.width
  const tx = SIZE / 2 - (box.x + box.width / 2) * s
  const ty = SIZE / 2 - (box.y + box.height / 2) * s
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">` +
    `<rect width="${SIZE}" height="${SIZE}"${rx ? ` rx="${n(SIZE * rx)}"` : ''} fill="${BG}"/>` +
    `<g transform="translate(${n(tx)} ${n(ty)}) scale(${n(s)})">${mark}</g></svg>\n`
  )
}

const png = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

// ICO z obrazami PNG: nagłówek (6 B), wpis katalogu na obraz (16 B), dane
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length)
  head.writeUInt16LE(1, 2)                       // typ: ikona
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i
    head.writeUInt8(size, at)
    head.writeUInt8(size, at + 1)
    head.writeUInt16LE(1, at + 4)                // płaszczyzny
    head.writeUInt16LE(32, at + 6)               // bity na piksel
    head.writeUInt32LE(data.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += data.length
  })
  return Buffer.concat([head, ...images.map(({ data }) => data)])
}

const full = icon(detailed)
const touch = icon(plain(SIMPLE, ICON), { rx: 0 })     // iOS sam zaokrągla rogi
const maskable = icon(detailed, { fill: 0.67, rx: 0 }) // Android przycina; cały znak w kole o średnicy 80%
const small = icon(plain(MINI, FAVICON), { fill: 0.89 }) // mocniej wypełniona: w 16 px linia musi mieć ~1 px

const files = {
  'favicon.svg': small,
  'favicon.ico': ico([16, 32].map((size) => ({ size, data: png(small, size) }))),
  'apple-touch-icon.png': png(touch, 180),
  'icon-192.png': png(full, 192),
  'icon-512.png': png(full, 512),
  'icon-maskable-512.png': png(maskable, 512),
}
for (const [name, data] of Object.entries(files)) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), data)
  console.log(`public/${name}  ${data.length} B`)
}
