import * as T from 'three'
import { Details, local, type XYZ } from '../../pilot184/decor-mesh.ts'
import { streetMesh } from '../../atlas/street/objects.ts'
import { library } from './library.ts'
import type { Pose } from './index.ts'

const frame = local([0, 0], [1, 0])
function phone(g: Details) {
  g.box(frame, -0.036, -0.067, -0.005, 0.072, 0.146, 0.01, 0x21262c)
  g.box(frame, -0.032, -0.062, -0.0058, 0.064, 0.134, 0.001, 0x81b8c4)
  g.box(frame, -0.033, 0.041, 0.005, 0.026, 0.034, 0.003, 0x393d47)
  for (let i = 0; i < 2; i++)
    g.pipe(
      [-0.02, 0.049 + i * 0.016, 0.008],
      [-0.02, 0.049 + i * 0.016, 0.01],
      0.0065,
      0x12131b,
      10,
      0.0065,
      true,
    )
}
function shades(g: Details) {
  const ink = 0x26242b
  for (const d of [-1, 1]) {
    const pos = (a: number): XYZ => [
      d * (0.035 + 0.027 * Math.cos(a)),
      0.019 * Math.sin(a),
      -0.007 * Math.cos(a),
    ]
    for (let j = 0; j < 12; j++) {
      const a = pos((j * Math.PI) / 6),
        b = pos(((j + 1) * Math.PI) / 6)
      g.triangle([d * 0.035, 0, 0.001], a, b, 0x232b30)
      g.pipe(a, b, 0.0024, ink, 4)
    }
    g.pipe([d * 0.06, 0.006, -0.007], [d * 0.071, 0.005, -0.116], 0.003, ink, 5)
  }
  g.pipe([-0.009, 0.005, 0.008], [0.009, 0.005, 0.008], 0.0022, ink, 5)
}
function tote(g: Details) {
  const canvas = 0xf5e8ca
  for (const d of [-1, 1]) {
    g.pipe([0, 0, d * 0.02], [d * 0.031, -0.126, d * 0.098], 0.009, canvas, 5)
    g.pipe([0, 0, d * 0.02], [-d * 0.031, -0.126, d * 0.098], 0.009, canvas, 5)
  }
  g.box(frame, -0.041, -0.425, -0.145, 0.082, 0.305, 0.29, canvas)
  g.box(frame, -0.042, -0.42, -0.146, 0.084, 0.043, 0.292, 0x8f7758)
  g.box(frame, -0.043, -0.152, -0.146, 0.086, 0.012, 0.292, 0xb99772)
}
const bags = [0xe3d6a9, 0x7da696, 0xb3c8d7, 0xad7352]
const umbrellas = [0x386379, 0x49445a, 0x933e43, 0x334044, 0x737c64, 0xb4803e, 0x615054, 0x4c7169]
const caps = [0x245064, 0x922f43, 0xe0d2b7, 0x33363b]
const left = library.joint.indexOf('L_Finger2'),
  right = library.joint.indexOf('R_Finger2')
export function createAccessories(group: T.Group, capacity: number) {
  const items: T.InstancedMesh[] = []
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.79 })
  mat.name = 'Yalı · günlük eşyalar'
  function item(mesh: T.InstancedMesh) {
    mesh.material = mat
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.add(mesh)
    items.push(mesh)
    return mesh
  }
  function build(name: string, fn: (g: Details) => void) {
    const g = new Details(),
      holder = new T.Group()
    fn(g)
    g.finish(holder, name, 0.77, 0.03)
    const proto = holder.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    proto.material.dispose()
    const m = new T.InstancedMesh(proto.geometry, mat, capacity)
    m.name = name
    return item(m)
  }
  const rain = item(streetMesh(0, capacity)),
    cap = item(streetMesh(4, capacity))
  const mobile = build('Yalı · telefonlar', phone),
    eyewear = build('Yalı · gözlükler', shades),
    bag = build('Yalı · bez çantalar', tote)
  const m = new T.Matrix4(),
    at = new T.Matrix4(),
    parent = new T.Matrix4(),
    d = new T.Matrix4()
  const pos = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3(),
    rot = new T.Euler(),
    color = new T.Color()
  function add(mesh: T.InstancedMesh, base: T.Matrix4, hex: number) {
    q.setFromEuler(rot)
    at.compose(pos, q, s)
    m.multiplyMatrices(base, at)
    mesh.setMatrixAt(mesh.count, m)
    mesh.setColorAt(mesh.count++, color.setHex(hex))
  }
  function draw(
    p: Pose,
    id: number,
    base: T.Matrix4,
    bones: T.Matrix4[],
    palette: Float32Array,
    time: number,
    lod: number,
  ) {
    if (p.ride || p.jog) return
    const male = !!(id & 1)
    const v = id & 7,
      style = id >>> 12
    s.setScalar(1)
    if (p.rain) {
      // Parent the shaft to the left palm. A mild lean keeps the apex
      // over the head even as the clavicle and arm turn.
      pos.setFromMatrixPosition(bones[left])
      const lateral = male ? 0.031 : 0.025
      rot.set(-0.038, 0, (pos.x - 0.19) * 0.53)
      q.setFromEuler(rot)
      const factor = p.child ? 0.82 : 1
      pos.sub(s.set(0.212, 1.171, 0.234).multiplyScalar(factor).applyQuaternion(q))
      pos.x -= lateral
      s.setScalar(factor)
      add(rain, base, umbrellas[style % umbrellas.length])
    }
    if (p.child) return
    if (!p.dog && p.action === 'phone' && lod !== 2) {
      pos.setFromMatrixPosition(bones[right])
      pos.x += male ? 0.031 : 0.015
      pos.y += 0.032
      pos.z -= 0.002
      rot.set(0.59, -0.2, -0.1)
      add(mobile, base, 0xffffff)
    }
    if (p.bag && !p.dog && lod !== 2) {
      pos.setFromMatrixPosition(bones[right])
      pos.x -= 0.007
      pos.y += 0.004
      rot.set(0.16 * Math.cos(6.283 * p.phase + 0.28), 0.04, 0.025 * Math.sin(time * 3))
      add(bag, base, bags[(id >>> 4) % 4])
    }
    if (lod === 2) return
    parent.multiplyMatrices(base, d.fromArray(palette, 5 * 16))
    if (!p.rain && v !== 6 && (style % 5 === 0 || style % 13 === 1)) {
      rot.set(0, 0, 0)
      const scale = male ? 0.94 : 0.87
      s.setScalar(scale)
      pos.set(0, (male ? 1.737 : 1.664) - 1.842 * scale, male ? 0.024 : -0.034)
      add(cap, parent, caps[(id >>> 5) % 4])
    }
    if (!p.rain && (style % 4 === 2 || style % 13 === 1) && lod === 0) {
      s.setScalar(male ? 1 : 0.954)
      pos.set(0, male ? 1.681 : 1.608, male ? 0.132 : 0.062)
      rot.set(-0.048, 0, 0)
      add(eyewear, parent, 0xffffff)
    }
  }
  return {
    draw,
    reset() {
      for (const mesh of items) mesh.count = 0
    },
    flush() {
      for (const mesh of items) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
  }
}
