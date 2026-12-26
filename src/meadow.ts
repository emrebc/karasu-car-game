import * as T from 'three'
import type { Building } from './world'

type Point = [number, number]
type Surface = [number[], number[]]
const extent = 112
const snap = 16

// Rasterise only the exclusions touching a 112 m window. This keeps the
// underlay (which spans land, roads and sea) from growing blades above it.
function exclusionMap(surfaces: Surface[], houses: Building[], coast: Point[]) {
  const step = 64
  const cells = new Map<number, Path2D>()
  const buckets = (x: number, z: number, u: number, v: number, draw: (p: Path2D) => void) => {
    for (let i = Math.floor(x / step); i <= Math.floor(u / step); i++)
      for (let j = Math.floor(z / step); j <= Math.floor(v / step); j++) {
        const k = i + j * 65536
        let p = cells.get(k)
        if (!p) cells.set(k, (p = new Path2D()))
        draw(p)
      }
  }
  for (const [xy, idx] of surfaces) {
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 2,
        b = idx[i + 1] * 2,
        c = idx[i + 2] * 2
      const x = xy[a],
        z = xy[a + 1],
        u = xy[b],
        v = xy[b + 1],
        p = xy[c],
        q = xy[c + 1]
      const reverse = (u - x) * (q - z) < (v - z) * (p - x)
      buckets(Math.min(x, u, p), Math.min(z, v, q), Math.max(x, u, p), Math.max(z, v, q), (path) => {
        path.moveTo(x, z)
        path.lineTo(reverse ? p : u, reverse ? q : v)
        path.lineTo(reverse ? u : p, reverse ? v : q)
        path.closePath()
      })
    }
  }
  for (const { points } of houses) {
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1])
    const area = points.reduce(
      (sum, [x, z], i) => sum + x * zs[(i + 1) % zs.length] - z * xs[(i + 1) % xs.length],
      0,
    )
    const loop = area > 0 ? points : points.slice().reverse()
    buckets(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (p) => {
      loop.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)))
      p.closePath()
    })
  }
  const sea = new Path2D()
  sea.moveTo(-4400, -4400)
  for (const [x, z] of coast) sea.lineTo(x, z)
  sea.lineTo(4400, -4400)
  sea.closePath()
  const canvas = document.createElement('canvas')
  const px = 3
  const span = extent * px
  canvas.width = canvas.height = span
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  return (x: number, z: number) => {
    ctx.setTransform(px, 0, 0, px, -x * px, -z * px)
    ctx.clearRect(x, z, extent, extent)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 1.07
    for (let i = Math.floor((x - 1) / step); i <= Math.floor((x + extent + 1) / step); i++)
      for (let j = Math.floor((z - 1) / step); j <= Math.floor((z + extent + 1) / step); j++) {
        const path = cells.get(i + j * 65536)
        if (path) {
          ctx.fill(path)
          ctx.stroke(path)
        }
      }
    ctx.fill(sea)
    ctx.lineWidth = 102
    ctx.stroke(sea)
    const mask = ctx.getImageData(0, 0, span, span).data
    return (u: number, v: number) =>
      mask[4 * (Math.floor((u - x) * px) + span * Math.floor((v - z) * px)) + 3] === 0
  }
}

