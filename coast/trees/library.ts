import * as T from 'three'

type Range = [number, number]
type ImageLevel = [number, number, number]
type MeshData = { xyz: Range; norm: Range; tint: Range; tex: Range; flex: Range; index: Range }
type Entry = {
  id: string
  name: string
  radius: number
  height: number
  geometry: [MeshData, MeshData][]
  atlas: ImageLevel[]
  leaf: ImageLevel[]
  bark: ImageLevel[]
  normal: ImageLevel[]
}

type Clock = { value: number }
type Pair = readonly [T.BufferGeometry | null, T.BufferGeometry]

// Species are design estimates, never inferred identities of particular trees.
// Only the height supplied by the canopy layer affects the actual tree size.
export function speciesIndex({
  kind,
  x,
  z,
  chm,
}: {
  kind: 'tree' | 'bush'
  x: number
  z: number
  chm?: number
}) {
  const key = Math.imul(Math.round(x * 100), 19349663) ^ Math.imul(Math.round(z * 100), 73856093)
  const t = (Math.imul(key ^ (key >>> 16), 1597334677) >>> 0) / 4294967296
  if (kind === 'bush') return t < 0.48 ? 3 : 4
  // Approximate the direction of the coast for a belt of evergreens. Keep
  // plane trees and lindens more frequent in the inland residential streets.
  const pine = z < 0.5 * x - 46 ? 0.43 : chm ? 0.35 : 0.22
  return t < pine ? 1 : t < 0.54 + 0.46 * pine ? 0 : 2
}

function proxy(radius: number, height: number) {
  const g = new T.BufferGeometry()
  const pos: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let panel = 0; panel < 3; panel++) {
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const r = (a * 2 - 1) * radius
      if (panel === 0) pos.push(r, height * b, 0)
      if (panel === 1) pos.push(0, height * b, r)
      if (panel === 2) pos.push(r, height * 0.64, radius * (1 - 2 * b))
      // The top view fills in the canopy for aerial cameras.
      normal.push(0, 1, 0)
      uv.push(((panel % 2) + a) * 0.5, (Math.floor(panel * 0.5) + b) * 0.5)
    }
    const i = panel * 4
    index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

// Decode a local build-time payload once. There are no asset requests in the
// frame loop, and no TreeGen editor or generator code in the shipped scene.
export async function loadGrove(base64: string) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  const end = new Uint8Array(buffer).indexOf(10)
  const { name, version, revision, manifest } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 0, end)),
  ) as {
    name: string
    version: string
    revision: string
    manifest: Entry[]
  }
  if (name !== 'threejs-tree-gen' || version !== '2.28.0' || revision !== T.REVISION || manifest.length !== 5)
    throw Error('Ağaç katmanı sürümü uyumsuz')
  const start = end + 1
  const wide = ([offset, count]: Range) => buffer.slice(start + offset, start + offset + count * 2)
  const bytesAt = ([offset, count]: Range) => new Uint8Array(buffer, start + offset, count)
  function image(name: string, levels: ImageLevel[], bark = false, normal = false) {
    const [base, ...rest] = levels.map(([size, off, count]) => ({
      data: bytesAt([off, count]),
      width: size,
      height: size,
    }))
    const map = new T.DataTexture(base.data, base.width, base.height)
    map.name = name
    if (!normal) map.colorSpace = T.SRGBColorSpace
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.anisotropy = 4
    if (bark) {
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.generateMipmaps = true
    } else {
      map.generateMipmaps = false
      map.mipmaps = [base, ...rest]
    }
    map.needsUpdate = true
    return map
  }
  function geometry(data: MeshData, leaf: boolean) {
    const g = new T.BufferGeometry()
    const xyz = Float32Array.from(new Int16Array(wide(data.xyz)), (v) => v / 3000)
    const uv = Float32Array.from(new Uint16Array(wide(data.tex)), (v) => T.DataUtils.fromHalfFloat(v))
    const normals = new Int8Array(buffer, start + data.norm[0], data.norm[1])
    g.setAttribute('position', new T.BufferAttribute(xyz, 3))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute(
      'color',
      new T.BufferAttribute(
        Float32Array.from(bytesAt(data.tint), (v) => v / 128),
        3,
      ),
    )
    if (leaf) g.setAttribute('leafFlex', new T.BufferAttribute(bytesAt(data.flex), 1, true))
    g.setIndex(new T.BufferAttribute(new Uint16Array(wide(data.index)), 1))
    g.computeBoundingSphere()
    return g
  }
  return manifest.map((p) => {
    const mesh = ([wood, leaf]: [MeshData, MeshData]): Pair => [geometry(wood, false), geometry(leaf, true)]
    const levels: Pair[] = [[null, proxy(p.radius, p.height)], mesh(p.geometry[1]), mesh(p.geometry[0])]
    const bark = new T.MeshStandardMaterial({
      name: p.name + ' · kabuk',
      vertexColors: true,
      map: image(p.id + ' bark', p.bark, true),
      normalMap: image(p.id + ' relief', p.normal, true, true),
      normalScale: new T.Vector2(0.58, 0.58),
      roughness: 0.89,
      side: T.DoubleSide,
    })
    const leaf = image(p.id + ' leaves', p.leaf)
    const atlas = image(p.id + ' silhouette', p.atlas)
    return { name: p.name, levels, bark, leaf, atlas }
  })
}

