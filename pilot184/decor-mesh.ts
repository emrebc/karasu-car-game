import * as T from 'three'

export type XYZ = [number, number, number]
export type Point = [number, number]
export type Frame = ReturnType<typeof local>
export const tau = Math.PI * 2

// Same right-handed basis as city.facade: wall tangent, up, outward normal.
export function local([x, z]: Point, [u, v]: Point) {
  const w = Math.hypot(u - x, v - z)
  const tx = (u - x) / w,
    tz = (v - z) / w
  return {
    w,
    at: (s: number, y: number, d: number): XYZ => [x + tx * s - tz * d, y, z + tz * s + tx * d],
  }
}

export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

// Build in metres and batch before upload. Shared faces on tubing produce
// round shading. Masonry gets split vertices at every sharp crease.
export class Details {
  private positions: number[] = []
  private colors: number[] = []
  private index: number[] = []
  private tint = new T.Color()
  private vert(p: XYZ) {
    this.positions.push(...p)
    this.colors.push(this.tint.r, this.tint.g, this.tint.b)
  }
  triangle(a: XYZ, b: XYZ, c: XYZ, hex: number) {
    const k = this.positions.length / 3
    this.tint.setHex(hex)
    for (const v of [a, b, c]) this.vert(v)
    this.index.push(k, k + 1, k + 2)
  }
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, hex: number, shade = 1) {
    const k = this.positions.length / 3
    this.tint.setHex(hex).multiplyScalar(shade)
    for (const v of [a, b, c, d]) this.vert(v)
    this.index.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  box({ at }: Frame, x: number, y: number, z: number, w: number, h: number, d: number, hex: number) {
    const a = at(x, y, z),
      b = at(x + w, y, z),
      c = at(x + w, y + h, z),
      e = at(x, y + h, z)
    const f = at(x, y, z + d),
      g = at(x + w, y, z + d),
      i = at(x + w, y + h, z + d),
      j = at(x, y + h, z + d)
    this.quad(f, g, i, j, hex)
    this.quad(b, a, e, c, hex, 0.88)
    this.quad(a, f, j, e, hex, 0.91)
    this.quad(g, b, c, i, hex, 0.91)
    this.quad(e, j, i, c, hex)
    this.quad(a, b, g, f, hex, 0.62)
  }
  pipe(start: XYZ, end: XYZ, radius: number, hex: number, sides = 8, top = radius, closed = false) {
    const dir = new T.Vector3(end[0] - start[0], end[1] - start[1], end[2] - start[2]).normalize()
    const u = Math.abs(dir.y) > 0.92 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)
    u.cross(dir).normalize()
    const v = new T.Vector3().crossVectors(dir, u)
    const k = this.positions.length / 3
    this.tint.setHex(hex)
    for (let i = 0; i < sides; i++) {
      const a = (tau * i) / sides
      const dx = u.x * Math.cos(a) + v.x * Math.sin(a),
        dy = u.y * Math.cos(a) + v.y * Math.sin(a),
        dz = u.z * Math.cos(a) + v.z * Math.sin(a)
      this.vert([start[0] + radius * dx, start[1] + radius * dy, start[2] + radius * dz])
      this.vert([end[0] + top * dx, end[1] + top * dy, end[2] + top * dz])
      const m = k + 2 * i,
        n = k + 2 * ((i + 1) % sides)
      this.index.push(m, n, n + 1, m, n + 1, m + 1)
    }
    if (closed) {
      const first = this.positions.length / 3
      for (const p of this.positions.slice(k * 3, k * 3 + 6 * sides)) this.positions.push(p)
      this.colors.push(...this.colors.slice(k * 3, k * 3 + 6 * sides))
      for (let i = 1; i < sides - 1; i++) {
        const m = first + i * 2
        this.index.push(first, m + 2, m, first + 1, m + 1, m + 3)
      }
    }
  }
  finish(parent: T.Group, name: string, roughness: number, metalness: number) {
    if (!this.index.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness, metalness })
    m.name = name
    const mesh = new T.Mesh(g, m)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
  }
}
