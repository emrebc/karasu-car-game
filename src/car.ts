import { defaultPlate, plateText } from './registration.ts'
import * as mercedes from './cars/mercedes.ts'
import * as bmw from './cars/bmw.ts'
import * as scirocco from './cars/scirocco.ts'
import * as ferrari from './cars/ferrari.ts'
import * as aventador from './cars/aventador.ts'
import * as juniper from './cars/juniper.ts'
import * as porsche from './cars/porsche.ts'
import * as T from 'three'
import type { Drive, Controls } from './drive'

export type VehicleSpec = {
  electric?: boolean
  id: string
  name: string
  generation: string
  length: number
  width: number
  height: number
  wheelbase: number
  front: number
  colors: readonly (readonly string[])[]
  sources: readonly string[]
}
type Vehicle = { root: T.Group; body: T.Group; update: (drive: Drive, input: Controls, dt: number) => void }
type Model = { spec: VehicleSpec; createCar: (scene: T.Scene) => Vehicle }
export const models: Model[] = [mercedes, bmw, scirocco, ferrari, aventador, porsche, juniper]
export const findModel = (id: string) => models.find((m) => m.spec.id === id) ?? models[0]

export function paintCar(car: Vehicle, color: readonly string[]) {
  const [name, code, hex] = color
  let count = 0
  car.root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
      if (m.name !== 'bodyPaint') continue
      m.color.set(hex)
      if (m.userData.baseMetal === undefined) {
        m.userData.baseMetal = m.metalness
        m.userData.baseRough = m.roughness
      }
      const matte = /matte|magno|opaco|Bianco Canopus|Nero Nemesis|Marrone Apus/i.test(name)
      m.metalness = [
        '149',
        '040',
        'W6W6',
        '8Q8Q',
        '8E8E',
        '322',
        '323',
        '1250',
        '100',
        '300',
        '668',
        'C9A',
        '741',
        'I7F',
        'P3G',
      ].includes(code)
        ? 0.025
        : matte
          ? 0.06
          : m.userData.baseMetal
      m.roughness = matte ? 0.47 : m.userData.baseRough
      if (m.isMeshPhysicalMaterial) {
        if (m.userData.baseGloss === undefined) m.userData.baseGloss = m.clearcoatRoughness
        m.clearcoatRoughness = matte ? 0.48 : m.userData.baseGloss
      }
      count++
    }
  })
  if (!count) throw new Error('Gövde boyası bulunamadı')
}
// Cars own their geometry and painted canvas maps. The environment probe
// belongs to the renderer, so never dispose its render target here.
export function retire(car: Vehicle) {
  car.root.removeFromParent()
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>()
  car.root.traverse((o) => {
    if (o.userData.lampMap) resources.add(o.userData.lampMap)
    if (!(o instanceof T.Mesh)) return
    if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
    resources.add(o.geometry)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      resources.add(m)
      for (const key of ['map', 'alphaMap', 'bumpMap', 'normalMap', 'roughnessMap', 'emissiveMap'])
        if (m[key]) resources.add(m[key])
    }
  })
  for (const r of resources) r.dispose()
}

// BMW Individual uses order code 490 for several distinct paints.
export const paintKey = (color: readonly string[]) => color[3] ?? color[1]
const key = 'karasu.garage.v1'
export function loadSelection() {
  const plates = new Map<string, string>()
  const paints = new Map<string, string>()
  let id = 'mercedes'
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    id = findModel(saved?.id).spec.id
    for (const { spec } of models) {
      // Older saves stored the factory plate even for untouched cars.
      const value = saved?.plates?.[spec.id]
      plates.set(spec.id, !saved?.plateVersion && value === '54 YL 054' ? defaultPlate : plateText(value))
      const choice = spec.colors[0]
      paints.set(spec.id, paintKey(choice))
    }
  } catch {
    /* Private windows can deny access to storage. */
  }
  return { id, paints, plates }
}
export type Selection = ReturnType<typeof loadSelection>
export function remember(selection: Selection) {
  try {
    const plates = Object.fromEntries([...selection.plates].filter(([, text]) => text !== defaultPlate))
    localStorage.setItem(key, JSON.stringify({ id: selection.id, plateVersion: 2, plates }))
    return true
  } catch {
    return false
  }
}
export function chosen(spec: VehicleSpec, paints: Selection['paints']) {
  return spec.colors.find((c) => paintKey(c) === paints.get(spec.id)) ?? spec.colors[0]
}
