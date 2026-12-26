import * as T from 'three'

// One quad per droplet or tire contact segment. Only spawn parameters change on
// the CPU. The shaders move droplets and drain the tracks in world coordinates.
export function tireSpray(scene: T.Scene) {
  const clock = { value: 0 }
  const plane = new T.PlaneGeometry(1, 1)
  function pool(name: string, capacity: number, vertex: string, fragment: string) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setIndex(plane.index)
    geometry.setAttribute('position', plane.attributes.position)
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
    const b = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('origin', a)
    geometry.setAttribute('motion', b)
    geometry.instanceCount = 0
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock },
      vertexShader: `
        uniform float clock;
        attribute vec4 origin, motion;
        varying vec2 p;
        varying float seedOffset;
        varying float opacity;
        void main() {
          p=position.xy*2.;
          seedOffset=motion.w*37.;
          float age=clock-origin.w;
          ${vertex}
        }`,
      fragmentShader: `
        varying vec2 p;
        varying float seedOffset;
        varying float opacity;
        void main() {
          ${fragment}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.layers.set(7) // Main camera only. Neither the mirror nor the environment probe needs a copy.
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    let head = 0,
      changed = false,
      last = -10
    return {
      push(
        x: number,
        z: number,
        strength: number,
        time: number,
        u: number,
        v: number,
        w: number,
        seed: number,
      ) {
        a.setXYZW(head, x, z, strength, time)
        b.setXYZW(head, u, v, w, seed)
        head = (head + 1) % capacity
        if (geometry.instanceCount < capacity) geometry.instanceCount++
        changed = true
        last = clock.value
      },
      flush(life: number) {
        mesh.visible = clock.value - last < life
        if (changed) {
          a.needsUpdate = b.needsUpdate = true
          changed = false
        }
      },
      reset() {
        geometry.instanceCount = head = 0
        mesh.visible = false
        last = -10
      },
    }
  }
  const mist = pool(
    'Lastik • su spreyi',
    960,
    `
    float seed=motion.w;
    float fine=step(.44,seed);
    float life=mix(.18,.39,seed);
    float t=age/life;
    float h=.055+motion.y*age-4.905*age*age;
    if(t>=1. || h<=0.) { gl_Position=vec4(2.,2.,2.,1.); return; }
    vec2 ground=origin.xy+motion.xz*((1.-exp(-5.*age))*.2);
    vec4 view=modelViewMatrix*vec4(ground.x,h,ground.y,1.);
    float diameter=mix(.012+.041*seed,.095+1.3*age, fine);
    view.xy+=position.xy*diameter;
    opacity=origin.z*(1.-t)*(1.-t)*mix(.74,.29,fine)*smoothstep(.0,.06,h);
    gl_Position=projectionMatrix*view;
  `,
    `
    // Anchor flecks to each droplet cloud so they move with the wheel wake.
    vec3 h=fract(vec3(floor(p*19.+seedOffset),seedOffset)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    float fleck=fract((h.x+h.y)*h.z);
    float alpha=opacity*pow(max(0.,1.-dot(p,p)),2.)*(.44+.69*fleck+2.5*step(.935,fleck));
    gl_FragColor=vec4(.58,.69,.78,min(alpha,.8));
  `,
  )
  // Start/end contacts define adjacent strips. The third and fourth motion
  // components give the cross-wheel direction, including while steering.
  const tracks = pool(
    'Lastik • ıslak iz',
    768,
    `
    if(age>1.55) { gl_Position=vec4(2.,2.,2.,1.); return; }
    vec2 along=mix(origin.xy,motion.xy,position.y+.5);
    vec2 ground=along+motion.zw*p.x;
    opacity=origin.z*(1.-smoothstep(.03,1.55,age));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(ground.x,.009,ground.y,1.);
  `,
    `
    float edge=abs(p.x);
    float tread=.82+.18*cos(23.*p.x);
    float film=1.-smoothstep(.59,1.,edge);
    float ridge=smoothstep(.63,.84,edge)*(1.-smoothstep(.84,1.,edge));
    gl_FragColor=vec4(mix(vec3(.018,.022,.026),vec3(.32,.37,.39),ridge),
                      opacity*(film*tread+.14*ridge));
  `,
  )
  // Dry rubber persists independently of rain. The bounded ring is only
  // written during rear slip, never on a stationary or teleported car.
  const rubber = pool(
    'Lastik • kayma izi',
    1536,
    `
    if(age>35.) { gl_Position=vec4(2.,2.,2.,1.); return; }
    vec2 ground=mix(origin.xy,motion.xy,position.y+.5)+motion.zw*p.x;
    opacity=origin.z*(1.-smoothstep(16.,35.,age));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(ground.x,.006,ground.y,1.);
  `,
    `
    float tread=.74+.26*cos(p.x*21.);
    gl_FragColor=vec4(.009,.009,.01,opacity*tread*(1.-smoothstep(.73,1.,abs(p.x))));
  `,
  )
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((corner) => ({
    name: 'Knuckle' + corner,
    offset: new T.Vector3(),
    previous: new T.Vector3(),
    side: corner[1] === 'L' ? -1 : 1,
    remainder: 0,
  }))
  const here = new T.Vector3(),
    right = new T.Vector3(),
    forward = new T.Vector3()
  let car: T.Group | null = null
  let valid = false
  return (root: T.Group, dt: number, speed: number, weather: number, quality: number, slip = 0) => {
    if (dt <= 0) return
    clock.value += dt
    const pace = Math.abs(speed)
    const changed = car !== root
    if (changed || dt > 0.15) {
      mist.reset()
      tracks.reset()
      valid = false
      if (changed) {
        car = root
        for (const w of wheels) {
          const hub = root.getObjectByName(w.name)
          if (!hub) throw new Error('Tekerlek merkezi eksik • ' + w.name)
          w.offset.copy(hub.position).y = 0
        }
      }
      rubber.reset()
    }
    right.set(1, 0, 0).applyQuaternion(root.quaternion)
    forward.set(0, 0, speed < 0 ? 1 : -1).applyQuaternion(root.quaternion)
    const water = weather === 2 ? 1 : weather === 0 ? 0.53 : 0
    const lift = T.MathUtils.smoothstep(pace, 2, 30)
    const spacing = quality === 2 ? 0.145 : quality === 1 ? 0.05 : 0.076
    for (const w of wheels) {
      here.copy(w.offset).applyQuaternion(root.quaternion).add(root.position)
      const from = w.previous
      const distance = from.distanceTo(here)
      if (!valid || pace < 0.55 || distance > 1 + 2 * pace * dt) {
        from.copy(here)
        w.remainder = 0
        continue
      }
      if (distance < 0.075) continue
      const lateral = ((from.z - here.z) / distance) * 0.156
      const longitudinal = ((here.x - from.x) / distance) * 0.156
      if (w.name.startsWith('KnuckleR') && slip > 0.26 && pace > 3)
        rubber.push(
          from.x,
          from.z,
          slip * 0.49 * (1 - 0.83 * water),
          clock.value,
          here.x,
          here.z,
          lateral * 0.84,
          longitudinal * 0.84,
        )
      if (water)
        tracks.push(
          from.x,
          from.z,
          water * (0.115 + 0.085 * lift),
          clock.value,
          here.x,
          here.z,
          lateral,
          longitudinal,
        )
      if (lift > 0 && water) {
        const step = spacing * (1.33 - 0.33 * water)
        for (let d = step - (w.remainder % step); d <= distance; d += step) {
          const t = d / distance
          const jitter = (Math.random() - 0.5) * 0.22
          const out = w.side * (0.4 + 3.8 * Math.random()) * (0.25 + 0.75 * lift)
          const carry = pace * (Math.random() * 0.17 - 0.025)
          mist.push(
            from.x + (here.x - from.x) * t + right.x * jitter,
            from.z + (here.z - from.z) * t + right.z * jitter,
            (water * Math.sqrt(lift) * spacing) / 0.085,
            clock.value - (1 - t) * dt,
            out * right.x + carry * forward.x,
            (0.72 + Math.random() * 3.45) * (0.35 + 0.65 * lift),
            out * right.z + carry * forward.z,
            Math.random(),
          )
        }
        w.remainder = (w.remainder + distance) % step
      }
      from.copy(here)
    }
    valid = true
    mist.flush(0.39)
    tracks.flush(1.55)
    rubber.flush(35)
  }
}
