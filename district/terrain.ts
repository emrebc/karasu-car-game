import * as T from 'three'
import grid from './terrain.json'
import { sampleGrid } from './elevation.mjs'

export const elevation = sampleGrid(grid)
const { x0, z0, step, nx, nz } = grid
const samples = new T.DataTexture(
  Uint16Array.from(grid.heights, (h) => T.DataUtils.toHalfFloat(h)),
  nx,
  nz,
  T.RedFormat,
  T.HalfFloatType,
)
samples.minFilter = samples.magFilter = T.LinearFilter
samples.needsUpdate = true
const base = { value: 0 }
const declarations = `
uniform sampler2D yaliSurface;
uniform float yaliBase;
float gradeAt(vec2 p){
  vec2 uv=((p-vec2(${x0}.0,${z0}.0))/${step}.0+.5)/vec2(${nx}.0,${nz}.0);
  return textureLod(yaliSurface,uv,0.).r-yaliBase;
}
`
// Only the separate driving renderer installs this hook. The showroom, screen
// passes, camera shake, reflection cameras and original physics retain their
// own coordinates. A moving reference keeps street reflections near y=0.
export function installTerrain(scene: T.Scene) {
  const bridge = globalThis as typeof globalThis & {
    __karasuTerrain?: (scene: T.Scene, s: T.WebGLProgramParametersWithUniforms) => void
  }
  bridge.__karasuTerrain = (world, s) => {
    if (scene !== world) return
    let vs = s.vertexShader
    if (vs.includes('#include <project_vertex>')) {
      // Apply after batching, skinning and instancing, before projection.
      // The player's origin is already the moving height reference. Sample
      // once at each traffic car's pivot, never flex the panels with the grid.
      const grade = vs.includes('#define YALI_RIGID_BODY')
        ? '0.'
        : vs.includes('#define YALI_TRAFFIC')
          ? 'gradeAt(instanceMatrix[3].xz)'
          : 'gradeAt((modelMatrix*mvPosition).xz)'
      const projected = T.ShaderChunk.project_vertex.replace(
        'mvPosition = modelViewMatrix * mvPosition;',
        `
        float liftYali=${grade};
        mvPosition = modelViewMatrix * mvPosition;
        mvPosition.xyz+=viewMatrix[1].xyz*liftYali;`,
      )
      const worldpos = T.ShaderChunk.worldpos_vertex.replace(
        'worldPosition = modelMatrix * worldPosition;',
        'worldPosition = modelMatrix * worldPosition;worldPosition.y+=liftYali;',
      )
      vs = vs.replace('#include <project_vertex>', projected).replace('#include <worldpos_vertex>', worldpos)
    } else if (vs.includes('p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=')) {
      vs = vs.replace('xyz;gl_Position=', 'xyz;p.y-=yaliBase;gl_Position=')
    } else if (vs.includes('viewMatrix*vec4(emitter,1.)')) {
      vs = vs.replace(
        'viewMatrix*vec4(emitter,1.)',
        'viewMatrix*vec4(emitter+vec3(0.,gradeAt(emitter.xz),0.),1.)',
      )
    } else if (vs.includes('source.y-h,world.y')) {
      vs = vs.replace('source.y-h,world.y', 'source.y+gradeAt(source.xz)-h,world.y')
    } else return
    s.vertexShader = declarations + vs
    s.uniforms.yaliSurface = { value: samples }
    s.uniforms.yaliBase = base
  }
}
const direction = new T.Vector3()
export function terrainCamera(camera: T.PerspectiveCamera, x: number, z: number) {
  base.value = elevation(x, z)
  const origin = camera.position
  camera.getWorldDirection(direction)
  const local = elevation(origin.x, origin.z)
  const forward = elevation(origin.x + direction.x * 14, origin.z + direction.z * 14)
  origin.y += local - base.value
  camera.rotateX(Math.atan((forward - local) / 14))
}

// Split planar map layers at grid boundaries. A 300m triangle spanning
// a shallow hollow otherwise covers lane paint or cuts through sidewalks.
// The first three attributes are world coordinates, the last two original UVs.
type Vertex = [number, number, number, number, number]
export function drape(vertices: number[], uvs: number[], indices: number[], name: string) {
  const p: number[] = [],
    t: number[] = [],
    f: number[] = []
  const gridLine = (i: number) => Math.floor((i + 1e-6) / step)
  function emit(poly: Vertex[]) {
    const k = p.length / 3
    for (const v of poly) {
      p.push(v[0], v[1], v[2])
      t.push(v[3], v[4])
    }
    for (let i = 1; i < poly.length - 1; i++) f.push(k, k + i, k + i + 1)
  }
  function split(poly: Vertex[], axis: 0 | 2) {
    if (poly.length < 3) return
    let min = Infinity,
      max = -Infinity
    for (const v of poly) {
      min = Math.min(min, v[axis])
      max = Math.max(max, v[axis])
    }
    if (gridLine(min) === gridLine(max - 1e-5) || max - min < 0.001) {
      if (axis === 2) emit(poly)
      else split(poly, 2)
      return
    }
    const splitAt = step * (1 + Math.floor((gridLine(min) + gridLine(max - 1e-5)) / 2))
    if (splitAt >= max - 1e-5 || splitAt <= min + 1e-5) {
      if (axis === 2) emit(poly)
      else split(poly, 2)
      return
    }
    const lo: Vertex[] = [],
      hi: Vertex[] = []
    let prev = poly.at(-1)!
    for (const v of poly) {
      const a = prev[axis] - splitAt,
        b = v[axis] - splitAt
      if (a * b < 0) {
        const frac = a / (a - b)
        const pt = v.map((val, i) => prev[i] + (val - prev[i]) * frac) as Vertex
        lo.push(pt)
        hi.push(pt)
      }
      if (b <= 0) lo.push(v)
      if (b >= 0) hi.push(v)
      prev = v
    }
    split(lo, axis)
    split(hi, axis)
  }
  if (name === 'Yalı • toprak') {
    // Keep every original shoreline break. Add columns at sample boundaries.
    // Capping each column at its northern endpoint prevents a submerged
    // horizontal plane from fighting the distant water's depth.
    const edge = new Map<number, number>()
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i],
        z = vertices[i + 2]
      edge.set(x, Math.min(z, edge.get(x) ?? Infinity))
    }
    const xs = Array.from(edge.keys()).sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1],
        b = xs[i],
        from = edge.get(a)!,
        to = edge.get(b)!
      for (let x = (Math.floor(a / step) + 1) * step; x < b; x += step)
        edge.set(x, from + ((to - from) * (x - a)) / (b - a))
    }
    const columns = Array.from(edge.entries()).sort(([a], [b]) => a - b)
    const stride = columns.length
    for (let z = -2060; z <= 4500; z += step) {
      for (let i = 0; i < stride; i++) {
        const [x, coast] = columns[i],
          k = p.length / 3
        const north = Math.max(z, coast)
        p.push(x, -0.035, north)
        t.push(x / 4.6, north / 4.6)
        if (i && z > -2060 && z > Math.min(coast, columns[i - 1][1]))
          f.push(k - stride - 1, k - 1, k - stride, k - 1, k, k - stride)
      }
    }
  } else {
    const at = (i: number): Vertex => [
      vertices[3 * i],
      vertices[3 * i + 1],
      vertices[3 * i + 2],
      uvs[2 * i],
      uvs[2 * i + 1],
    ]
    for (let i = 0; i < indices.length; i += 3)
      split([at(indices[i]), at(indices[i + 1]), at(indices[i + 2])], 0)
  }
  return { vertices: p, uvs: t, indices: f }
}
