import type * as T from 'three'
import { createEuropean } from './euro-base.ts'
export const spec = {
  id: 'scirocco',
  name: 'Volkswagen Scirocco',
  generation: 'III · 2015',
  length: 4.256,
  width: 1.81,
  height: 1.406,
  wheelbase: 2.578,
  front: 2.213,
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
    'https://www.volkswagen.co.uk/idhub/content/dam/onehub_pkw/importers/gb/downloads/brochures/used-cars/scirocco-gp/scirocco-gp-brochure-dec-2015.pdf#page=20',
    'https://www.volkswagenclub.cz/images/clanky/pdf-technicka-data/Technicka-data-Scirocco.pdf#page=1',
    'https://oemwolf.com/wiki/volkswagen/local_market/scirocco/2015/color_combinations.html',
  ],
}
export function createCar(scene: T.Scene) {
  return createEuropean(scene, spec)
}
