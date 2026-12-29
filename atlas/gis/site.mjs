// The two surveyed OSM shells face one another. Five and six bays, porch
// details, lawn dimensions and all colours are illustrative, not cadastral.
const ll = ([x, z]) => [41.11 - z / 111063, 30.69 + x / 83995]
const lerp = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f)
export function sections(b) {
  const [a, b0, c, d] = b.points,
    west = b.id === 846948674
  const n = west ? 5 : 6,
    shade = ['#dfc9a9', '#eedabe', '#e3cbac']
  const parts = [
    {
      outline: b.points.map(ll),
      base: 9.27,
      top: 11.44,
      roof: 'pointed',
      roofHeight: 2.16,
      wall: '#bda17b',
      roofColor: b.roofColor ?? '#ad5540',
      windows: 'none',
    },
  ]
  const at = (f, r) => ll(lerp(lerp(a, d, f), lerp(b0, c, f), r))
  const patch = (i, j, k, l) => [at(i, k), at(j, k), at(j, l), at(i, l)]
  for (let i = 0; i < n; i++) {
    parts.push({
      outline: patch(i / n, (i + 1) / n, 0, 1),
      top: 9.28,
      wall: shade[i % 3],
      roofColor: shade[i % 3],
      windows: 'separate',
    })
    const mid = (i + 0.5) / n
    const entry = (half, reach) =>
      patch(mid - half, mid + half, west ? 0.998 : 0.002, west ? 1 + reach : -reach)
    parts.push(
      { outline: entry(0.024, 0.043), top: 2.35, wall: '#495450', windows: 'none' },
      {
        outline: entry(0.037, 0.085),
        base: 2.34,
        top: 2.56,
        wall: '#ead5ad',
        roofColor: '#945341',
        windows: 'none',
      },
    )
  }
  return parts
}
export function lawns(scene, world) {
  const west = world.buildings.find((b) => b.id === 846948674).points
  const east = world.buildings.find((b) => b.id === 846948675).points
  const sx = (222640 * Math.cos((41.11 * Math.PI) / 180)) / 83995
  const at = (f, r) => {
    const [x, z] = lerp(lerp(west[1], west[2], f), lerp(east[0], east[3], f), r)
    return [Math.round(x * sx), Math.round((-z * 222640) / 111063)]
  }
  for (const [u, v] of [
    [0.13, 0.46],
    [0.54, 0.87],
  ])
    for (const [i, j] of [
      [0.05, 0.46],
      [0.54, 0.95],
    ]) {
      scene.green.push([at(i, u), at(i, v), at(j, v), at(j, u)].flat())
    }
}
