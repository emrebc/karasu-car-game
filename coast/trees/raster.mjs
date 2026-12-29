// Orthographic, deterministic CPU bake. Sample TreeGen's RGBA cutouts in
// data-texture order and retain coverage for the distant crossed views.
export function raster(meshes, n, diameter, height, angle = 0, top = false) {
  const data = new Uint8Array(n * n * 4),
    zbuf = new Float32Array(n * n).fill(-Infinity)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  for (const m of meshes) {
    const { position: p, normal: g, color: t, uv } = m.geometry.attributes
    const idx = m.geometry.index.array
    const map = m.material.map.image
    const side = map.width
    const v = Array.from({ length: p.count }, (_, i) => {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const tint = 0.64 + 0.52 * Math.max(0, 0.34 * g.getX(i) + 0.76 * g.getY(i) + 0.4 * g.getZ(i))
      return {
        u: (0.5 + (x * c + z * s) / diameter) * n,
        v: (top ? 0.5 + (x * s - z * c) / diameter : y / height) * n,
        w: top ? y : z * c - x * s,
        a: uv.getX(i) * side,
        b: uv.getY(i) * side,
        r: t.getX(i) * tint,
        g: t.getY(i) * tint,
        bv: t.getZ(i) * tint,
      }
    })
    for (let j = 0; j < idx.length; j += 3) {
      const a = v[idx[j]],
        b = v[idx[j + 1]],
        d = v[idx[j + 2]]
      const du = b.u - a.u,
        dv = b.v - a.v,
        eu = d.u - a.u,
        ev = d.v - a.v
      const det = du * ev - eu * dv
      if (Math.abs(det) < 1e-8) continue
      const lo = Math.max(0, Math.floor(Math.min(a.u, b.u, d.u))),
        hi = Math.min(n, Math.ceil(Math.max(a.u, b.u, d.u)))
      const first = Math.max(0, Math.floor(Math.min(a.v, b.v, d.v))),
        last = Math.min(n, Math.ceil(Math.max(a.v, b.v, d.v)))
      for (let y = first; y < last; y++)
        for (let x = lo; x < hi; x++) {
          const u = x + 0.5 - a.u,
            q = y + 0.5 - a.v
          const l = (u * ev - q * eu) / det,
            h = (q * du - u * dv) / det,
            k = 1 - l - h
          if (k < 0 || l < 0 || h < 0) continue
          const index = y * n + x,
            depth = k * a.w + l * b.w + h * d.w
          if (depth < zbuf[index]) continue
          const tx = Math.floor(a.a * k + b.a * l + d.a * h),
            ty = Math.floor(a.b * k + b.b * l + d.b * h)
          const pixel = ((tx & (side - 1)) + (ty & (side - 1)) * side) * 4
          if (map.data[pixel + 3] < 104) continue
          zbuf[index] = depth
          data[index * 4] = Math.min(255, map.data[pixel] * Math.sqrt(a.r * k + b.r * l + d.r * h))
          data[index * 4 + 1] = Math.min(255, map.data[pixel + 1] * Math.sqrt(a.g * k + b.g * l + d.g * h))
          data[index * 4 + 2] = Math.min(255, map.data[pixel + 2] * Math.sqrt(a.bv * k + b.bv * l + d.bv * h))
          data[index * 4 + 3] = 255
        }
    }
  }
  return data
}
