import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STAGES } from '../features/deals/stages'

const SRC = join(__dirname, '..')

/** Every source file that draws something, as `[path, text]`. The tokens themselves live in styles/index.css. */
function sources(): [string, string][] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !/^test[\\/]/.test(file))
    .map((file) => [relative(SRC, join(SRC, file)), readFileSync(join(SRC, file), 'utf8')])
}

const css = readFileSync(join(SRC, 'styles', 'index.css'), 'utf8')

/** The text of the block that starts with `opening`. */
const bodyOf = (opening: string) => css.slice(css.indexOf(opening), css.indexOf('\n}', css.indexOf(opening)))

/** The color tokens declared in that block. */
function block(opening: string): Record<string, string> {
  const body = bodyOf(opening)
  return Object.fromEntries([...body.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]]))
}

const light = block('@theme static {')
const dark = { ...light, ...block(":root[data-theme='dark'] {") }

type Rgb = [number, number, number]

/** A token as red, green and blue, laid over `under` when it is see-through. */
function paint(token: string, under: Rgb = [0, 0, 0]): Rgb {
  const value = dark[token] ?? ''
  const hex = /^#([0-9a-f]{6})$/i.exec(value)
  if (hex) return [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16)) as Rgb
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)$/.exec(value)
  if (!rgb) throw new Error(`Can't read the color token ${token}: ${value}`)
  const alpha = Number(rgb[4])
  return under.map((below, i) => Number(rgb[i + 1]) * alpha + below * (1 - alpha)) as Rgb
}

/** WCAG 2 relative luminance and contrast. */
function luminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

/** The pairs, such as `muted on page`, that fall short of `least`. */
function tooFaint(least: number, foregrounds: string[], backgrounds: string[]): string[] {
  return backgrounds.flatMap((background) =>
    foregrounds
      .map((foreground) => [foreground, contrast(paint(foreground), paint(background))] as const)
      .filter(([, ratio]) => ratio < least)
      .map(([foreground, ratio]) => `${foreground} on ${background}: ${ratio.toFixed(2)}`),
  )
}

const SURFACES = ['page', 'panel', 'raised']
const TINTS = Object.keys(light).filter((token) => token.startsWith('tint-'))

describe('dark mode contrast', () => {
  it('QUA-3 every dark text color meets 4.5:1 on each surface and tint it sits on, and on the Negotiation header', () => {
    expect(TINTS).toHaveLength(6)
    expect(tooFaint(4.5, ['ink', 'muted', 'link', 'positive', 'alert'], SURFACES)).toEqual([])
    expect(tooFaint(4.5, ['ink', 'muted', 'alert'], TINTS)).toEqual([])
    expect(tooFaint(4.5, ['midnight'], ['segment-on'])).toEqual([])
    expect(tooFaint(4.5, ['ink-on-dark'], ['midnight'])).toEqual([])
    expect(tooFaint(4.5, ['negotiation-ink'], ['negotiation'])).toEqual([])
    const pill = paint('negotiation-pill', paint('negotiation'))
    expect(contrast(paint('negotiation-ink'), pill)).toBeGreaterThanOrEqual(4.5)
  })

  it('QUA-3 the faded count on a chosen status meets 4.5:1 in dark mode', () => {
    const strength = Number(/--opacity-count:\s*([\d.]+)/.exec(bodyOf(":root[data-theme='dark'] {"))![1])
    const under = paint('segment-on')
    const faded = paint('midnight').map((channel, i) => channel * strength + under[i] * (1 - strength)) as Rgb
    expect(contrast(faded, under)).toBeGreaterThanOrEqual(4.5)
  })

  it('QUA-3 input outlines, the focus ring and stage marks meet 3:1 in dark mode', () => {
    const marks = STAGES.map((stage) => /var\(--color-([\w-]+)\)/.exec(stage.color)![1])
    expect(tooFaint(3, ['outline', 'info', ...marks], ['page', 'panel'])).toEqual([])
  })
})

const NAMED =
  'white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink|silver|navy|teal|slate|zinc|neutral|stone|amber|lime|emerald|cyan|sky|indigo|violet|fuchsia|rose'

const STRAY_COLORS: [string, RegExp][] = [
  ['a hex color', /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i],
  ['a color function', /\b(?:rgba?|hsla?|hwb|oklab|oklch|lab|lch)\(/],
  [
    'a named color',
    new RegExp(
      String.raw`\b(?:fill|stroke|color|background|dot|tint|head|headInk|pill)\s*[=:]\s*\{?\s*['"\x60](?:${NAMED})\b`,
    ),
  ],
  [
    'a named color in a mix or an arbitrary value',
    new RegExp(String.raw`(?:color-mix\([^'"\]]*\b|-\[)(?:white|black)\b`),
  ],
  [
    'a color from Tailwind’s own palette',
    new RegExp(
      String.raw`\b(?:bg|text|border|fill|stroke|ring|outline|accent|caret|decoration|divide|placeholder)-(?:(?:${NAMED})-\d{2,3}|black)\b`,
    ),
  ],
  ['a dark override', /\bdark:/],
]

describe('colors', () => {
  it('THM-4 no component has a color value of its own', () => {
    const found = sources().flatMap(([file, text]) =>
      STRAY_COLORS.filter(([, pattern]) => pattern.test(text)).map(
        ([what, pattern]) => `${file}: ${what} (${pattern.exec(text)![0]})`,
      ),
    )
    expect(found).toEqual([])
  })
})
