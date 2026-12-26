import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('f80.glb')
export const spec = {
  id: 'bmw',
  name: 'BMW M3 Sedan',
  generation: 'F80',
  length: 4.682,
  width: 1.877,
  height: 1.424,
  wheelbase: 2.812,
  front: 2.217,
  colors: [
    ['Estoril Blue Metallic', 'B45', '#2462ab'],
    ['Alpine White', '300', '#e9eae7'],
    ['Black Sapphire Metallic', '475', '#202228'],
    ['Mineral Grey Metallic', 'B39', '#60646a'],
    ['Melbourne Red Metallic', 'A75', '#ac1726'],
    ['Black', '668', '#101113'],
    ['Glacier Silver Metallic', 'A83', '#b6bec4'],
    ['Platinum Silver Metallic', 'C08', '#ccc6b9'],
    ['Jatoba Metallic', 'B65', '#56483f'],
    ['Mediterranean Blue Metallic', 'C10', '#1d3956'],
    ['Imperial Blue Brilliant Effect Metallic', 'A89', '#172437'],
    ['Mineral White Metallic', 'A96', '#ece9df'],
    ['Citrine Black Metallic', 'X02', '#302f27'],
    ['Smoky Topaz Metallic', 'X12', '#806f64'],
    ['Tanzanite Blue Metallic', 'X10', '#182e60'],
    ['Brilliant White Metallic', '490', '#fcf9f3', '490-white'],
    ['Moonstone Metallic', '490', '#b9bfc0', '490-moonstone'],
    ['Champagne Quartz Metallic', 'X08', '#988876'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-122/981462d1149b48628fc3d8d993a3f959.glb',
    'https://www.press.bmwgroup.com/united-kingdom/article/attachment/T0184062EN_GB/270490',
  ],
}

export function createCar(scene: T.Scene) {
  return createImportedCar(scene, template, spec, 0.797, 0.328)
}
