import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Doğu Karadeniz Cd, 4 June 2020. Utility hardware and painted kerb visible
// at https://www.mapillary.com/app/?pKey=817664549136094. Anchor spacing
// and wire sag are approximate. Do not extrapolate to other streets.
const poles = [
  [631, 141.3],
  [665, 157.84],
  [699, 174.37],
  [735, 191.88],
] as const
export function powerLine(scene: T.Scene) {
  const pieces: T.BufferGeometry[] = []
  const obstacles: { points: [number, number][]; height: number }[] = []
  const normal = new T.Vector3(0.437, 0, -0.899)
  const along = new T.Vector3(0.899, 0, 0.437)
  const up = new T.Vector3(0, 1, 0)
  function rod(a: T.Vector3, b: T.Vector3, r: number, color: number, top = r, sides = 6) {
    const delta = b.clone().sub(a)
    const g = new T.CylinderGeometry(top, r, delta.length(), sides)
    const tint = new T.Color(color)
    const paint = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < paint.count; i++) {
      const y = g.attributes.position.getY(i) + delta.length() * 0.5 + a.y
      const factor = 0.56 + 0.44 * Math.min(1, y / 0.84)
      paint.setXYZ(i, tint.r * factor, tint.g * factor, tint.b * factor)
    }
    g.setAttribute('color', paint)
    const radius = new Float32Array(paint.count)
    if (color === 0x28231f) radius.fill(r)
    g.setAttribute('cableRadius', new T.BufferAttribute(radius, 1))
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, delta.normalize()))
    const center = a.clone().lerp(b, 0.5)
    pieces.push(g.translate(center.x, center.y, center.z))
  }
  for (const [i, [x, z]] of poles.entries()) {
    const at = (u: number, y: number, v = 0) =>
      new T.Vector3(x, y, z).addScaledVector(normal, u).addScaledVector(along, v)
    obstacles.push({
      points: [
        [x - 0.14, z - 0.14],
        [x - 0.14, z + 0.14],
        [x + 0.14, z + 0.14],
        [x + 0.14, z - 0.14],
      ],
      height: 8.9,
    })
    rod(at(0, 0), at(0, 8.95), 0.15, 0x928775, 0.09, 9)
    rod(at(0, 0), at(0, 0.57), 0.177, 0x685e52)
    for (const y of [6.24, 7.39, 8.32]) rod(at(0, y), at(0, y + 0.086), 0.125, 0x544a3d)
    for (const y of [7.45, 8.39]) {
      rod(at(-0.78, y), at(0.78, y), 0.048, 0x393530)
      for (const s of [-1, 1]) rod(at(0, y - 0.51), at(0.57 * s, y), 0.023, 0x393530)
    }
    for (const [u, h, sag] of [
      [-0.64, 8.39, 1.02],
      [0, 8.98, 0.98],
      [0.64, 8.39, 1.04],
      [-0.62, 7.45, 1.19],
      [0.62, 7.45, 1.32],
      [0.16, 6.25, 1.66],
    ]) {
      rod(at(u, h), at(u, h + 0.18), 0.044, 0x392c22)
      rod(at(u, h + 0.07), at(u, h + 0.11), 0.079, 0x423931)
      if (!i) continue
      const [px, pz] = poles[i - 1]
      const start = at(u, h + 0.15),
        end = start.clone().add(new T.Vector3(px - x, 0, pz - z))
      let last = start
      for (let j = 1; j <= 14; j++) {
        const t = j / 14
        const current = start.clone().lerp(end, t)
        current.y -= 4 * sag * t * (1 - t)
        rod(last, current, h < 7 ? 0.022 : 0.014, 0x28231f, undefined, 4)
        last = current
      }
    }
  }
  const m = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 }),
  )
  // Keep the projected wire diameter close to one pixel, fading the
  // uncovered fraction into the haze. The shadow geometry stays unchanged.
  const viewport = new T.Vector4()
  const pixelHeight = { value: 1 }
  m.onBeforeRender = (renderer) => {
    pixelHeight.value = Math.max(1, renderer.getCurrentViewport(viewport).w)
  }
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.pixelHeight = pixelHeight
    shader.vertexShader =
      'uniform float pixelHeight; attribute float cableRadius; varying float coverageWire;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        coverageWire=1.;
        if(cableRadius>0.){
          float distanceZ=-(modelViewMatrix*vec4(position,1.)).z;
          float radius=max(cableRadius,min(.067,1.25*distanceZ/(pixelHeight*projectionMatrix[1][1])));
          transformed+=normal*(radius-cableRadius);
          coverageWire=cableRadius/radius;
        }
      `,
      )
    shader.fragmentShader =
      'varying float coverageWire;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #ifdef USE_FOG
        outgoingLight=mix(fogColor,outgoingLight,coverageWire);
      #endif
      #include <opaque_fragment>
    `,
      )
  }
  m.name = 'Doğu Karadeniz • elektrik hattı'
  m.castShadow = m.receiveShadow = true
  const g = new T.Group()
  g.add(m)
  scene.add(g)
  return obstacles
}

export const curbPaint = `
  // Local coordinate along the near-straight run. The wear mask breaks up
  // the alternating metre-long sections across both the top and side.
  vec2 pKerb=groundXZ-vec2(677.84,169.68);
  float alongKerb=dot(pKerb,vec2(.8994,.4374));
  float acrossKerb=dot(pKerb,vec2(.4374,-.8994));
  if(alongKerb > -58. && alongKerb < 68. && abs(acrossKerb-3.9)<.46){
    float joint=fract(alongKerb);
    float wear=smoothstep(0.0,.016,min(joint,1.-joint));
    wear*=smoothstep(.13,.36,diffuseColor.r);
    vec3 paint=fract(alongKerb*.5)>.5 ? vec3(1.49,1.69,1.95) : vec3(1.72,1.04,.14);
    diffuseColor.rgb*=mix(vec3(1.),paint,wear);
  }
`
