import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('ferrari.glb')
// Game-space dimensions measured on the imported model.
export const spec = {
  id: 'ferrari',
  name: 'Ferrari LaFerrari',
  generation: 'F150',
  length: 4.764, // Arka plaka dahil.
  width: 1.99,
  height: 1.119,
  wheelbase: 2.664,
  front: 2.549,
  colors: [
    ['Rosso Corsa', '322', '#d60913'],
    ['Rosso Scuderia', '323', '#fb2515'],
    ['Rosso Mugello', '325', '#8c0d1a'],
    ['Rosso Fiorano', '321', '#921632'],
    ['Giallo Modena', '4305', '#ffbc09'],
    ['Avorio', '190', '#eee3bf'],
    ['Bianco Avus', '100', '#efede7'],
    ['Argento', '101', '#bec4cd'],
    ['Grigio Titanio', '704', '#81858a'],
    ['Grigio Silverstone', '740', '#515457'],
    ['Canna di Fucile', '703', '#464445'],
    ['Nero', '1250', '#161619'],
    ['Nero Daytona', '508', '#25252b'],
    ['Verde British Racing', '611', '#124336'],
    ['Blu Pozzi', '520', '#152033'],
    ['Blu Tour de France', '522', '#204594'],
    ['Azzurro California', '524', '#89b3cb'],
    ['Blu Mirabeau', '525', '#4274a3'],
    ['Blu Abu Dhabi', '526', '#146184'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-039/57aade4768164a45a58ee955e1d3ba52.glb',
  ],
}
export function createCar(scene: T.Scene) {
  return createImportedCar(scene, template, spec, 0.85, [0.336, 0.35])
}
