// The release is used only in this offline authoring step. Installation and
// source checks are documented in README.md. No network work in the game.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { REVISION, DataUtils } from 'three'
import { recipes, recipe } from './recipes.mjs'
import { raster } from './raster.mjs'

const local = new URL('../../.local/coast/trees/', import.meta.url)
const hash = (data) => createHash('sha256').update(data).digest('hex')
const digest = hash(readFileSync(new URL('treegen.tgz', local)))
if (digest !== '3f44d28028661f69ff3343bb22013a0f6e7e184818366238df1c0a6cc9de38e1')
  throw Error('The archive does not match the TreeGen v2.28.0 release')
const { name, version } = JSON.parse(readFileSync(new URL('package/package.json', local)))
if (name !== 'threejs-tree-gen' || version !== '2.28.0' || REVISION !== '187')
  throw Error('Incompatible TreeGen or Three version')
const { ThreeJSTreeGen, createMeshLOD } = await import(new URL('package/src/index.js', local))
const arrays = []
let offset = 0
const append = (a) => {
  const start = offset
  arrays.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength))
  offset += a.byteLength
  return [start, a.length]
}
const byte = (x) => Math.max(0, Math.min(255, Math.round(x)))
// Reduce precision of fine colour noise while retaining TreeGen's complete
// coverage-preserving alpha mip chain, especially important for pine needles.
function map(tex, leaf = false) {
  const levels = leaf ? tex.mipmaps : [tex.image]
  return levels.map(({ data, width }) => {
    const out = data.slice()
    for (let i = 0; i < out.length; i += 4) {
      for (let j = 0; j < 3; j++) out[i + j] = Math.min(255, Math.round(out[i + j] / 4) * 4)
    }
    return [width, ...append(out)]
  })
}

// Straight alpha filtered by area for distant crowns. Transparent pixels
// never contribute to the colour of a neighbouring edge.
function reduce(input, width, n, boost) {
  const dst = new Uint8Array(n * n * 4)
  const scale = width / n
  for (let i = 0; i < n * n; i++) {
    let r = 0,
      g = 0,
      b = 0,
      a = 0
    for (let v = 0; v < scale; v++)
      for (let u = 0; u < scale; u++) {
        const j = 4 * ((Math.floor(i / n) * scale + v) * width + (i % n) * scale + u)
        const w = input[j + 3]
        a += w
        r += input[j] * w
        g += input[j + 1] * w
        b += input[j + 2] * w
      }
    if (a === 0) continue
    dst[i * 4] = byte(r / a)
    dst[i * 4 + 1] = byte(g / a)
    dst[i * 4 + 2] = byte(b / a)
    dst[i * 4 + 3] = byte((a * boost) / (scale * scale))
  }
  return dst
}

function distant(meshes, radius, height) {
  const side = 128
  const w = side * 2
  let sheet = new Uint8Array(w * w * 4)
  for (let panel = 0; panel < 3; panel++) {
    const pix = raster(meshes, side * 3, radius * 2, height, panel === 1 ? Math.PI / 2 : 0, panel === 2)
    const card = reduce(pix, side * 3, side, 1.21)
    for (let y = 0; y < side; y++) {
      const i = ((panel > 1 ? side : 0) + y) * w + (panel % 2) * side
      sheet.set(card.subarray(y * side * 4, (y + 1) * side * 4), i * 4)
    }
  }
  const result = []
  for (let n = w; n >= 1; n /= 2) {
    result.push([n, ...append(sheet)])
    if (n > 1) sheet = reduce(sheet, n, n / 2, 1.1)
  }
  return result
}

function mesh(geometry) {
  const { position: p, normal: n, color: c, uv, wind } = geometry.attributes
  const xyz = new Int16Array(p.count * 3)
  const norm = new Int8Array(p.count * 3)
  const tint = new Uint8Array(p.count * 3)
  const tex = new Uint16Array(p.count * 2)
  const flex = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) {
    for (let k = 0; k < 3; k++) {
      const j = i * 3 + k
      const q = p.getComponent(i, k)
      if (!Number.isFinite(q) || Math.abs(q) > 10.8) throw Error('Invalid vertex')
      xyz[j] = Math.round(q * 3000)
      norm[j] = Math.round(n.getComponent(i, k) * 127)
      tint[j] = byte(c.getComponent(i, k) * 128)
    }
    tex[2 * i] = DataUtils.toHalfFloat(uv.getX(i))
    tex[2 * i + 1] = DataUtils.toHalfFloat(uv.getY(i))
    flex[i] = wind ? byte(wind.getX(i) * 255) : 0
  }
  if (p.count > 65535) throw Error('Too many vertices')
  return {
    xyz: append(xyz),
    norm: append(norm),
    tint: append(tint),
    tex: append(tex),
    flex: append(flex),
    index: append(new Uint16Array(geometry.index.array)),
  }
}

const manifest = []
for (const [j, profile] of recipes.entries()) {
  const plant = recipe(profile)
  const tree = new ThreeJSTreeGen(plant)
  const levels = profile.profile.map((f) => createMeshLOD(tree, f))
  const bush = j > 2
  let radius = 0
  for (const model of levels)
    for (const m of model.children) {
      const p = m.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)))
      }
    }
  const width = [3.48, 2.64, 2.89, 1.0, 0.99][j]
  const top = [8.3, 8.3, 8.3, 1.23, 1.38][j]
  // TreeGen enlarges the few remaining cards at reduced detail. Keep the
  // precise height used by atlas/forest.ts when a tile changes detail.
  for (const model of levels) {
    const tips = model.children[1].geometry.attributes.position
    let height = 0
    for (let i = 0; i < tips.count; i++) height = Math.max(height, tips.getY(i))
    for (const m of model.children) {
      const g = m.geometry
      g.scale(width / radius, (top + (bush ? 0 : 0.052)) / height, width / radius)
      if (!bush) g.translate(0, -0.052, 0)
    }
  }
  const count = levels.map((m) => m.children.map((c) => c.geometry.index.count / 3))
  const atlas = distant(levels[0].children, width + 0.016, top + 0.055)
  const geometry = levels.map((m) => m.children.map((c) => mesh(c.geometry)))
  const entry = {
    id: profile.species,
    name: profile.local,
    radius: width + 0.016,
    height: top + 0.055,
    geometry,
    atlas,
    leaf: map(tree.maps.leaf.albedo, true),
    bark: map(tree.maps.bark.albedo),
    normal: map(tree.maps.bark.normal),
  }
  manifest.push(entry)
  console.log(entry.id, count, tree.stats.triangles)
  for (const level of levels) level.dispose()
  tree.dispose()
}
const header = JSON.stringify({ name, version, revision: REVISION, manifest }) + '\n'
const archive = gzipSync(Buffer.concat([Buffer.from(header), ...arrays]), { level: 9 })
writeFileSync(new URL('grove.gz', import.meta.url), archive)
console.log('Bytes', offset, archive.length, 'SHA256', hash(archive))
