import type { facade } from '../src/city'
type Surface = Pick<ReturnType<typeof facade>, 'box' | 'panel'>
// Tuck the louvres behind the overhang, in front of the existing glazing.
export function roller(
  s: Surface,
  left: number,
  bottom: number,
  w: number,
  h: number,
  seed: number,
  coat: number,
) {
  const stop = [0.16, 0.32, 0.44, 0.58, 0.75][seed % 5],
    top = bottom + h
  const frame = seed % 3 === 0 ? coat : 0xe5e0d5
  s.box(left - 0.042, top + 0.015, 0.086, w + 0.084, 0.146, 0.135, frame, true)
  for (const x of [left - 0.038, left + w]) s.box(x, bottom, 0.084, 0.038, h, 0.104, frame, true)
  const drop = h * stop
  s.panel(left, top - drop, 0.141, w, drop, seed % 2 ? 0xe2dfd5 : 0xbab6ac, 54)
  for (let offset = 0.09; offset < drop; offset += 0.09)
    s.panel(left, top - offset, 0.144, w, 0.012, 0x807d77)
  s.box(left, top - drop - 0.022, 0.14, w, 0.037, 0.045, coat, true)
}
