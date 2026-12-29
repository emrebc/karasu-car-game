import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// The Scirocco rotor is baked into the turning wheel but has no separate
// caliper in the asset. Mount a floating casting on the stationary upright.
function floatingCaliper(hub: T.Group, side: number) {
  const front = hub.position.z < 0
  const casting = new T.MeshStandardMaterial({ color: 0xac2021, roughness: 0.32, metalness: 0.34 })
  const housing = new T.Mesh(new RoundedBoxGeometry(0.049, 0.163, 0.068, 2, 0.016), casting)
  housing.name = 'Fren • kaliper'
  housing.position.set(side * 0.024, 0.008, front ? 0.145 : -0.145)
  housing.rotation.x = front ? -0.085 : 0.085
  housing.receiveShadow = true
  const clip = new T.Mesh(
    new RoundedBoxGeometry(0.009, 0.096, 0.021, 1, 0.004),
    new T.MeshStandardMaterial({ color: 0x383a3b, metalness: 0.7, roughness: 0.37 }),
  )
  clip.position.set(side * 0.026, 0, 0.001)
  housing.add(clip)
  hub.add(housing)
}

// Project only the outer alloy onto the hub plane. This uses each model's
// actual spoke geometry and leaves the drilled rotor and brake fixed behind it.
function silhouette(spinner: T.Group, hub: T.Group, radius: number, side: number) {
  const size = 192
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const path = new Path2D()
  const blend = { value: 0 }
  const p = new T.Vector3()
  const centre = hub.position
  let outer = 0
  spinner.traverse((o) => {
    if (!(o instanceof T.Mesh) || !['alloy', 'dark', 'metal', 'blackTrim'].includes(o.userData.finishKey))
      return
    const g = o.geometry as T.BufferGeometry
    const pos = g.attributes.position
    const index = g.index
    if (!index) return
    const xy = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(centre)
      xy[i * 3] = p.x * side
      xy[i * 3 + 1] = (1 + p.z / radius) * size * 0.5
      xy[i * 3 + 2] = (1 - p.y / radius) * size * 0.5
      outer = Math.max(outer, p.x * side)
    }
    // Fade the sharp spokes out under the exposure, leaving the original
    // centre cap, barrel, sidewall, hub and inner rotor untouched.
    const local = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      local[i * 3] = xy[i * 3]
      local[i * 3 + 1] = xy[i * 3 + 1] / size - 0.5
      local[i * 3 + 2] = xy[i * 3 + 2] / size - 0.5
    }
    g.setAttribute('hubPoint', new T.BufferAttribute(local, 3))
    const m = (o.material = o.material.clone() as T.MeshStandardMaterial)
    m.customProgramCacheKey = () => 'spokeMask'
    m.onBeforeCompile = (s) => {
      s.uniforms.spokeBlend = blend
      s.vertexShader =
        'attribute vec3 hubPoint; varying vec3 hubLocal;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhubLocal=hubPoint;')
      s.fragmentShader =
        'varying vec3 hubLocal; uniform float spokeBlend;\n' +
        s.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
      #include <clipping_planes_fragment>
      float rr=length(hubLocal.yz);
      if(spokeBlend>0.&&rr>.108&&rr<.461&&hubLocal.x>.039){
        float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        if(d<spokeBlend)discard;
      }
    `,
        )
    }
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i) * 3,
        b = index.getX(i + 1) * 3,
        d = index.getX(i + 2) * 3
      if ((xy[a] + xy[b] + xy[d]) / 3 < 0.043) continue
      const cross =
        (xy[b + 1] - xy[a + 1]) * (xy[d + 2] - xy[a + 2]) - (xy[b + 2] - xy[a + 2]) * (xy[d + 1] - xy[a + 1])
      if (Math.abs(cross) < 0.02) continue
      const j = cross > 0 ? b : d,
        k = cross > 0 ? d : b
      path.moveTo(xy[a + 1], xy[a + 2])
      path.lineTo(xy[j + 1], xy[j + 2])
      path.lineTo(xy[k + 1], xy[k + 2])
    }
  })
  // fill() closes each triangular subpath implicitly. Explicit closePath()
  // repeatedly scans the growing path on dense wheels in Chromium.
  ctx.fillStyle = 'white'
  ctx.fill(path)
  const map = new T.CanvasTexture(c)
  return { map, outer, blend }
}

export function runningGear(hub: T.Group, id: string) {
  const side = Math.sign(hub.position.x)
  const spinner = hub.children[0] as T.Group
  if (id === 'scirocco') floatingCaliper(hub, side)
  const radius =
    hub.position.y * (id === 'porsche' ? 0.721 : id === 'scirocco' ? 0.846 : id === 'bmw' ? 0.828 : 0.799)
  const { map, outer, blend } = silhouette(spinner, hub, radius, side)
  const sweep = { value: 0 }
  const material = new T.MeshStandardMaterial({
    name: 'Jant • pozlama',
    color: id === 'scirocco' ? 0x848589 : 0xbfc1c6,
    metalness: 0.8,
    roughness: 0.34,
    transparent: true,
    depthWrite: false,
    map,
  })
  material.onBeforeCompile = (s) => {
    s.uniforms.exposure = sweep
    s.fragmentShader =
      'uniform float exposure;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
   vec2 p=vMapUv-.5;
   float r=length(p);
   float weight=0.;
   for(int i=-8;i<=8;i++){
     float theta=exposure*float(i)*.0625,c=cos(theta),s=sin(theta);
     weight+=(9.-abs(float(i)))*texture2D(map,.5+mat2(c,s,-s,c)*p,1.).a;
   }
   diffuseColor.a*=min(1.,1.28*weight/81.)*smoothstep(.075,.116,r)*(1.-smoothstep(.46,.50,r));
  `,
      )
  }
  // Local +U follows body Z on either side of the car.
  const g = new T.CircleGeometry(radius, 48).rotateY((side * Math.PI) / 2)
  if (side > 0)
    for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setX(i, 1 - g.attributes.uv.getX(i))
  const blur = new T.Mesh(g, material)
  blur.position.x = side * (outer + 0.001)
  blur.visible = false
  blur.receiveShadow = true
  spinner.add(blur)
  let angle = 0
  return (speed: number, dt: number, locked: boolean) => {
    const omega = locked ? 0 : speed / hub.position.y
    angle = (angle - omega * dt) % (Math.PI * 2)
    spinner.rotation.x = angle
    // Shutter stays independent of the simulation and display frame rates.
    sweep.value = Math.min(0.65, Math.abs(omega) * 0.0051)
    const amount = T.MathUtils.smoothstep(sweep.value, 0.026, 0.3)
    blur.visible = amount > 0.001
    material.opacity = amount
    blend.value = amount
  }
}
