import refuges from './refuges.json' with { type: 'json' }
import routes from './routes.json' with { type: 'json' }

export type WalkPoint = [number, number]
export type CrossingRoute = {
  /** 0-based index in the baked atlas crossing table. Never an OSM id. */
  id: number
  roadId: number
  name: string
  center: WalkPoint
  /** Road tangent (cos, sin), crossing direction (-sin, cos). */
  angle: number
  /** Position along the stripe, relative to its centre. */
  offset: number
  halfWidth: number
  /** Distances from the paint centre to each actual asphalt boundary. */
  edges: [number, number]
  /** Approach, curbside waiting point, opposite waiting point, departure. */
  points: [WalkPoint, WalkPoint, WalkPoint, WalkPoint]
  estimated: true
  /** Present only when this painted crossing aligns with an OSM node. */
  osmId?: number
  ramps: [boolean, boolean]
  refuge: boolean
  /** -1 = first sidewalk, +1 = last sidewalk, 0 = no new paving needed. */
  refugeSide: -1 | 0 | 1
}
export const crossingRoutes = routes as CrossingRoute[]

type Surface = [number[], number[]]
/** Only the patches converted from median grass to walkway at unchanged height. */
export const refugePaving = refuges.paving as Surface
/** Full replacement for surfaces.median, excluding the above patches. */
export const refugeMedian = refuges.median as Surface
