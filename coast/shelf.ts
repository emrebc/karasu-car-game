import * as T from 'three'
import { mobileRender } from '../src/mobile-render'
type Point = [number, number]
// Preserve the harbour and the actual shoreline. Tessellate a strip on the
// water side only. Clipping by chunk keeps distant crests off the GPU.
export function waterSurface(coast: Point[], material: T.ShaderMaterial) {
  const sea = new T.Group()
  const begin = coast.findIndex(([x]) => x >= -350 && x < -300)
  const end = coast.findIndex(([x]) => x > 3500)
  const rim = coast.slice(begin, end + 1)
  if (begin < 0 || end <= begin || rim.some(([x], i) => i > 0 && x <= rim[i - 1][0]))
    throw Error('Kıyı çizgisi değişti')
  const band = 66
  const far = new T.Shape(
    [...coast.slice(0, begin + 1), ...rim.map(([x, z]) => [x, z - band]), ...coast.slice(end)].map(
      ([x, z]) => new T.Vector2(x, -z),
    ),
  )
  far.lineTo(4400, 4400)
  far.lineTo(-4400, 4400)
  far.closePath()
  sea.add(new T.Mesh(new T.ShapeGeometry(far), material))
  const rows = mobileRender ? 36 : 74
  for (let i = 1; i < rim.length; i++) {
    const [x, z] = rim[i - 1],
      [X, Z] = rim[i]
    const cols = Math.ceil((X - x) / (mobileRender ? 5 : 2.35))
    const geo = new T.PlaneGeometry(1, 1, cols, rows),
      pos = geo.getAttribute('position')
    for (let j = 0; j <= rows; j++)
      for (let k = 0; k <= cols; k++) {
        const y = j / rows
        pos.setXYZ(
          j * (cols + 1) + k,
          x + ((X - x) * k) / cols,
          -z - ((Z - z) * k) / cols + band * (1 - y) * (0.63 + 0.37 * (1 - y)),
          0,
        )
      }
    geo.computeBoundingSphere()
    geo.boundingSphere!.radius += 2
    sea.add(new T.Mesh(geo, material))
  }
  sea.name = 'Karadeniz · Kırılan dalgalar'
  return sea
}
