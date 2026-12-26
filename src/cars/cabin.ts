import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Millimetres, in sprung body space. This export has the leather shell and
// original wheel/crest, but omits the PCM, clocks, switchgear and door cards.
export function cabinDetail(body: T.Group, id: string) {
  if (id !== 'porsche') return
  const group = new T.Group()
  group.name = '992 • Slate Grey / Chalk'
  const graphite = 0,
    satin = 1,
    slate = 2,
    ivory = 3,
    red = 4,
    white = 5
  const finishes = [0x0e1015, 0xacb1b3, 0x434448, 0xd5cfc1, 0xf02423, 0xf2f4fa]
  const materials = finishes.map(
    (color, i) =>
      new T.MeshStandardMaterial({
        color,
        metalness: i === satin ? 0.72 : 0.08,
        roughness: i === satin ? 0.34 : i === graphite ? 0.24 : 0.56,
        emissive: color,
        emissiveIntensity: i >= red ? 0.7 : i === ivory ? 0.085 : 0.14,
      }),
  )
  const batches = finishes.map(() => [] as T.BufferGeometry[])
  function add(g: T.BufferGeometry, m: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    batches[m].push(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z))
  }
  function box(
    m: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 3,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    add(new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z, rx, ry, rz)
  }
  function button(m: number, x: number, y: number, z: number, r: number, d: number) {
    add(new T.CylinderGeometry(r, r, d, 36).rotateX(Math.PI / 2).toNonIndexed(), m, x, y, z)
  }
  function ring(m: number, x: number, y: number, z: number, r: number, t: number) {
    add(new T.TorusGeometry(r, t, 6, 48).toNonIndexed(), m, x, y, z)
  }
  function flush(target: T.Group) {
    batches.forEach((parts, i) => {
      if (!parts.length) return
      const mesh = new T.Mesh(mergeGeometries(parts).scale(0.001, 0.001, 0.001), materials[i])
      mesh.layers.set(7)
      target.add(mesh)
      parts.length = 0
    })
  }
  // Upper fascia and glass, 10.9 inch widescreen. Ribbon runs under PCM.
  box(slate, 0, 790, -603, 1360, 101, 70, 24)
  box(graphite, 3, 775, -570, 319, 117, 49, 15)
  box(graphite, 3, 772, -546, 287, 110, 15, 6)
  box(satin, 0, 713, -543, 1330, 14, 55, 5)
  box(graphite, 0, 705, -538, 1320, 5, 46, 2)
  box(ivory, 0, 644, -554, 1310, 121, 89, 20)
  box(graphite, 396, 669, -509, 102, 22, 10, 4)
  box(satin, 396, 677, -501, 88, 6, 8, 2)
  // Five short knurled piano keys, centred hazard switch.
  box(graphite, 0, 690, -514, 175, 33, 22, 6)
  for (let n = -2; n <= 2; n++) {
    box(slate, n * 32, 692, -502, 25, 21, 15, 3, -0.28)
    box(satin, n * 32, 684, -493, 24, 4, 6, 1)
    if (n === 0) {
      for (let k = 0; k < 3; k++)
        box(
          red,
          Math.sin(k * 2.094) * 2,
          694 - Math.cos(k * 2.094) * 2,
          -493,
          8,
          1.7,
          2,
          0.5,
          0,
          0,
          k * 2.094,
        )
    } else box(white, n * 32, 694, -494, 6, 1.5, 2)
  }
  box(slate, 0, 634, -508, 234, 64, 27, 12)
  box(graphite, 0, 634, -496, 218, 52, 18, 9)
  for (const s of [-1, 1]) {
    box(satin, 0, 634 + s * 17, -486, 181, 3, 6, 1)
    box(satin, s * 94, 634, -486, 4, 38, 6, 1, 0, 0, -s * 0.31)
    box(slate, s * 47, 634, -486, 86, 2, 6)
    box(satin, s * 49, 635, -482, 24, 8, 9)
    box(satin, s * 615, 770, -562, 117, 99, 48, 13)
    box(graphite, s * 615, 771, -544, 110, 89, 23, 11)
    for (let i = -2; i <= 2; i++) box(slate, s * 615, 773 + i * 13, -532, 99, 4, 8)
    box(satin, s * 615, 774, -527, 24, 5, 6)
    // Door card, grab handle and switch recess along the measured panel.
    box(slate, s * 734, 853, -154, 56, 58, 891, 18)
    box(satin, s * 705, 828, -154, 7, 5, 876)
    box(ivory, s * 787, 718, -159, 97, 237, 890, 21, 0, 0, s * 0.3)
    box(graphite, s * 722, 798, -353, 25, 44, 130, 10)
    box(satin, s * 703, 800, -351, 17, 14, 90, 6)
    box(ivory, s * 742, 663, -88, 122, 60, 638, 19)
    box(ivory, s * 695, 729, -284, 34, 166, 34, 16, -0.42)
    box(graphite, s * 711, 696, -166, 46, 9, 123, 4)
    for (let k = 0; k < 3; k++) {
      box(slate, s * 710, 702, -198 + k * 34, 28, 7, 24)
      box(white, s * 710, 706, -198 + k * 34, 12, 2, 2)
    }
    // Seat inserts and thin piping between existing black side bolsters.
    box(ivory, s * 355, 495, -233, 283, 46, 374, 22, 0.09)
    box(ivory, s * 355, 703, 6, 268, 365, 70, 27, 0.43)
    for (let j = -2; j <= 2; j++) {
      box(slate, s * 355, 518 - j * 4, -222 + j * 45, 248, 2, 2)
      box(slate, s * 355, 705 + j * 49, -32 + j * 22, 256, 2, 2)
    }
  }
  // PDK console, gloss bridge, silver selector and rocker bank.
  box(graphite, 0, 547, -313, 204, 61, 439, 18, 0.19)
  for (const s of [-1, 1]) {
    box(satin, s * 96, 571, -312, 5, 6, 409, 2, 0.19)
    for (let i = 0; i < 3; i++) box(slate, s * 68, 609 - i * 6, -443 + i * 32, 43, 9, 29, 3, 0.19)
  }
  box(satin, 0, 587, -306, 57, 27, 149, 8, 0.19)
  box(graphite, 0, 612, -337, 39, 56, 32, 8)
  box(satin, 0, 638, -339, 44, 18, 37, 7)
  // Optional Sport Chrono clock.
  box(slate, 0, 840, -715, 105, 43, 102, 19)
  button(graphite, 0, 870, -710, 47, 89)
  ring(satin, 0, 870, -664, 39, 2.2)
  button(slate, 0, 870, -664, 36, 3)
  for (let n = 0; n < 12; n++) {
    const a = (n * Math.PI) / 6
    box(white, 30 * Math.sin(a), 870 + 30 * Math.cos(a), -661, 2, 6, 1, 0, 0, 0, -a)
  }
  box(white, 0, 882, -660, 2, 26, 2)
  box(white, 7, 866, -659, 17, 2, 2, 1, 0, 0, -0.5)
  flush(group)
  body.add(group)
  // Switch packs are attached to the moving steering column, not the dash.
  const controls = new T.Group()
  ring(satin, 0, 4, 14, 49, 1.7)
  ring(slate, 0, 4, 12, 53, 3)
  for (const s of [-1, 1]) {
    box(slate, s * 98, 5, 11, 79, 48, 13, 6, 0, 0, s * 0.09)
    box(graphite, s * 98, 7, 19, 67, 33, 8, 5, 0, 0, s * 0.09)
    box(satin, s * 98, -12, 20, 66, 3, 4, 1, 0, 0, s * 0.09)
    box(slate, s * 99, 7, 24, 26, 12, 7, 3)
    for (let k = 0; k < 5; k++) box(satin, s * 99 + 4 * k - 8, 7, 28, 1, 9, 2)
    for (const k of [-1, 1]) box(white, s * (99 + 21 * k), 8, 24, 5, 2, 2)
    box(satin, s * 21, -112, 10, 4, 98, 7, 2, 0, 0, -s * 0.1)
    box(satin, s * 119, 38, -29, 20, 68, 9, 4)
  }
  box(graphite, 76, -42, 0, 57, 19, 13, 4, 0, 0, -0.45)
  button(graphite, 99, -52, 8, 21, 22)
  ring(satin, 99, -52, 20, 16, 2)
  button(slate, 99, -52, 20, 12, 4)
  flush(controls)
  body.getObjectByName('Steering')!.add(controls)
  return {
    set visible(value: boolean) {
      group.visible = controls.visible = value
    },
  }
}
