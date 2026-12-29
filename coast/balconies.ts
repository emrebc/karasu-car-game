import type { facade, Layers } from '../src/city'
type Bay = Pick<ReturnType<typeof facade>, 'at' | 'box' | 'panel'>
// Inferred fittings on generic apartments only. Leave surveyed profiles intact.
export function summerBay(
  l: Layers,
  { at, box, panel }: Bay,
  x: number,
  y: number,
  w: number,
  h: number,
  d: number,
  seed: number,
) {
  const left = x + 0.07,
    right = x + w - 0.07,
    top = y + h - 0.29,
    z = d - 0.07
  const variant = seed % 13
  if (variant < 3) {
    const jamb = seed % 3 === 0 ? 0x414440 : 0xe2e0d8
    const sill = y + 1.115
    const bays = Math.max(3, Math.ceil((w - 0.14) / 0.64))
    const step = (right - left) / bays
    box(left, sill - 0.048, z - 0.019, right - left, 0.055, 0.049, jamb)
    box(left, top - 0.055, z - 0.019, right - left, 0.055, 0.049, jamb)
    for (let k = 0; k < bays; k++) {
      const a = left + step * k
      if (k !== bays - 1 || seed % 2 === 0) panel(a, sill, z, step, top - sill, 0xb9ccce, 20, l.glass)
      box(a, sill, z - 0.008, 0.023, top - sill, 0.029, jamb)
    }
    box(right - 0.016, sill, z - 0.009, 0.023, top - sill, 0.029, jamb)
    for (const a of [left, right])
      l.glass.quad(at(a, sill, 0.13), at(a, sill, z), at(a, top, z), at(a, top, 0.13), 0xbed0cf, 20)
  } else if (variant < 6) {
    const hem = top - 0.25 - 0.13 * (seed % 4)
    const pigment = [0x9b3930, 0xbb5140, 0x336369, 0x914038][seed % 4]
    const stripes = 2 * Math.round(w * 2.15) + 1
    for (let k = 0; k < stripes; k++) {
      const a = left + ((right - left) * k) / stripes,
        b = left + ((right - left) * (k + 1)) / stripes
      const c = k % 2 && variant !== 4 ? 0xefddb8 : pigment
      l.solid.quad(at(a, hem, d + 0.065), at(b, hem, d + 0.065), at(b, top, 0.11), at(a, top, 0.11), c)
      panel(a, hem - 0.133, d + 0.065, b - a, 0.133, c)
    }
    box(left, hem - 0.037, d + 0.009, right - left, 0.032, 0.05, 0x59534c)
    for (const a of [left, right - 0.027]) box(a, hem - 0.03, 0.09, 0.027, 0.031, d - 0.064, 0x8d857b)
  } else if (variant === 6) {
    // A reed blind, with a rolled lower edge and two tapes.
    const width = (right - left) * 0.52,
      x0 = seed % 2 ? left : right - width
    panel(x0, top - 1.24, z, width, 1.24, 0xb29973, 54)
    box(x0 - 0.015, top - 1.27, z - 0.03, width + 0.03, 0.055, 0.07, 0x7b6148)
    for (const a of [x0 + 0.17, x0 + width - 0.18]) panel(a, top - 1.24, z + 0.003, 0.019, 1.24, 0x74604e)
  }
}