// Vertex colour, coverage-preserving mips, translucence and the original
// district wind clock are shared by all species. Stems remain anchored.
export function foliageMaterials(models: Awaited<ReturnType<typeof loadGrove>>, clock: Clock) {
  return models.map((m) => {
    const close = new T.MeshLambertMaterial({
      name: m.name + ' · sürgünler',
      map: m.leaf,
      vertexColors: true,
      side: T.DoubleSide,
      alphaTest: 0.414,
      alphaToCoverage: true,
    })
    close.customProgramCacheKey = () => 'coast-grove-1'
    close.onBeforeCompile = (s) => {
      s.uniforms.treeClock = clock
      s.vertexShader =
        'attribute float leafFlex; uniform float treeClock;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec2 groveRoot=instanceMatrix[3].xz;
        float groveBend=leafFlex*leafFlex*smoothstep(.14,3.2,position.y);
        float gust=sin(dot(groveRoot,vec2(.16,.31))+treeClock*1.33);
        float ripple=sin(treeClock*3.14+position.z*2.7+position.x+groveRoot.x);
        transformed.x+=groveBend*(.051*gust+.015*ripple);
        transformed.z+=groveBend*.032*sin(treeClock*.91+dot(groveRoot,vec2(.17,.09)));
        transformed.y+=groveBend*.016*ripple;
        `,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
        #if NUM_DIR_LIGHTS > 0
          vec3 groveSun=directionalLights[0].direction;
          float rim=pow(max(dot(-normalize(vViewPosition),groveSun),0.),4.);
          float wrap=1.-max(0.,dot(normal,groveSun));
          outgoingLight+=directionalLights[0].color*diffuseColor.rgb*vec3(.97,1.,.65)
            *(.024+.047*wrap+.133*rim*wrap);
        #endif
        #include <opaque_fragment>`,
        )
    }
    const far = new T.MeshLambertMaterial({
      name: m.name + ' · uzak taç',
      map: m.atlas,
      side: T.DoubleSide,
      alphaTest: 0.354,
      alphaToCoverage: true,
    })
    far.customProgramCacheKey = () => 'coast-grove-distance-1'
    far.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;',
        )
        .replace(
          '#include <alphatest_fragment>',
          `
      // Let the overhead view disappear as the sightline nears the horizon.
      if(vMapUv.y>.5) {
        vec3 ray=normalize(vViewPosition);
        diffuseColor.a*=smoothstep(.085,.44,abs(dot(ray,viewMatrix[1].xyz)));
      }
      #include <alphatest_fragment>`,
        )
    }
    return { close, far }
  })
}
