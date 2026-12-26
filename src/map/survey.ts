import type { Building, Place } from '../world'
import { teachersSource, west66, east66 } from '../site66.ts'
import confirmed from './confirmed-links.json' with { type: 'json' }

const links = new Map(Object.entries(confirmed))
// A footprint fixes the location of a building, not the status of each tenancy.
const disputed = new Map([
  [996602024, 'Güncel eczane adresi farklı'],
  [-29617, 'Kapanış bildirimi var'],
  [-25075, 'Şube adresi uyuşmuyor'],
])
// The base GIS snapshot is immutable. Photo-based floor counts are observations,
// floor-to-floor heights are estimates, never replacements for measured heights.
export function surveyedBuilding(b: Building): Building {
  if (b.id === 942466046)
    return {
      ...b,
      name: 'Koç Otel',
      levels: 5,
      levelsSource: 'Hotel:visual',
      height: 15.81,
      heightSource: 'Hotel:visual',
      estimated: true,
    }
  if (!b.estimated || b.levelsSource === 'OSM') return b
  if (b.id === west66 || b.id === east66)
    return {
      ...b,
      levels: 3,
      levelsSource: '66:estimate',
      height: 9.28,
      heightSource: '66:estimate',
      roofShape: 'hipped',
    }
  if (b.id === -46723)
    return { ...b, levels: 1, levelsSource: 'MEB:visual', height: 3.68, heightSource: 'MEB:estimate' }
  if (b.id === 997240217)
    return { ...b, levels: 3, levelsSource: 'MEB:visual', height: 12.25, heightSource: 'MEB:estimate' }
  if (b.id === -15336) return { ...b, levels: 4, levelsSource: 'MEB:visual' }
  if (b.id === 1086957872)
    return {
      ...b,
      levels: 5,
      levelsSource: 'Komagene:visual',
      height: 14.9,
      heightSource: 'Komagene:estimate',
    }
  if (b.id === -68093)
    return {
      ...b,
      levels: 2,
      levelsSource: 'Shell:visual',
      height: 7.35,
      heightSource: 'Shell:estimate',
      roofShape: 'flat',
    }
  return b
}

export function surveyedPlace(p: Place): Place {
  if (p.source === teachersSource)
    return { ...p, address: '184. Sokak · 11 blok · Ortak bahçe', approximate: false }
  if (p.buildingId === 942466046) return { ...p, name: 'Koç Otel', address: '101. Sokak, Karasu' }
  const warning = disputed.get(p.buildingId ?? NaN)
  if (warning) return { ...p, warning, approximate: true, buildingId: undefined }
  const link = links.get(p.source ?? '')
  return link ? { ...p, buildingId: link.buildingId, approximate: false, evidenceURL: link.url } : p
}
