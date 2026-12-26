import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('aventador.glb')
// Game-space dimensions measured on the imported model.
export const spec = {
  id: 'aventador',
  name: 'Lamborghini Aventador LP 700-4',
  generation: 'LP 700-4',
  length: 4.78,
  width: 2.03,
  height: 1.136,
  wheelbase: 2.712,
  front: 2.484,
  colors: [
    ['Arancio Argos', '8B8B', '#f35c0c'],
    ['Arancio Atlas', '6D6D', '#ff7912'],
    ['Giallo Orion', 'P9P9', '#ffbe03'],
    ['Giallo Evros', '8Q8Q', '#ffdb32'],
    ['Blu Hera', 'D7D7', '#193c70'],
    ['Bianco Isis', '8E8E', '#f5f5f3'],
    ['Grigio Antares', '1B1B', '#8c939a'],
    ['Grigio Estoque', 'F2F2', '#505055'],
    ['Nero Pegaso', 'U9U9', '#232428'],
    ['Nero Aldebaran', 'W6W6', '#111113'],
    ['Bianco Canopus', '7A7A', '#f1f1ee'],
    ['Nero Nemesis', '5T5T', '#242425'],
    ['Marrone Apus', '8D8D', '#55413b'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-134/67796ac0bfa54c5cbe34dffc9847264d.glb',
  ],
}
export function createCar(scene: T.Scene) {
  return createImportedCar(scene, template, spec, 0.872, 0.3365)
}
