import paired from './doubles.json' with { type: 'json' }
import paths from './corridors.json' with { type: 'json' }

/** Estimated paths on modelled coastal paving. Coordinates and clearance in metres. */
export type Corridor = {
  id: number
  points: [number, number][]
  /** Height above terrain. */
  y: number
  length: number
  /** Full unobstructed width, not the radius. */
  width: number
}
export const corridors = paths as Corridor[]

/** These are simulation paths. No cycleway or running route was surveyed here. */
export const corridorSource = {
  estimated: true,
  label: 'Sahil yürüyüş yolunda tahmini hareket rotaları',
} as const

/** Two estimated, parallel tracks. Add 'beside' to each point for the second person. */
export type DoubleRoute = {
  id: number
  points: [number, number][]
  beside: [number, number]
}
export const doubles = paired as DoubleRoute[]
