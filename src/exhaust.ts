import * as T from 'three'

// Approximate lip centres in local metres, measured against each GLB.
// Each port emits separately, including the Scirocco's left-only pair.
type Port = readonly [x: number, y: number, z: number]
const pair = (x: number, y: number, z: number): Port[] => [
  [-x, y, z],
  [x, y, z],
]
const tips: Record<string, Port[]> = {
  mercedes: [...pair(0.457, 0.296, 2.376), ...pair(0.573, 0.296, 2.352)],
  bmw: [...pair(0.29, 0.307, 2.45), ...pair(0.378, 0.307, 2.441)],
  scirocco: [
    [-0.43, 0.259, 1.98],
    [-0.35, 0.259, 1.98],
  ],
  porsche: pair(0.474, 0.39, 2.137),
  aventador: [...pair(0.13, 0.331, 2.205), ...pair(0.05, 0.331, 2.205)],
  ferrari: [...pair(0.63, 0.335, 2.08), ...pair(0.725, 0.335, 2.065)],
}

export function createExhaust(scene: T.Scene) {
  const clock = { value: 0 }
  const plane = new T.PlaneGeometry()
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.attributes.position)
  const capacity = 64
  const buffer = () =>
    new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  const source = buffer(),
    drift = buffer()
  geometry.setAttribute('source', source)
  geometry.setAttribute('drift', drift)
  geometry.instanceCount = 0
  const material = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float clock;
      attribute vec4 source,drift;
      varying vec2 vLocal;
      varying float vAlpha,vAge,vSeed;
      void main(){
        float age=clock-source.w;
        vSeed=drift.w;
        vAge=age/(.61+.46*vSeed);
        if(vAge>=1.) {gl_Position=vec4(2.,2.,2.,1.); return;}
        // The jet slows rapidly as it mixes with the air. Ambient wind
        // then carries it away, independent of subsequent car rotation.
        vec3 centre=source.xyz;
        centre.xz+=drift.xy*(1.-exp(-3.9*age))/3.9;
        centre.xz+=vec2(.25+.2*vSeed,.11)*age*age;
        centre.y+=age*(.03+.07*vSeed+.245*age);
        vec4 eye=modelViewMatrix*vec4(centre,1.);
        eye.xy+=position.xy*(.085+age*(.48+.36*vSeed));
        vLocal=position.xy*2.;
        vAlpha=drift.z*smoothstep(.0,.095,age)*(1.-smoothstep(.09,1.,vAge));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 vLocal;
      varying float vAlpha,vAge,vSeed;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=vLocal*2.+vSeed*37.-vec2(.4,1.4)*vAge;
        float cloud=noise(p)*.7+noise(p*2.4)*.3;
        float edge=max(0.,1.-dot(vLocal,vLocal));
        float alpha=edge*edge*vAlpha*smoothstep(.12,.77,cloud);
        gl_FragColor=vec4(.73,.78,.83,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Egzoz • yoğuşma'
  mesh.layers.set(7)
  mesh.visible = mesh.frustumCulled = false
  scene.add(mesh)
  const jets = new T.InstancedMesh(
    new T.ConeGeometry(0.033, 1, 10).rotateX(Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xff9646,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    4,
  )
  jets.layers.set(7)
  jets.frustumCulled = jets.visible = false
  scene.add(jets)
  const transform = new T.Matrix4()
  const scale = new T.Vector3()
  const previous = new T.Vector3(),
    position = new T.Vector3(),
    rear = new T.Vector3()
  let car: T.Group | undefined,
    body: T.Object3D | undefined,
    head = 0,
    last = -10,
    next = 0
  return (
    root: T.Group,
    id: string,
    dt: number,
    speed: number,
    throttle: number,
    weather: number,
    quality: number,
    running = true,
    pop = 0,
  ) => {
    if (dt <= 0) return
    clock.value += dt
    if (car !== root || dt > 0.15 || previous.distanceTo(root.position) > 1 + 2 * Math.abs(speed) * dt) {
      car = root
      body = root.getObjectByName('Body')?.parent ?? undefined
      geometry.instanceCount = head = 0
      last = -10
      next = 0
    }
    previous.copy(root.position)
    mesh.visible = clock.value - last < 1.07
    const ports = tips[id]
    jets.visible = !!ports && running && pop > 0.08
    if (jets.visible) {
      const length = 0.13 * pop
      jets.count = ports.length
      jets.material.opacity = pop
      scale.set(pop, length, pop)
      ports.forEach(([x, y, z], i) => {
        position.set(x, y, z + length * 0.5)
        if (body && body !== root) position.applyQuaternion(body.quaternion).add(body.position)
        position.applyQuaternion(root.quaternion).add(root.position)
        jets.setMatrixAt(i, transform.compose(position, root.quaternion, scale))
      })
      jets.instanceMatrix.needsUpdate = true
    }
    if (!running) return
    // Condensation disperses quickly with airflow. Avoid emitting
    // individual detached puffs behind a car already at road speed.
    const air = 1 - T.MathUtils.smoothstep(Math.abs(speed), 1.2, 9)
    if (!ports || air <= 0) return
    next -= dt
    if (next > 0) return
    const gap = (quality === 2 ? 0.142 : quality === 1 ? 0.078 : 0.096) * (0.86 + 0.28 * Math.random())
    next = Math.max(0, next + gap)
    const moisture = weather === 1 ? 0.42 : weather === 2 ? 1 : 0.8
    const strength =
      air * moisture * (0.077 + 0.025 * throttle) * Math.sqrt(gap / 0.08) * Math.sqrt(2 / ports.length)
    rear.set(0, 0, 1).applyQuaternion(root.quaternion)
    for (const [x, y, z] of ports) {
      position.set(x, y, z)
      if (body && body !== root) position.applyQuaternion(body.quaternion).add(body.position)
      position.applyQuaternion(root.quaternion).add(root.position)
      const jet = 1.2 + 0.73 * Math.random() + 1.55 * throttle - speed
      const lateral = (Math.random() - 0.5) * 0.52
      source.setXYZW(head, position.x, position.y, position.z, clock.value)
      drift.setXYZW(
        head,
        jet * rear.x + lateral * rear.z,
        jet * rear.z - lateral * rear.x,
        strength,
        Math.random(),
      )
      head = (head + 1) % capacity
      if (geometry.instanceCount < capacity) geometry.instanceCount++
    }
    source.needsUpdate = drift.needsUpdate = true
    mesh.visible = true
    last = clock.value
  }
}
