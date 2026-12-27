// Generuje ikony aplikacji (favicon, ekran główny telefonu) do public/.
// Uruchomienie: npm run icons — po zmianie znaku albo tokenów kolorów w App.css.
import { readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const token = (name) => {
  const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`))
  if (!m) throw new Error(`Brak tokenu ${name} w App.css`)
  return m[1]
}
const BG = token('--bg')
const PROFILE = token('--text')
const DOT = token('--highlight')

// rx: zaokrąglenie tła, scale: wielkość znaku względem środka, r / stroke: kropka
function icon({ rx = 14, scale = 1, r = 5.5, stroke = 2.5 } = {}) {
  const mark =
    `<path d="M8 50 L17 42 L24 45.5 L33 25 L40 32.5 L47 20 L56 50 Z" fill="${PROFILE}"/>` +
    `<circle cx="47" cy="20" r="${r}" fill="${DOT}" stroke="${BG}" stroke-width="${stroke}"/>`
  const t = 32 * (1 - scale)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64"${rx ? ` rx="${rx}"` : ''} fill="${BG}"/>` +
    (scale === 1 ? mark : `<g transform="translate(${t} ${t}) scale(${scale})">${mark}</g>`) +
    `</svg>\n`
  )
}

const png = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

// ICO z jednym obrazem PNG: nagłówek (6 B) + wpis katalogu (16 B) + dane
function ico(data, size) {
  const h = Buffer.alloc(22)
  h.writeUInt16LE(1, 2)            // typ: ikona
  h.writeUInt16LE(1, 4)            // liczba obrazów
  h.writeUInt8(size, 6)
  h.writeUInt8(size, 7)
  h.writeUInt16LE(1, 10)           // płaszczyzny
  h.writeUInt16LE(32, 12)          // bity na piksel
  h.writeUInt32LE(data.length, 14)
  h.writeUInt32LE(h.length, 18)    // przesunięcie danych
  return Buffer.concat([h, data])
}

// Na karcie przeglądarki (16–32 px) zwykła kropka ginie, stąd większa
const small = icon({ r: 7.5, stroke: 3 })
const square = icon({ rx: 0 })               // iOS sam zaokrągla rogi
const maskable = icon({ rx: 0, scale: 0.8 }) // Android przycina do koła (bezpieczne 80%)

const files = {
  'favicon.svg': small,
  'favicon.ico': ico(png(small, 32), 32),
  'apple-touch-icon.png': png(square, 180),
  'icon-192.png': png(icon(), 192),
  'icon-512.png': png(icon(), 512),
  'icon-maskable-512.png': png(maskable, 512),
}
for (const [name, data] of Object.entries(files)) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), data)
  console.log(`public/${name}  ${data.length} B`)
}