export function meadow(scene: T.Scene, surfaces: Surface[], houses: Building[], coast: Point[]) {
  const free = exclusionMap(surfaces, houses, coast)
  const geo = new T.InstancedBufferGeometry()
  const position: number[] = [],
    color: number[] = [],
    normals: number[] = []
  let seed = 7621
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Tufts of blades at varying heights. Dark roots blend into the
  // turf, with the larger blades leaning in the prevailing sea breeze.
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const h = 0.078 + 0.126 * roll(),
      width = 0.006 + 0.009 * roll(),
      r = roll() * 0.184,
      lean = 0.025 + roll() * 0.078
    const tint = 0.76 + 0.34 * roll()
    for (const k of [-1, 1, 0]) {
      const radius = k ? r : r + lean
      position.push(dx * radius - k * dz * width, k ? 0 : h, dz * radius + k * dx * width)
      normals.push(0.31 * dx, 0.95, 0.31 * dz)
      const f = k ? 0.25 : tint
      color.push(0.19 * f, 0.282 * f, 0.064 * f)
    }
  }
  // A few bent stems with oat-coloured tips catch light over taller patches.
  // The shorter tufts keep their uncluttered silhouette in the same draw.
  const bladeEnd = position.length / 3
  for (let i = 0; i < 4; i++) {
    const x = 0.15 * (roll() - 0.5),
      z = 0.15 * (roll() - 0.5)
    const h = 0.19 + roll() * 0.106,
      lean = 0.09 * roll()
    for (const [u, y] of [
      [-0.004, 0],
      [0.004, 0],
      [lean, h],
      [lean - 0.014, h - 0.051],
      [lean + 0.018, h - 0.046],
      [lean + 0.019, h + 0.009],
    ]) {
      position.push(x + u, y, z)
      normals.push(0.18, 0.98, 0.054)
      color.push(...(y === 0 ? [0.039, 0.054, 0.012] : [0.39, 0.324, 0.128]))
    }
  }
  const clusters = extent * extent
  const coords = new Float32Array(clusters * 4)
  const roots = new T.InstancedBufferAttribute(coords, 4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setAttribute('clump', roots)
  geo.boundingSphere = new T.Sphere(new T.Vector3(), extent * 0.71 + 0.6)
  const clock = { value: 0 }
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.97 })
  material.onBeforeCompile = (s) => {
    s.uniforms.fieldTime = clock
    s.vertexShader =
      'attribute vec4 clump; uniform float fieldTime;\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
       #include <beginnormal_vertex>
       mat2 dir=mat2(cos(clump.z),sin(clump.z),-sin(clump.z),cos(clump.z));
       objectNormal.xz=dir*objectNormal.xz;
     `,
        )
        .replace(
          '#include <color_vertex>',
          `
       #include <color_vertex>
       float straw=smoothstep(.9,1.45,clump.w);
       vColor.rgb*=mix(vec3(.61,.85,.72),vec3(1.12,1.,.91),straw);
     `,
        )
        .replace(
          '#include <begin_vertex>',
          `
       #include <begin_vertex>
       float drop=1.-smoothstep(24.,46.,length(cameraPosition.xz-clump.xy));
       float wind=sin(fieldTime*1.96+dot(clump.xy,vec2(.87,.43)));
       transformed.xz=clump.xy+dir*position.xz*clump.w+position.y*(.14+.11*wind)*vec2(1.,.56);
       float stem=gl_VertexID>=${bladeEnd} ? smoothstep(1.13,1.51,clump.w) : 1.;
       transformed.y=-.04+position.y*clump.w*drop*stem;
     `,
        )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;',
    )
  }
  const mesh = new T.Mesh(geo, material)
  mesh.name = 'Yalı • çayır kümeleri'
  mesh.receiveShadow = true
  mesh.visible = false
  scene.add(mesh)
  let prevX = Infinity,
    prevZ = Infinity
  return (x: number, z: number, enabled: boolean, t: number) => {
    clock.value = t
    mesh.visible = enabled && geo.instanceCount > 0
    if (!enabled) return
    const u = Math.floor(x / snap) * snap - (extent - snap) / 2,
      v = Math.floor(z / snap) * snap - (extent - snap) / 2
    if (prevX === u && prevZ === v) return
    prevX = u
    prevZ = v
    const empty = free(u, v)
    let n = 0
    // One deterministic candidate per square metre. Moving the window
    // only replaces distant candidates. The same root survives at a seam.
    for (let i = u; i < u + extent; i++)
      for (let j = v; j < v + extent; j++) {
        const key = Math.imul(i, 73856093) ^ Math.imul(j, 19349663)
        seed = Math.imul(key ^ (key >>> 16), 0x45d9f3b) >>> 0
        const px = i + roll(),
          pz = j + roll()
        if (!empty(px, pz)) continue
        const field = 0.44 * Math.sin(px * 0.86 + pz * 0.54) + 0.38 * Math.cos(px * 0.23 - pz * 0.74)
        const size = 0.7 + 0.33 * roll() + field
        if (size < 0.51) continue
        coords[n++] = px
        coords[n++] = pz
        coords[n++] = roll() * Math.PI * 2
        coords[n++] = size
      }
    geo.instanceCount = n / 4
    geo.boundingSphere!.center.set(u + extent / 2, 0, v + extent / 2)
    mesh.visible = n > 0
    if (n > 0) {
      roots.clearUpdateRanges()
      roots.addUpdateRange(0, n)
      roots.needsUpdate = true
    }
  }
}
