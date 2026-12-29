import type { Layers, facade } from '../city.ts'
import { hash01, leafAngle } from './casements.ts'

type Frame = ReturnType<typeof facade>
type Vertex = ReturnType<Frame['at']>
type Geometry = Pick<Layers, 'solid' | 'glass'>
export type Opening = { x: number; y: number; w: number; h: number }
export const opening = (x: number, y: number, w: number, h: number): Opening => ({ x, y, w, h })
const { min, max, abs, sin, cos } = Math

// Work in metres along one face. Skip empty strips and keep the original
// UV domain: a stone course must continue through the gap on the same row.
export function wall(
  l: Geometry,
  f: Frame,
  p: Opening,
  holes: Opening[],
  z: number,
  tint: number,
  tile: number,
  gain = 1,
) {
  const { x, y, w, h } = p
  const draw = (a: number, b: number, c: number, d: number) => {
    if (c - a < 1e-6 || d - b < 1e-6) return
    f.panel(a, b, z, c - a, d - b, tint, tile, l.solid, gain)
    const uv = l.solid.uv,
      j = uv.length - 8
    const u = uv[j],
      v = uv[j + 1],
      sw = (uv[j + 2] - u) / w,
      sh = (uv[j + 5] - v) / h
    uv[j] = uv[j + 6] = u + (a - x) * sw
    uv[j + 2] = uv[j + 4] = u + (c - x) * sw
    uv[j + 1] = uv[j + 3] = v + (b - y) * sh
    uv[j + 5] = uv[j + 7] = v + (d - y) * sh
  }
  const split = (a: number, b: number, c: number, d: number, start: number) => {
    for (let i = start; i < holes.length; i++) {
      const q = holes[i],
        left = max(a, q.x),
        right = min(c, q.x + q.w),
        bottom = max(b, q.y),
        top = min(d, q.y + q.h)
      if (right <= left || top <= bottom) continue
      if (left > a) split(a, b, left, d, i + 1)
      if (c > right) split(right, b, c, d, i + 1)
      if (bottom > b) split(left, b, right, bottom, i + 1)
      if (d > top) split(left, top, right, d, i + 1)
      return
    }
    draw(a, b, c, d)
  }
  split(x, y, x + w, y + h, 0)
}

// Each course joins two rectangular perimeters. Shared solid/glass batches
// keep the same draw-call budget. Corner attenuation is baked into the
// jamb vertices and survives when the contact-shadow pass is off.
function surround(
  l: Geometry,
  f: Frame,
  p: Opening,
  depth: number,
  tint: number,
  jamb: number,
  door: boolean,
  face: number,
) {
  const { x, y, w, h } = p,
    at = f.at
  const perimeter = (inset: number, z: number) => [
    at(x + inset, y + inset, z),
    at(x + w - inset, y + inset, z),
    at(x + w - inset, y + h - inset, z),
    at(x + inset, y + h - inset, z),
  ]
  let outer = perimeter(0, face)
  const ring = (inset: number, z: number, color: number, start: number, end: number, returns = false) => {
    const inner = perimeter(inset, z)
    const batch = l.solid
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4
      const light = returns ? (k === 2 ? 0.54 : k === 0 ? 1 : 0.87) : 1
      batch.quad(outer[k], outer[j], inner[j], inner[k], color, 24, light * start)
      const c = batch.colors
      for (let n = c.length - 6; n < c.length; n++) c[n] *= end / start
    }
    outer = inner
  }
  const width = min(door ? 0.085 : 0.061, w * 0.104, h * 0.11)
  ring(0.004, -depth + 0.054, jamb, 1, door ? 0.32 : 0.5, true)
  ring(width, -depth + 0.054, tint, 0.68, 0.96)
  ring(width + 0.014, -depth + 0.005, 0x302e2a, 0.8, 0.39, true)
  return width + 0.014
}

// Two narrow cheeks and a face give the muntin thickness at grazing views.
function bar(
  l: Geometry,
  f: Frame,
  x: number,
  y: number,
  w: number,
  h: number,
  z: number,
  d: number,
  tint: number,
) {
  const { at, panel } = f
  panel(x, y, z + d, w, h, tint)
  if (w < h)
    for (const s of [x, x + w])
      l.solid.quad(at(s, y, z), at(s, y, z + d), at(s, y + h, z + d), at(s, y + h, z), tint, 24, 0.47)
  else
    for (const s of [y, y + h])
      l.solid.quad(
        at(x, s, z),
        at(x + w, s, z),
        at(x + w, s, z + d),
        at(x, s, z + d),
        tint,
        24,
        s === y ? 0.45 : 0.87,
      )
}

function openLeaf(l: Geometry, f: Frame, p: Opening, z: number, angle: number, tint: number) {
  const hinge = angle > 0 ? p.x : p.x + p.w
  const dir = angle > 0 ? 1 : -1
  const point = (u: number, v: number, d: number): Vertex =>
    f.at(hinge + dir * (u * cos(angle) - d * abs(sin(angle))), p.y + v, z + u * abs(sin(angle)) + d)
  function part(x: number, y: number, w: number, h: number, d: number, glass = false) {
    const batch = glass ? l.glass : l.solid
    batch.quad(
      point(x, y, d),
      point(x + w, y, d),
      point(x + w, y + h, d),
      point(x, y + h, d),
      glass ? 0x9baab6 : tint,
      glass ? 20 : 24,
    )
  }
  const r = 0.042
  part(0, 0, p.w, p.h, 0.003, true)
  for (const u of [0, p.w - r]) part(u, 0, r, p.h, 0.029)
  for (const v of [0, p.h - r]) part(r, v, p.w - 2 * r, r, 0.029)
  l.solid.quad(
    point(p.w, 0, 0.003),
    point(p.w, 0, 0.029),
    point(p.w, p.h, 0.029),
    point(p.w, p.h, 0.003),
    tint,
    24,
    0.46,
  )
}

