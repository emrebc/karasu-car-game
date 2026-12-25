import { curbPaint } from './seafront'
import * as T from 'three'

type Point = [number, number]

// A 128 m square of ground contacts. R is sky occlusion at building edges,
// G is the swept tyre path, B the wet verge. The field follows the player
// in whole texels and the outermost 15 m blend out before the next shift.
export function groundLight(
  scene: T.Scene,
  buildings: { points: Point[] }[],
  tracks: [Point[], number][],
  rims: Point[][],
) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  const center = new T.Vector2(Infinity, Infinity)
  const buildingsPath = new Path2D(),
    paths = new Path2D(),
    edges = new Path2D()
  for (const { points } of buildings) {
    points.forEach(([x, z], i) => (i ? buildingsPath.lineTo(x, z) : buildingsPath.moveTo(x, z)))
    buildingsPath.closePath()
  }
  for (const line of rims) {
    line.forEach(([x, z], i) => (i ? edges.lineTo(x, z) : edges.moveTo(x, z)))
  }
  for (const [points, w] of tracks) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const len = Math.hypot(x - u, z - v)
      if (len < 0.01) continue
      for (const lane of [-w / 2, w / 2])
        for (const side of [-0.76, 0.76]) {
          const offset = (lane + side) / len
          const dx = (z - v) * offset,
            dz = (u - x) * offset
          paths.moveTo(x + dx, z + dz)
          paths.lineTo(u + dx, v + dz)
        }
    }
  }

  for (const ground of scene.children) {
    if (!(ground instanceof T.Mesh && ground.material instanceof T.MeshStandardMaterial)) continue
    const material = ground.material
    const road = ground.name === 'Yalı • asfalt'
    const curb = ground.name.startsWith('Yalı • bordür')
    const grass =
      ground.name === 'Yalı • yeşil alan' ||
      ground.name === 'Yalı • toprak' ||
      ground.name === 'Yalı • sahil refüjü'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { contactMap: { value: texture }, contactCenter: { value: center } })
      shader.vertexShader =
        'varying vec2 groundXZ;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngroundXZ=position.xz;',
        )
      shader.fragmentShader =
        'uniform sampler2D contactMap; uniform vec2 contactCenter; varying vec2 groundXZ;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        ${curb ? curbPaint : ''}
        ${
          grass
            ? `
          vec3 dry=texture2D(map,vec2(.71*groundXZ.x-.71*groundXZ.y,.71*groundXZ.x+.71*groundXZ.y)*.069).rgb;
          diffuseColor.rgb*=clamp(.39+dry*5.1,vec3(.47),vec3(1.34));
        `
            : ''
        }
        vec2 localXZ=(groundXZ-contactCenter)/128.;
        vec3 contact=texture2D(contactMap,localXZ+.5).rgb;
        contact*=1.-smoothstep(.38,.50,max(abs(localXZ.x),abs(localXZ.y)));
        `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        outgoingLight*=1.-.67*contact.r-.22*contact.b;
        ${road ? 'outgoingLight*=1.-.10*contact.g;' : ''}
        #include <opaque_fragment>
        `,
          )
    }
    material.customProgramCacheKey = () =>
      road ? 'street-water' : curb ? 'seafront-curb' : grass ? 'grass-contact' : 'ground-contact'
  }
  function stroke(path: Path2D, width: number, color: string) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke(path)
  }
  return (x: number, z: number, roots: readonly import('./city').CityPlant[]) => {
    if (Math.abs(center.x - x) < 20 && Math.abs(center.y - z) < 20) return
    center.set(Math.round(x), Math.round(z))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, 512, 512)
    ctx.setTransform(4, 0, 0, 4, 256 - center.x * 4, 256 - center.y * 4)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const radius of [0.28, 0.66, 1.4, 2.6, 4.5, 7.6, 12]) {
      stroke(buildingsPath, radius * 2, radius > 3 ? '#130000' : '#2c0000')
    }
    for (const radius of [0.24, 0.39, 0.55, 0.8, 1.2]) stroke(paths, radius, '#002c00')
    for (const radius of [0.47, 0.87, 1.23, 2.1, 3.2]) stroke(edges, radius, '#00002b')
    for (const root of roots) {
      if (Math.abs(root.x - center.x) > 67 || Math.abs(root.z - center.y) > 67) continue
      const radius = root.kind === 'tree' ? 3.1 : 1.6
      const shade = ctx.createRadialGradient(root.x, root.z, 0, root.x, root.z, radius)
      shade.addColorStop(0, '#ff0000')
      shade.addColorStop(0.25, '#ac0000')
      shade.addColorStop(1, '#000000')
      ctx.fillStyle = shade
      ctx.fillRect(root.x - radius, root.z - radius, 2 * radius, 2 * radius)
    }
    texture.needsUpdate = true
  }
}
