import { fadeAtDistance } from './stream-fade.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { asset } from './asset'
import { wear, leaf, mask } from './materials'
import type { Building } from './world'

// Outward-facing edges in the pinned OSM footprint rings. x runs right as seen from the street.
const models = [
  { id: 942466046, file: 'koc', edge: 3 },
  { id: 1308588666, file: 'ofis', edge: 3 },
]

// Blender stores crown centres in local Z-up coordinates. Reuse the tree atlas for
// the outer sprays. The underlying silhouette stays in the GLB at medium distance.
function sprays(crowns: number[]) {
  const p: number[] = [],
    uv: number[] = [],
    normal: number[] = [],
    indices: number[] = []
  for (let i = 0; i < crowns.length; i += 5) {
    const [x, y, z, r, h] = crowns.slice(i, i + 5)
    for (let j = 0; j < 94; j++) {
      const a = j * 2.39996 + i,
        u = Math.sin(a),
        v = Math.cos(a)
      const f = j / 94,
        size = r * (0.72 + 0.18 * Math.sin(j * 31))
      const base = p.length / 3
      const tilt = 0.18 + 0.53 * Math.cos(a * 3)
      for (const q of [0, 1])
        for (const side of [-1, 1]) {
          const w = r * (0.46 - 0.17 * f) + q * size
          p.push(
            x + u * w - side * v * size * 0.24,
            z + (f - 0.53) * h + q * size * tilt,
            -y + v * w + side * u * size * 0.24,
          )
          normal.push(0.72 * u, 0.62, 0.72 * v)
          uv.push(0.15 + 0.842 * q, 0.738 + 0.248 * side)
        }
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  const m = new T.MeshStandardMaterial({
    map: leaf,
    alphaMap: mask,
    alphaTest: 0.38,
    side: T.DoubleSide,
    roughness: 0.87,
    color: 0x9bb36d,
  })
  m.name = 'Sprays'
  const obj = new T.Mesh(geo, m)
  obj.receiveShadow = true
  return obj
}

export async function loadLandmarks(scene: T.Scene, buildings: Building[]) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const loaded = new Map<number, T.Group>()
  const night = { value: 0 }
  const panes: T.MeshStandardMaterial[] = []
  const lamps: T.MeshStandardMaterial[] = []
  await Promise.all(
    models.map(async ({ id, file, edge }) => {
      const b = buildings.find((h) => h.id === id)
      if (!b || b.points.length !== 4) return
      const [a, c] = b.points[edge - 1],
        [u, v] = b.points[edge]
      const root = (await loader.loadAsync(asset('world/' + file + '.glb'))).scene
      root.name = b.name || file
      for (const [x, z] of b.points) {
        root.position.x += x / 4
        root.position.z += z / 4
      }
      root.rotation.y = Math.atan2(c - v, u - a)
      root.updateMatrixWorld(true)
      const frame = { value: root.matrixWorld.clone().invert() }
      let crowns: number[] = []
      root.traverse((child) => {
        if (!(child instanceof T.Mesh)) return
        const m = child.material as T.MeshStandardMaterial
        child.castShadow = !m.transparent
        child.receiveShadow = true
        if (m.name === 'Warm' || m.name === 'Neon') lamps.push(m)
        if (child.userData.crowns) crowns = child.userData.crowns
        if (m.name === 'Window' || m.transparent) {
          m.envMapIntensity = m.transparent ? 1.58 : 1.04
          if (m.name === 'Shopfront') m.opacity = 0.31
          panes.push(m)
        }
        if (m.name === 'Stucco' || m.name === 'Stone' || m.name === 'Window' || m.name === 'Foliage') {
          // Keep the material coordinates in metres even with Meshopt's per-mesh quantization.
          m.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, {
              frame,
              night,
              grain: { value: wear },
              hotel: { value: file === 'koc' ? 1 : 0 },
              leafSurface: { value: m.name === 'Foliage' ? 1 : 0 },
              glazing: { value: m.name === 'Window' ? 1 : 0 },
            })
            shader.vertexShader =
              'uniform mat4 frame; varying vec3 wall;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\nwall=(frame*modelMatrix*vec4(position,1.)).xyz;',
              )
            shader.fragmentShader =
              `
          uniform sampler2D grain;
          uniform float hotel,night,leafSurface,glazing;
          varying vec3 wall;
          ` +
              shader.fragmentShader
                .replace(
                  '#include <color_fragment>',
                  `#include <color_fragment>
            vec2 st=vec2(wall.x+.831*wall.z,wall.y);
            vec3 mottling=texture2D(grain,st*vec2(.43,.063)).rgb;
            float pores=texture2D(grain,st*1.75).b;
            float base=1.-smoothstep(0.,.57+mottling.r*.53,wall.y);
            diffuseColor.rgb*=1.+(.18*mottling.g+.13*pores-.155-.27*base-.1*smoothstep(.61,.88,mottling.r))*(1.-glazing);
            if(leafSurface>.5)diffuseColor.rgb*=.38+1.01*texture2D(grain,st*2.5).g+.4*pores;
          `,
                )
                .replace(
                  '#include <emissivemap_fragment>',
                  `#include <emissivemap_fragment>
            float indoors=(1.-smoothstep(3.12,3.44,wall.y))*smoothstep(4.9,5.7,wall.z)*(1.-smoothstep(7.44,7.69,wall.z));
            totalEmissiveRadiance+=indoors*diffuseColor.rgb*vec3(.27,.25,.22);
            totalEmissiveRadiance+=glazing*(1.-night)*(diffuseColor.rgb*.51+vec3(.008,.012,.018));
            if(night>.0){
              float strip=abs(wall.x+11.06);
              strip=min(strip,min(abs(wall.x+7.77),abs(wall.x+4.33)));
              strip=min(strip,min(abs(wall.x+.235),min(abs(wall.x-3.12),abs(wall.x-6.15))));
              float glow=exp(-strip*4.)*smoothstep(7.45,8.54,wall.z)*step(3.5,wall.y)*step(wall.y,15.81);
              glow+=exp(-abs(wall.y-15.75)*3.)*smoothstep(7.4,8.8,wall.z);
              float shop=exp(-abs(wall.y-3.27)*.93)*smoothstep(5.,7.6,wall.z);
              float hedge=hotel*leafSurface*exp(-1.6*abs(wall.y-.92))*smoothstep(7.6,8.28,wall.z);
              totalEmissiveRadiance+=hedge*diffuseColor.rgb*vec3(.34,3.8,.25);
              float room=step(.62,fract(sin(dot(floor(wall.xy/vec2(3.56,3.25)),vec2(14.,31.)))*723.41));
              totalEmissiveRadiance+=night*vec3(1.,.62,.31)*(diffuseColor.rgb*(hotel*glow*2.2+shop*.82+glazing*room*1.37));
            }
          `,
                )
          }
        }
      })
      if (crowns.length) root.add(sprays(crowns))
      const seen = new Set<T.MeshStandardMaterial>()
      root.traverse((child) => {
        if (!(child instanceof T.Mesh)) return
        const m = child.material
        if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) return
        seen.add(m)
        if (m.name === 'Sprays') fadeAtDistance(m, 65, 91)
        else if (['Foliage', 'Metal', 'RailGlass'].includes(m.name)) fadeAtDistance(m, 175, 221)
        else fadeAtDistance(m, 540, 625)
      })
      loaded.set(id, root)
      scene.add(root)
    }),
  )
  return {
    loaded,
    panes,
    update(x: number, z: number, isNight: boolean) {
      night.value = isNight ? 1 : 0
      for (const m of lamps)
        m.emissiveIntensity = m.name === 'Neon' ? (night.value ? 6.1 : 0.65) : night.value ? 7 : 0.78
      for (const root of loaded.values()) {
        const distance = Math.hypot(root.position.x - x, root.position.z - z)
        root.visible = distance < 675
        if (root.visible)
          root.traverse((child) => {
            if (child instanceof T.Mesh) {
              child.castShadow = distance < 115 && !child.material.transparent
              child.visible =
                child.material.name === 'Sprays'
                  ? distance < 127
                  : distance < 262 || !['Foliage', 'Metal', 'RailGlass'].includes(child.material.name)
            }
          })
      }
    },
  }
}
