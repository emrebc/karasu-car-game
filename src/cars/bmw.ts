import type * as T from 'three'
import { createEuropean } from './euro-base.ts'
export const spec = {
  id: 'bmw',
  name: 'BMW 320i',
  generation: 'F30 · 2016',
  length: 4.633,
  width: 1.811,
  height: 1.429,
  wheelbase: 2.81,
  front: 2.184,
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
    'https://www.bmw.co.nz/content/dam/bmw/marketNZ/bmw_co_nz/ebrochures/F30_eBrochure.pdf#page=26',
    'https://www.press.bmwgroup.com/deutschland/article/attachment/T0234765DE/329372#page=3',
    'https://www.press.bmwgroup.com/switzerland/article/attachment/T0216523DE/309080#page=60',
  ],
}
export function createCar(scene: T.Scene) {
  return createEuropean(scene, spec)
}
