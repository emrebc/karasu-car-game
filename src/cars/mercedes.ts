import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('c63.glb')
export const spec = {
  id: 'mercedes',
  name: 'Mercedes-AMG C 63 Coupé',
  generation: 'C205',
  length: 4.676,
  width: 1.899,
  height: 1.392,
  wheelbase: 2.8547,
  front: 2.25,
  colors: [
    ['Selenite Grey', '992', '#858a91'],
    ['Iridium Silver', '775', '#bdc1c7'],
    ['Diamond Silver', '988', '#a4b8c4'],
    ['Polar White', '149', '#f4f5ec'],
    ['designo Diamond White', '799', '#eceddf'],
    ['Black', '040', '#141518'],
    ['Obsidian Black', '197', '#252733'],
    ['Cavansite Blue', '890', '#1c3048'],
    ['Brilliant Blue', '896', '#18539b'],
    ['designo Hyacinth Red', '996', '#ad1231'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-065/0f8fa48d3d4b4387a81c86240d271b16.glb',
  ],
}

export function createCar(scene: T.Scene) {
  return createImportedCar(scene, template, spec, 0.8137, 0.3275)
}
