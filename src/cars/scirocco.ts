import type * as T from 'three'
import { createImportedCar, loadModel } from './imported-car.ts'
const template = await loadModel('scirocco.glb')
// Game-space dimensions measured on the imported model.
export const spec = {
  id: 'scirocco',
  name: 'Volkswagen Scirocco',
  generation: 'III',
  length: 4.255,
  width: 1.81,
  height: 1.406,
  wheelbase: 2.582,
  front: 2.211,
  colors: [
    ['Viper Green Metallic', 'R6T', '#78b626'],
    ['Rising Blue Metallic', 'R5Z', '#1d5195'],
    ['Urano Grey', 'I7F', '#46484b'],
    ['Reflex Silver Metallic', 'A7W', '#b8bbbe'],
    ['Deep Black Pearl Effect', 'C9X', '#1a1c20'],
    ['Pure White', 'C9A', '#eceeea'],
    ['Ultraviolet Metallic', 'A4X', '#423358'],
    ['Night Blue Metallic', 'H5X', '#17293c'],
    ['Indium Grey Metallic', 'R7H', '#585b5c'],
    ['Black Oak Brown Metallic', 'B8R', '#433731'],
    ['Tungsten Silver Metallic', 'B7W', '#a8a6a0'],
    ['Pyramid Gold Metallic', 'C1Z', '#c8b795'],
    ['Flash Red', 'P3G', '#bd111d'],
    ['Oryx White Mother-of-Pearl Effect', '0K1', '#e8e8e3'],
  ],
  sources: [
    'https://huggingface.co/datasets/allenai/objaverse/blob/main/glbs/000-072/9e7ea3e076e844c88c16092440413765.glb',
  ],
}
export function createCar(scene: T.Scene) {
  return createImportedCar(scene, template, spec, 0.773, 0.3332)
}
