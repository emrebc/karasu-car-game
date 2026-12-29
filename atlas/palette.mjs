import chroma from 'chroma-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { planDistrict } from '../district/arch-plan.ts'
import { labelRoad } from '../src/road-labels.ts'
import { surveyedBuilding } from '../src/map/survey.ts'
const world = JSON.parse(readFileSync('.local/atlas/world/yali.json'))
world.roads = world.roads.map(labelRoad)
world.buildings = world.buildings.map(surveyedBuilding)
const tones = [
  '#e9dec5',
  '#f2eee4',
  '#e3e3d7',
  '#dfccba',
  '#d8b49b',
  '#dcbd94',
  '#b8cccd',
  '#b9c3b0',
  '#d3d3cb',
  '#e8c9be',
  '#c1b4a8',
  '#ecd9ab',
  '#cdd2d7',
  '#c9d8cf',
  '#c6977a',
  '#eae1d4',
  '#c3c4b9',
  '#d8c1b0',
]
const trim = [
  '#716058',
  '#465866',
  '#583c30',
  '#49534c',
  '#ad7955',
  '#7a4c3e',
  '#7d8383',
  '#80553f',
  '#f5ebd9',
]
const pair = tones.map((a) => tones.map((b) => chroma.deltaE(a, b)))
const pick = (x, s) => Math.imul(x ^ s ^ (x >>> 13), 0x45d9f3b) >>> 0
const { sites } = planDistrict(world)
const looks = {},
  order = [],
  count = Array(12).fill(0)
let nearby = 0,
  repeats = 0
for (const { x, z, house: b, profile, custom, institutional, design } of sites.toSorted(
  (a, b) => a.house.id - b.house.id,
)) {
  if (custom || profile || b.wallColor || b.wallMaterial || institutional) continue
  const seed = pick(b.id, 87356317)
  const close = order.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 43 ** 2)
  const options = tones.map((t, i) => [i, (pick(seed, 1235 * i) % 199) / 131 + (i > 12 ? 0.28 : 0)])
  for (const p of close)
    for (const score of options)
      score[1] += Math.max(0, (11 - pair[score[0]][p.idx]) / 6) * (1 - Math.hypot(x - p.x, z - p.z) / 43)
  const idx = options.sort((a, b) => a[1] - b[1])[0][0]
  const accent = trim[pick(seed, 8309) % trim.length]
  const colour = chroma.mix(tones[idx], '#fdf9f0', (seed % 23) / 100, 'lab')
  const shell = colour.num(),
    trimTone = chroma.mix(accent, colour, 0.12, 'lab').num()
  const list = {
    brick: [4, 5, 2, 4, 3],
    timber: [9, 0, 2, 9],
    ribbon: [8, 0, 11, 1],
    coast: [0, 8, 3, 5],
    bay: [1, 9, 2, 0],
    arcade: [6, 3, 1, 7],
    garden: [2, 7, 0, 5],
    frame: [10, 11, 1, 8],
  }[design?.kind] ?? [0, 1, 2, 3]
  let family = list[(seed >>> 7) % list.length]
  const nearest = close.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]
  if (nearest && nearest.family === family) family = list.find((i) => i !== family)
  if (nearest) {
    nearby++
    if (nearest.family === family && nearest.idx === idx) repeats++
  }
  order.push({ x, z, idx, family })
  count[family]++
  looks[b.id] = [shell, trimTone, family + 1 + 12 * ((seed >>> 3) % 16)]
}
writeFileSync('atlas/looks.json', JSON.stringify(looks) + '\n')
console.log({ codes: Object.keys(looks).length, count, nearby, repeats })