export function casement(
  l: Geometry,
  f: Frame,
  p: Opening,
  seed: number,
  cell: number,
  code: number,
  panes: number,
  casing: number,
  transom: boolean,
  canOpen: boolean,
  face = 0,
) {
  const { x, y, w, h } = p
  const depth = 0.155 + 0.073 * hash01(91, seed)
  const edge = surround(l, f, p, depth, casing, 0xcdc3b2, false, face)
  const inner = w - 2 * edge,
    high = h - 2 * edge
  f.panel(x, y, -depth, w, h, 0xffffff, code, l.glass)
  for (let j = 1; j < panes; j++)
    bar(l, f, x + (w * j) / panes - 0.026, y + edge, 0.052, high, -depth, 0.062, casing)
  if (transom) bar(l, f, x + edge, y + 0.76 * h, inner, 0.052, -depth, 0.066, casing)
  // Sloped head of the projecting stone sill and its continuous drip edge.
  const b = x - 0.074,
    e = x + w + 0.074,
    t = y + 0.004,
    lip = 0.147
  const at = f.at
  l.solid.quad(
    at(b, t - 0.025, lip),
    at(e, t - 0.025, lip),
    at(e, t, -depth + 0.054),
    at(b, t, -depth + 0.054),
    0xe2dccf,
  )
  f.box(b, t - 0.094, 0, e - b, 0.069, lip, 0xc8c1b4, true)
  // Finish the vertical sides where the pitched sill meets the outer wall.
  for (const side of [b, e])
    l.solid.quad(
      at(side, t - 0.025, 0),
      at(side, t - 0.025, lip),
      at(side, t - 0.024, lip),
      at(side, t - 0.013, 0),
      0xb5afa6,
    )
  // Slim grip on the centre stile, separated from the glass.
  if (w > 1.03 && panes === 2 && high > 1.04 && code !== 21) {
    const gripY = y + (h > 1.97 ? 1.02 : 0.47 * h)
    f.box(x + w * 0.5 - 0.016, gripY, -depth + 0.061, 0.033, 0.069, 0.044, 0x817e74, true)
    f.box(x + w * 0.5 - 0.012, gripY - 0.066, -depth + 0.102, 0.025, 0.128, 0.026, casing, true)
  }
  if (canOpen && panes > 1 && high > 0.72) {
    const width = w / panes - edge - 0.032
    const angle = leafAngle(cell, seed, width, depth)
    if (angle)
      openLeaf(
        l,
        f,
        opening(
          angle > 0 ? x + edge : x + w - edge - width,
          y + edge,
          width,
          transom ? 0.76 * h - edge : high,
        ),
        -depth + 0.061,
        angle,
        casing,
      )
  }
  return depth
}

export function portal(l: Geometry, f: Frame, p: Opening, seed: number, face = 0) {
  const { x, y, w, h } = p,
    { box, panel } = f
  const depth = 0.39 + 0.2 * hash01(seed, 67)
  const metal = [0x514c44, 0x303a3d, 0x67584b, 0x777670][seed & 3]
  const cap = Math.min(0.33, h * 0.15)
  const rim = surround(l, f, p, depth, metal, 0xcbbda8, true, face)
  const d = -depth + 0.01,
    mid = x + w * 0.5
  // A continuous glass plane behind the real double doors and transom.
  panel(x, y, -depth, w, h, 0xffffff, 22, l.glass)
  bar(l, f, x + rim, y + h - cap, w - 2 * rim, 0.074, d, 0.061, metal)
  const height = h - cap - rim
  bar(l, f, mid - 0.046, y + rim, 0.092, height, d, 0.068, metal)
  panel(mid - 0.006, y + rim, d + 0.069, 0.012, height, 0x171818)
  const brass = seed & 1 ? 0xbda77e : 0xccc9c0
  for (const side of [-1, 1]) {
    const a = mid + side * min(0.118, w * 0.105)
    // Kick plates, pull bars with stand-offs and hinge knuckles.
    const start = side === -1 ? x + rim : mid + 0.046
    const width = w * 0.5 - rim - 0.046
    box(start, y + rim, d, width, 0.18, 0.045, metal, true)
    panel(start + 0.009, y + rim + 0.025, d + 0.046, width - 0.018, 0.067, brass)
    const grip = y + h * 0.37
    for (const gy of [grip + 0.036, grip + 0.456]) box(a - 0.016, gy, d, 0.032, 0.032, 0.087, brass, true)
    box(a - 0.016, grip, d + 0.084, 0.032, 0.53, 0.037, brass)
    const hx = side === -1 ? x + rim - 0.024 : x + w - rim - 0.012
    for (const k of [0.19, 0.68]) box(hx, y + h * k, d + 0.04, 0.036, 0.105, 0.034, brass, true)
  }
  // Carry the threshold right up to the outer step.
  box(x - 0.012, y - 0.03, -depth, w + 0.024, 0.058, depth + face + 0.023, 0xada592, true)
  box(x + 0.055, y + 0.027, d + 0.066, w - 0.11, 0.018, 0.073, 0xbdb6a6, true)
  return depth
}
