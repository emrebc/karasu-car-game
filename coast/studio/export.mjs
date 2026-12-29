import { mkdir, writeFile, copyFile } from 'node:fs/promises'
import sharp from 'sharp'
// Extract only geometry from tiles near the selected camera. Bake the same
// bilinear grade as the driving vertex shader and rebase for RT precision.
// Never include this readback or the camera controls in the offline game.
export async function exportScene(page, id) {
  const target = '.local/coast/shots/' + id + '/'
  await mkdir(target, { recursive: true })
  const meta = await page.evaluate(() => {
    const { scene, camera, referenceHeight: grade } = window.studio
    const { x, z } = window.inspectDrive(),
      datum = grade(x, z)
    const origin = camera.position.clone(),
      forward = camera.getWorldDirection(origin.clone())
    const chunks = new Map(),
      textures = new Map()
    const p = origin.clone(),
      s = origin.clone(),
      u = origin.clone()
    const local = scene.matrix.clone(),
      world = local.clone()
    const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow)
    const light = sun.position.clone().sub(sun.target.position).normalize().toArray()
    const maps = []
    function texture(map) {
      if (!map || map.isCompressedTexture || !map.image?.width) return null
      if (textures.has(map)) return textures.get(map)
      const im = map.image
      const c = document.createElement('canvas')
      c.width = im.width
      c.height = im.height
      if (c.width * c.height > 18e6) return null
      const ctx = c.getContext('2d')
      if (im.data?.length === im.width * im.height * 4 && im.data.BYTES_PER_ELEMENT === 1) {
        ctx.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), 0, 0)
      } else if (im.tagName || im instanceof ImageBitmap || im instanceof OffscreenCanvas)
        ctx.drawImage(im, 0, 0)
      else return null
      const filename = 't' + maps.length + '.png'
      maps.push(c.toDataURL('image/png').split(',')[1])
      textures.set(map, filename)
      return filename
    }
    function add(mesh, matrix, tint) {
      const g = mesh.geometry,
        m = mesh.material
      const { position, uv, color, roomSeed } = g.attributes
      if (!g.boundingSphere) g.computeBoundingSphere()
      p.copy(g.boundingSphere.center).applyMatrix4(matrix).sub(origin)
      const radius = g.boundingSphere.radius * matrix.getMaxScaleOnAxis()
      if (p.length() > radius + 172 || p.dot(forward) < -radius - 45) return
      const name = mesh.name || m.name || mesh.parent?.name || ''
      const kind = /asfalt/.test(name)
        ? 'road'
        : /toprak|yeşil alan|refüj/.test(name)
          ? 'grass'
          : /kaldırımlar/.test(name)
            ? 'walk'
            : roomSeed
              ? 'glass'
              : m.alphaTest
                ? 'cutout'
                : 'solid'
      const key = m.id + '/' + kind
      const index = g.index?.array
      const count = Math.min(index?.length ?? position.count, g.drawRange.start + g.drawRange.count)
      const vertex = (vec, i) => vec.fromBufferAttribute(position, i).applyMatrix4(matrix)
      let chunk = chunks.get(key)
      for (let i = g.drawRange.start; i + 2 < count; i += 3) {
        const a = index ? index[i] : i,
          b = index ? index[i + 1] : i + 1,
          c = index ? index[i + 2] : i + 2
        vertex(p, a)
        const dx = p.x - origin.x,
          dz = p.z - origin.z
        const dist2 = dx * dx + dz * dz
        const surface = kind === 'road' || kind === 'walk' || kind === 'grass' || /bordür|avlular/.test(name)
        const along = dx * forward.x + dz * forward.z
        if (surface) {
          // The ground grade grid has shared edges. Keep both triangles
          // even where one of the corners lies behind the camera.
          if (dist2 > 260 ** 2) continue
        } else {
          if (dist2 > 172 ** 2 || along < -38) continue
          if (dist2 > 62 ** 2 && along < 0.55 * Math.sqrt(dist2)) continue
        }
        vertex(s, b)
        vertex(u, c)
        if (
          !surface &&
          dist2 > 29 ** 2 &&
          Math.max(p.distanceToSquared(s), s.distanceToSquared(u)) < (dist2 > 80 ** 2 ? 0.39 : 0.085) ** 2
        )
          continue
        if (!chunk) {
          const map = ['grass', 'walk', 'road'].includes(kind) ? kind + '.jpg' : texture(m.map)
          chunk = {
            name,
            kind,
            map,
            roughness: m.roughness ?? 0.87,
            metalness: m.metalness ?? 0,
            alpha: m.alphaTest || 0,
            flip: m.map?.flipY ?? true,
            values: [],
          }
          chunks.set(key, chunk)
        }
        const values = chunk.values
        for (let j = 0; j < 3; j++) {
          const v = j === 0 ? p : j === 1 ? s : u,
            vi = j === 0 ? a : j === 1 ? b : c
          const col = m.vertexColors && color
          const r = col ? color.getX(vi) : 1,
            green = col ? color.getY(vi) : 1,
            blue = col ? color.getZ(vi) : 1
          const y = v.y + grade(v.x, v.z) - datum - origin.y
          values.push(
            v.x - origin.x,
            y,
            v.z - origin.z,
            uv ? uv.getX(vi) : 0,
            uv ? uv.getY(vi) : 0,
            r * tint.r,
            green * tint.g,
            blue * tint.b,
          )
        }
      }
    }
    scene.updateMatrixWorld(true)
    scene.traverseVisible((mesh) => {
      const m = mesh.material
      if (
        !mesh.isMesh ||
        mesh.isBatchedMesh ||
        !m?.color ||
        !m.visible ||
        m.isShaderMaterial ||
        (m.transparent && m.opacity < 0.8) ||
        m.blending === 2 ||
        !m.depthWrite ||
        mesh.isSkinnedMesh
      )
        return
      if (mesh.isInstancedMesh) {
        const tint = m.color.clone()
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, local)
          if (mesh.instanceColor) (mesh.getColorAt(i, tint), tint.multiply(m.color))
          add(mesh, world.multiplyMatrices(mesh.matrixWorld, local), tint)
        }
      } else add(mesh, mesh.matrixWorld, m.color)
    })
    const entries = [],
      files = Object.fromEntries(maps.map((v, i) => ['t' + i + '.png', v]))
    for (const { values, ...info } of chunks.values()) {
      const file = 'm' + entries.length + '.bin'
      if (!values.every(Number.isFinite)) throw Error('Geometri ' + info.name)
      files[file] = new Uint8Array(Float32Array.from(values).buffer).toBase64()
      entries.push({ ...info, file, triangles: values.length / 24 })
    }
    window.studio.files = files
    return {
      forward: forward.toArray(),
      fov: camera.fov,
      light,
      origin: origin.toArray(),
      datum,
      entries,
      files: Object.keys(files),
    }
  })
  for (const path of meta.files) {
    const bytes = Buffer.from(
      await page.evaluate((path) => {
        const f = window.studio.files[path]
        delete window.studio.files[path]
        return f
      }, path),
      'base64',
    )
    if (path.endsWith('.png'))
      await sharp(bytes)
        .resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true })
        .png()
        .toFile(target + path)
    else await writeFile(target + path, bytes)
  }
  for (const [name, src] of Object.entries({
    grass: 'grass_ground',
    road: 'worn_asphalt',
    walk: 'concrete_pavers_02',
  }))
    await sharp('public/materials/' + src + '_Diffuse.jpg')
      .resize(1024)
      .jpeg({ quality: 95 })
      .toFile(target + name + '.jpg')
  await copyFile('public/sky.hdr', target + 'sky.hdr')
  delete meta.files
  await writeFile(target + 'scene.json', JSON.stringify(meta, null, 2))
  console.log(
    'Stüdyo',
    id,
    meta.entries.length,
    meta.entries.reduce((sum, v) => sum + v.triangles, 0),
    'üçgen',
  )
}
