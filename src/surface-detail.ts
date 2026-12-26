import * as T from 'three'

// One tile, one filtered read. RG contain signed tangent slopes, B the
// microsurface roughness, A the larger moisture-retaining irregularities.
// All four channels are linear data. Wrap derivatives across the tile seam.
function makeDetailMap() {
  const n = 256
  const h = new Float32Array(n * n)
  const pores = new Float32Array(n * n)
  let seed = 42581
  for (let count = 4; count <= n; count *= 2) {
    const samples = Float32Array.from({ length: count * count }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296 - 0.5
    })
    const at = (x: number, y: number) => samples[(y % count) * count + (x % count)]
    for (let i = 0; i < h.length; i++) {
      const u = ((i % n) * count) / n
      const v = (Math.floor(i / n) * count) / n
      const x = Math.floor(u),
        y = Math.floor(v)
      const a = T.MathUtils.smoothstep(u - x, 0, 1)
      const b = T.MathUtils.smoothstep(v - y, 0, 1)
      const value = T.MathUtils.lerp(
        T.MathUtils.lerp(at(x, y), at(x + 1, y), a),
        T.MathUtils.lerp(at(x, y + 1), at(x + 1, y + 1), a),
        b,
      )
      if (count <= 16) pores[i] += value
      else h[i] += value
    }
  }
  const data = new Uint8Array(n * n * 4)
  const byte = (value: number) => Math.round(255 * T.MathUtils.clamp(value, 0, 1))
  for (let i = 0; i < h.length; i++) {
    const x = i % n,
      row = i - x
    const dx = h[row + ((x + n - 1) % n)] - h[row + ((x + 1) % n)]
    const dy = h[(i + h.length - n) % h.length] - h[(i + n) % h.length]
    data[i * 4] = byte(0.5 + dx * 0.48)
    data[i * 4 + 1] = byte(0.5 + dy * 0.48)
    data[i * 4 + 2] = byte(0.5 + h[i] * 0.31 + pores[i] * 0.33)
    data[i * 4 + 3] = byte(0.5 + pores[i] * 0.48)
  }
  return linearTile(data, n, 'Karasu • mikro normal ve pürüzlülük')
}

