import { createSpoiler } from './spoiler.ts'
import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('porsche.glb')
// Game-space dimensions measured on the imported model.
export const spec = {
  id: 'porsche',
  name: 'Porsche 911 Carrera 4S',
  generation: '992 · 2020',
  length: 4.511,
  width: 1.852,
  height: 1.291,
  wheelbase: 2.47,
  front: 2.325,
  colors: [
    ['GT Silver Metallic', 'M7Z', '#a4a5a5'],
    ['Guards Red', '84A', '#e62823'],
    ['Gentian Blue Metallic', 'M5D', '#25477b'],
    ['Jet Black Metallic', 'C9X', '#1a1c21'],
    ['White', 'C9A', '#ecece9'],
    ['Carmine Red', 'M3C', '#a41727'],
    ['Cartagena Yellow Metallic', 'M1Q', '#eac766'],
    ['Lugano Blue', 'Q5G', '#297ab4'],
    ['Provence', 'M4C', '#b4a6be'],
    ['Aventurine Green Metallic', 'M6T', '#686f63'],
    ['Oak Green Metallic Neo', 'M6E', '#344638'],
    ['Shade Green Metallic', 'M6F', '#879992'],
    ['Chalk', 'M9A', '#c6c5bd'],
    ['Ice Gray Metallic', 'M7N', '#dbdfe2'],
    ['Vanadium Gray Metallic', 'M7B', '#62696f'],
    ['Slate Gray Neo', 'M7J', '#747b81'],
    ['Black', '741', '#090b0d'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-019/ee69c474a1cc4085944cde4cb7ae87db.glb',
  ],
}
export function createCar(scene: T.Scene) {
  const car = createImportedCar(scene, template, spec, 0.773, 0.357)
  const deck = car.root.getObjectByName('ActiveDeck')!
  const struts = car.root.getObjectByName('DeckLift')!
  const base = deck.position.clone()
  const seat = struts.position.clone()
  const scale = struts.scale.y
  const update = car.update
  const lift = createSpoiler()
  car.update = (state, input, dt) => {
    update(state, input, dt)
    const t = lift(state.speed, dt)
    deck.position.set(base.x, base.y + 0.135 * t, base.z + 0.037 * t)
    deck.rotation.x = -0.47 * t
    struts.visible = t > 0.02
    struts.position.set(seat.x, seat.y + 0.068 * t, seat.z + 0.028 * t)
    struts.scale.y = scale * (1 + 3.7 * t)
  }
  return car
}
