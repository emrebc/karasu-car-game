import * as T from 'three'
import { curbHeight } from './curbs'

// Foliage on the median only. Sample the rendered triangles so grass cannot
// spread across junctions or alter the collision surface. No per-frame allocations.
export function medianGrass(scene: T.Scene, [xy, indices]: [number[], number[]]) {
  let seed = 7317
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const cells = new Map<number, number[]>()
  const side = 24
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 2,
      b = indices[i + 1] * 2,
      c = indices[i + 2] * 2
    const u = xy[b] - xy[a],
      v = xy[b + 1] - xy[a + 1],
      w = xy[c] - xy[a],
      h = xy[c + 1] - xy[a + 1]
    const count = Math.floor(Math.abs(u * h - v * w) * 5 + rand())
    for (let j = 0; j < count; j++) {
      const r = Math.sqrt(rand()),
        t = r * rand()
      const x = xy[a] + u * (r - t) + w * t,
        z = xy[a + 1] + v * (r - t) + h * t
      const key = Math.floor(x / side) + 65536 * Math.floor(z / side)
      let roots = cells.get(key)
      if (!roots) cells.set(key, (roots = []))
      const patch = Math.sin(x * 2.7 + z) * Math.cos(z * 4.1)
      // Short, dry clumps alternate with pockets of taller grass.
      roots.push(x, z, rand() * 6.28, 0.54 + 0.64 * rand() + 0.32 * patch)
    }
  }
  const p: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    faces: number[] = []
  // Short folded blades read as mown grass even in low side views. Vary the
  // lean, width and root shade without a second material or another draw.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      r = rand() * 0.084
    const height = 0.029 + 0.062 * rand(),
      tint = 0.63 + 0.51 * rand(),
      bend = 0.018 + 0.051 * rand(),
      width = 0.0043 + 0.004 * rand(),
      start = p.length / 3
    for (const t of [0, 0.62, 1]) {
      const d = r + t * t * bend
      const half = width * (1 - 0.54 * t)
      for (const s of t === 1 ? [0] : [-1, 1]) {
        p.push(x * d - z * s * half, t * height, z * d + x * s * half)
        normals.push(x * 0.3, 0.954, z * 0.3)
        const light = tint * (0.22 + 0.98 * t)
        colors.push(0.168 * light, 0.249 * light, 0.051 * light)
      }
    }
    faces.push(start, start + 1, start + 2, start + 2, start + 1, start + 3, start + 2, start + 3, start + 4)
  }
  const blades = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.96 })
  blades.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      float straw=1.-smoothstep(.48,1.16,tuft.w);
      vColor.rgb*=mix(vec3(.71,.86,.95),vec3(1.31,1.06,.84),straw);
    `,
    )
    shader.vertexShader =
      'attribute vec4 tuft;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        float c=cos(tuft.z), s=sin(tuft.z);
        mat2 spin=mat2(c,s,-s,c);
        objectNormal.xz=spin*objectNormal.xz;
      `,
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float fade=1.-smoothstep(8.,25.,distance(cameraPosition.xz,tuft.xy));
        transformed.xz=tuft.xy+spin*position.xz*(.73+.43*tuft.w);
        transformed.xz+=position.y*vec2(.25,.13);
        transformed.y=position.y*tuft.w*fade-.004;
      `,
        )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;',
    )
  }
  const meshes: T.Mesh[] = []
  for (const roots of cells.values()) {
    const geo = new T.InstancedBufferGeometry()
    geo.setIndex(faces)
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('tuft', new T.InstancedBufferAttribute(new Float32Array(roots), 4))
    geo.instanceCount = roots.length / 4
    const mid = (v: number) => (Math.floor(v / side) + 0.5) * side
    geo.boundingSphere = new T.Sphere(new T.Vector3(mid(roots[0]), 0, mid(roots[1])), side * 0.71 + 0.4)
    const mesh = new T.Mesh(geo, blades)
    mesh.position.y = curbHeight
    mesh.receiveShadow = true
    mesh.name = 'Yalı • refüj çimleri'
    meshes.push(mesh)
    scene.add(mesh)
  }
  return (x: number, z: number, enabled: boolean) => {
    for (const mesh of meshes) {
      const { center, radius } = mesh.geometry.boundingSphere!
      mesh.visible = enabled && (x - center.x) ** 2 + (z - center.z) ** 2 < (radius + 33) ** 2
    }
  }
}