// Rain beads on 43 cm of paint or glass. Signed slopes fade to zero at the
// footprint edge; filtering the tile also filters the normal at a distance.
// The B channel offsets the lifetime independently for each droplet.
function makeBeads() {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = 128
  let seed = 547
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 420; i++) {
    const u = random() * n,
      v = random() * n
    const radius = 1.2 + random() ** 3 * 3.7
    const phase = Math.floor(random() * 256)
    const stretch = 1 + random() * 0.35
    for (let y = Math.floor(v - radius * stretch); y <= v + radius * stretch; y++) {
      for (let x = Math.floor(u - radius); x <= u + radius; x++) {
        const dx = (x - u) / radius,
          dy = (y - v) / (radius * stretch)
        const r2 = dx * dx + dy * dy
        if (r2 >= 1) continue
        const a = 1 - T.MathUtils.smoothstep(r2, 0.52, 1)
        const j = 4 * (((y + n) % n) * n + ((x + n) % n))
        if (data[j + 3] > a * 255) continue
        data[j] = 128 + Math.round(dx * a * 127)
        data[j + 1] = 128 + Math.round(dy * a * 127)
        data[j + 2] = phase
        data[j + 3] = Math.round(a * 255)
      }
    }
  }
  return linearTile(data, n, 'Karasu • yağmur damlaları')
}
function linearTile(data: Uint8Array<ArrayBuffer>, n: number, name: string) {
  const map = new T.DataTexture(data, n, n)
  map.name = name
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

const detailMap = { value: makeDetailMap() }
const beads = { value: makeBeads() }
const rainTime = { value: 0 }
const studioConditions = { value: new T.Vector2(0, 1) }
let lastSurfaceTime = 0
const conditions = { value: new T.Vector2(0.68, 1) }
export function setSurfaceConditions(weather: number, quality: number, slow: boolean, t = 0) {
  rainTime.value = t
  const target = quality === 2 ? 0 : slow && quality !== 1 ? 0.5 : 1
  const blend = 1 - Math.exp(-3 * Math.max(0, t - lastSurfaceTime))
  lastSurfaceTime = t
  conditions.value.set(
    weather === 1 ? 0 : weather === 2 ? 1 : 0.68,
    quality === 2 ? 0 : conditions.value.y + (target - conditions.value.y) * blend,
  )
}

// Repeat per metre, slope amplitude, roughness range, rain response.
// Preserve authored normal maps, notably the OpenGL asphalt normals.
function profile(m: T.MeshStandardMaterial, name: string, vehicle: boolean) {
  if (m.name === 'bodyPaint') return new T.Vector4(6, 0.012, 0.042, 0)
  if (m.transparent || m.roughness < 0.16) return new T.Vector4(0.45, 0.006, 0.032, 0)
  if (m.metalness > 0.4) return new T.Vector4(4, 0.021, 0.075, 0)
  if (vehicle) return new T.Vector4(3.5, 0.053, 0.11, 0)
  if (m.normalMap || m.bumpMap) return new T.Vector4(0.36, 0, 0.17, 0.85)
  if (m.alphaTest || name === 'Ağaç • dal') return new T.Vector4(1.7, 0.11, 0.13, 0.34)
  if (name.startsWith('Yalı •') || name === 'Karasu • kumsal')
    return new T.Vector4(0.55, 0.14, 0.17, m.roughness < 0.5 ? 0 : 0.8)
  return new T.Vector4(0.7, 0.11, 0.22, 0.42)
}

const seen = new WeakSet<T.Material>()
const foliage = new WeakMap<T.MeshLambertMaterial, T.MeshStandardMaterial>()
function physicallyLit(source: T.Material) {
  if (!(source instanceof T.MeshLambertMaterial)) return source
  let m = foliage.get(source)
  if (!m) {
    // Preserve the alpha test, vertex tint, two-sided transmission and wind.
    m = new T.MeshStandardMaterial({
      color: source.color,
      map: source.map,
      alphaTest: source.alphaTest,
      alphaMap: source.alphaMap,
      alphaToCoverage: source.alphaToCoverage,
      vertexColors: source.vertexColors,
      side: source.side,
      roughness: 0.88,
      metalness: 0,
    })
    m.onBeforeCompile = source.onBeforeCompile
    foliage.set(source, m)
  }
  return m
}

function finish(source: T.Material, mesh: T.Mesh, vehicle: boolean, outdoors: boolean) {
  const m = physicallyLit(source)
  // Sky, water, light emitters and projected shadow masks own their shaders.
  if (!(m instanceof T.MeshStandardMaterial) || seen.has(m)) return m
  seen.add(m)
  if (vehicle && outdoors) m.userData.exterior = true
  const asphalt = m.map?.name === 'worn_asphalt_Diffuse' || m.map?.name === 'asphalt'
  const packed = m.normalMap?.name.endsWith('-surface')
  // Linear RG slopes and B roughness share one lookup. Reconstruct positive Z
  // after filtering to retain tangent-space energy at grazing angles.
  const normalChunk = packed
    ? `
    vec3 scan = texture2D(normalMap,vNormalMapUv).rgb;
    #ifdef ROAD_SPLICE
      scan=mix(scan,texture2D(normalMap,secondUV).rgb,splice);
    #endif
    vec2 xy = scan.rg*2.-1.;
    normal = normalize(tbn * vec3(xy*normalScale,sqrt(max(.001,1.-dot(xy,xy)))));
    roughnessFactor = clamp(roughnessFactor + (scan.b-.89)*.72,.15,1.);
  `
    : '#include <normal_fragment_maps>'
  const response = profile(m, mesh.name, vehicle)
  const rain =
    vehicle &&
    outdoors &&
    m instanceof T.MeshPhysicalMaterial &&
    (m.name === 'bodyPaint' || (m.transparent && m.opacity > 0.45))
  if (rain) response.w = m.transparent ? 0.18 : 0.42
  const original = m.onBeforeCompile.bind(m)
  const base = m.customProgramCacheKey()
  m.customProgramCacheKey = () =>
    base + (packed ? '-scan-' : '-surface-') + (asphalt ? 'road' : rain ? 'beads' : vehicle ? 'car' : 'world')
  m.onBeforeCompile = (shader, renderer) => {
    original(shader, renderer)
    Object.assign(shader.uniforms, {
      surfaceConditions: vehicle && !outdoors ? studioConditions : conditions,
      surfaceDetail: detailMap,
      surfaceResponse: { value: response },
    })
    if (rain) {
      shader.uniforms.rainBeads = beads
      shader.uniforms.rainTime = rainTime
    }
    if (asphalt) {
      // Existing normal map and wear channels remain registered to the road,
      // including shared boundary pavement, with no extra texture sample.
      shader.fragmentShader =
        'uniform vec2 surfaceConditions;\n' +
        shader.fragmentShader.replace('#include <normal_fragment_maps>', normalChunk).replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        float aggregate = dot(grains,vec3(.16,.29,.55))-.5;
        float polished = clamp(contact.g,0.,1.);
        float damp = surfaceConditions.x * clamp(.85+.42*(deposits-.5)+.18*contact.b,.4,1.);
        roughnessFactor = clamp(roughnessFactor + .24*aggregate - .062*polished - damp*.34, .21,.94);
      `,
        )
      return
    }
    // Use metric object coordinates, even on quantized meshes without UVs.
    // The texture stays attached to each wheel, never to the camera.
    shader.vertexShader =
      'varying vec2 detailCoord;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 detailP=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      detailCoord=vec2(detailP.x + .71*detailP.y,detailP.z - .63*detailP.y);
    `,
      )
    shader.fragmentShader =
      `
    ${rain ? 'uniform sampler2D rainBeads; uniform float rainTime;' : ''}
    uniform sampler2D surfaceDetail;
    uniform vec2 surfaceConditions;
    uniform vec4 surfaceResponse;
    varying vec2 detailCoord;
    ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      ${normalChunk}
      ${rain ? 'vec3 beadOffset=vec3(0.); float beadFilm=0.;' : ''}
      float microRange=surfaceConditions.y;
      float microWeight=1.-smoothstep(9.,48.,vViewPosition.z);
      float surfaceWet=surfaceConditions.x*surfaceResponse.w;
      if(microRange>0.){
        vec4 detail=texture2D(surfaceDetail,detailCoord*surfaceResponse.x);
        vec3 tx=cross(dFdy(-vViewPosition),normal);
        vec3 ty=cross(normal,dFdx(-vViewPosition));
        vec2 dU=dFdx(detailCoord);
        vec2 dV=dFdy(detailCoord);
        vec3 axisX=tx*dU.x+ty*dV.x;
        vec3 axisY=tx*dU.y+ty*dV.y;
        float amplitude=inversesqrt(max(1.e-18,max(dot(axisX,axisX),dot(axisY,axisY))));
        vec2 slope=(detail.rg*2.-1.)*surfaceResponse.y*microWeight*microRange;
        ${
          rain
            ? `
        if(surfaceConditions.x>0.){
          vec4 bead=texture2D(rainBeads,detailCoord/.43);
          float fresh=smoothstep(.7,.99,surfaceConditions.x);
          float exposure=smoothstep(-.32,.45,dot(normal,viewMatrix[1].xyz));
          float decay=mix(.23,.79+.21*sin(rainTime*1.55+bead.b*6.283185),fresh);
          float presence=microRange*microWeight*mix(.32,1.,exposure)*decay;
          vec2 rise=(bead.rg-vec2(128./255.))*presence;
          beadOffset=(axisX*rise.x+axisY*rise.y)*amplitude;
          beadFilm=bead.a*presence;
          slope+=rise*.46;
          diffuseColor.rgb*=1.-beadFilm*.15;
        }
        `
            : ''
        }
        normal=normalize(normal+(axisX*slope.x+axisY*slope.y)*amplitude);
        roughnessFactor+=(detail.b-.5)*surfaceResponse.z*microWeight;
        surfaceWet*=1.+(detail.a-.5)*.46;
      }
      diffuseColor.rgb*=1.-.17*surfaceWet;
      roughnessFactor=clamp(roughnessFactor*(1.-.36*surfaceWet),.045,1.);
    `,
      )
    if (rain) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <clearcoat_normal_fragment_maps>',
          `
        #include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatNormal=normalize(clearcoatNormal+beadOffset);
        #endif
      `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness=max(.055,material.clearcoatRoughness*(1.-.38*surfaceWet-.21*beadFilm));
        #endif
      `,
        )
    }
  }
  m.needsUpdate = true
  return m
}

const watched = new WeakSet<T.Scene>()
function prepare(root: T.Object3D) {
  const outdoors = root.parent instanceof T.Scene && watched.has(root.parent)
  const vehicle = root.children.some((child) => child.name === 'KnuckleFL')
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.material = Array.isArray(o.material)
      ? o.material.map((m) => finish(m, o, vehicle, outdoors))
      : finish(o.material, o, vehicle, outdoors)
  })
}
export function applySurfaceDetail(root: T.Object3D) {
  if (!(root instanceof T.Scene)) return prepare(root)
  if (watched.has(root)) return
  watched.add(root)
  root.children.forEach(prepare)
  // City tiles are assembled off-scene then attached as complete groups.
  root.addEventListener('childadded', ({ child }) => prepare(child))
}
