import * as THREE from 'three'
import { GaussianSplatRenderer, SplatMesh, ProceduralSplats } from 'gaussian-splat-lite'

const $ = (s) => document.querySelector(s)
const model = JSON.parse($('#dataset').textContent)
const views = [...model.views].reverse()
const names = ['Yaklaşım', 'Yol ayrımı', 'Yakın plan', 'Yüzey']
const descriptions = [
  'Kavşağa yaklaşım',
  'Kavşak ve köprü ayakları',
  'Beton kenar ayağı',
  'Ortak beton yüzey',
]
const clamp = THREE.MathUtils.clamp,
  rad = THREE.MathUtils.degToRad
const main = $('main'),
  canvas = $('canvas'),
  loading = $('#loading')
const origin = model.panel.origin
let ready = false,
  requested = false,
  version = 0,
  drawing,
  camera,
  scene,
  mesh
let selected = 1,
  yaw = 0,
  pitch = 0,
  zoom = 1
const shift = $('#shift')
const number = new Intl.NumberFormat('tr-TR')

function redraw() {
  if (requested || !ready) return
  requested = true
  requestAnimationFrame(() => {
    requested = false
    try {
      drawing.render(scene, camera)
    } catch (e) {
      fail(e)
    }
  })
}
function fail(e) {
  console.error(e)
  loading.hidden = false
  loading.textContent =
    '3B görünüm açılamadı. WebGL 2 destekli bir tarayıcı kullanın.\n' +
    String(e.message || e).slice(0, 170)
}
function create() {
  drawing = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  drawing.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  drawing.setClearColor(0x1a2931)
  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 165)
  scene = new THREE.Scene()
  scene.add(
    new GaussianSplatRenderer({
      renderer: drawing,
      onDirty: redraw,
      preBlurAmount: 0.15,
      minPixelRadius: 0.25,
    }),
  )
  ready = true
}
async function pixels(url, w, h) {
  const image = new Image()
  image.src = url
  await image.decode()
  if (image.width !== w || image.height !== h) throw Error('Görsel boyutları değişti.')
  const buffer = document.createElement('canvas')
  buffer.width = w
  buffer.height = h
  const ctx = buffer.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, w, h).data
}
function arrays(size) {
  return {
    centers: new Float32Array(size * 3),
    colors: new Float32Array(size * 3),
    scales: new Float32Array(size * 3),
  }
}
function rgb(data, i, src, p) {
  data.colors[i] = src[p] / 255
  data.colors[i + 1] = src[p + 1] / 255
  data.colors[i + 2] = src[p + 2] / 255
}
async function wall() {
  const { n, layers } = model.panel
  const points = arrays(n)
  const rot = (points.quaternions = new Float32Array(n * 4))
  let offset = 0
  for (const { w, h, span, phi, png, top, bottom, base } of layers) {
    const photo = await pixels(png, w, h)
    const c = Math.cos(phi),
      s = Math.sin(phi),
      cy = Math.cos(phi / 2),
      sy = Math.sin(phi / 2)
    for (let j = 0; j < w * h; j++) {
      const i = offset * 3,
        p = offset * 4,
        u = (((j % w) + 0.5) / w) * span
      points.centers[i] = base[0] + u * c
      points.centers[i + 1] = top - ((Math.floor(j / w) + 0.5) / h) * (top - bottom)
      points.centers[i + 2] = base[1] - u * s
      points.scales[i] = (0.77 * span) / w
      points.scales[i + 1] = (0.77 * (top - bottom)) / h
      points.scales[i + 2] = 0.003
      rot[p + 1] = sy
      rot[p + 3] = cy
      rgb(points, i, photo, j * 4)
      offset++
    }
  }
  return points
}
async function scan(view) {
  const { width: w, heightPx: h, dpp, top } = model
  const [photo, depth] = await Promise.all([pixels(view.img, w, h), pixels(view.depth, w, h)])
  const step = (navigator.deviceMemory ?? 8) < 4 ? 2 : 1
  const points = arrays((w * h) / (step * step))
  const [x, z] = view.station
  const dx = new Float32Array(w),
    dz = new Float32Array(w)
  for (let col = 0; col < w; col++) {
    const bearing = rad(view.heading + dpp * (col + 0.5 - w / 2))
    dx[col] = Math.sin(bearing)
    dz[col] = -Math.cos(bearing)
  }
  let i = 0
  for (let row = 0; row < h; row += step) {
    const t = Math.tan(rad(top - dpp * (row + 0.5)))
    const footprint = 0.715 * rad(dpp) * step * Math.hypot(1, t)
    for (let col = 0; col < w; col += step) {
      const p = (row * w + col) * 4
      const d = (depth[p] * 256 + depth[p + 1]) / 100
      points.centers[i] = x - origin[0] + d * dx[col]
      points.centers[i + 1] = view.eye + d * t
      points.centers[i + 2] = z - origin[1] + d * dz[col]
      points.scales[i] = points.scales[i + 1] = points.scales[i + 2] = d * footprint
      rgb(points, i, photo, p)
      i += 3
    }
  }
  return points
}
function look() {
  if (!ready) return
  const aspect = camera.aspect
  const lateral = Number(shift.value) / 100
  if (selected === 3) {
    const distance =
      ((1.8 + Math.max(model.height, model.panel.span / aspect)) * 0.56) / Math.tan(rad(19)) / zoom
    const angle = rad(clamp(yaw + lateral * 58, -64, 69))
    const bearing = model.panel.phi + angle
    const slide = clamp(Math.sin(angle) * 6, -2, 5.5)
    const retreat = Math.min(-slide * 0.28, 0)
    const ox = Math.cos(model.panel.phi) * slide + Math.sin(model.panel.phi) * retreat
    const oz = -Math.sin(model.panel.phi) * slide + Math.cos(model.panel.phi) * retreat
    const height = rad(clamp(pitch, -30, 40))
    camera.position.set(
      ox + distance * Math.sin(bearing) * Math.cos(height),
      4.1 + distance * Math.sin(height),
      oz + distance * Math.cos(bearing) * Math.cos(height),
    )
    camera.fov = 38
    camera.far = Math.max(165, distance + 40)
    camera.lookAt(ox, 4.1, oz)
  } else {
    const v = views[selected]
    const fov = Math.min(44, ((2 * 180) / Math.PI) * Math.atan(Math.tan(rad(47)) / aspect)) / zoom
    const hfov = (180 / Math.PI) * Math.atan(Math.tan(rad(fov / 2)) * aspect)
    yaw = clamp(yaw, -66 + hfov, 66 - hfov)
    pitch = clamp(pitch, -18 + fov * 0.5, 35 - fov * 0.5)
    const alpha = rad(v.heading + yaw),
      beta = rad(pitch)
    camera.position.set(
      v.station[0] - origin[0] + 0.33 * lateral * Math.cos(alpha),
      v.eye,
      v.station[1] - origin[1] + 0.33 * lateral * Math.sin(alpha),
    )
    camera.fov = fov
    camera.far = 165
    camera.lookAt(
      camera.position.x + Math.sin(alpha),
      camera.position.y + Math.tan(beta),
      camera.position.z - Math.cos(alpha),
    )
  }
  camera.updateProjectionMatrix()
  redraw()
}
function reset() {
  yaw = [8, 5, 2, 47][selected]
  pitch = [6, 6, 8, -4][selected]
  zoom = 1
  shift.value = 0
  look()
}
function resize() {
  const { clientWidth: w, clientHeight: h } = main
  camera.aspect = w / h
  drawing.setSize(w, h, false)
  look()
}
function scale(f) {
  zoom = clamp(zoom * f, 1, selected === 3 ? 4 : 2.7)
  look()
}
function diagram() {
  const coords = ([x, z]) => [(x + 2487) * 2.35 + 5, (z + 179) * 2.35 + 5].join(',')
  const path = views.map((v) => coords([v.x, v.z]))
  const pts = path
    .map((p, i) => {
      const [x, y] = p.split(',')
      return (
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (i === selected ? 6 : 3.5) +
        '" fill="' +
        (i === selected ? '#d5fa8a' : '#edf5f4') +
        '"/>'
      )
    })
    .join('')
  $('#chart svg').innerHTML =
    '<path d="M108 20l4-10 4 10-4-2z" fill="#f4f7fc"/><text x="112" y="32" text-anchor="middle" fill="white" font-size="10">K</text>' +
    '<path d="M12 16H100 M12 44H100 M12 72H100 M12 100H100 M12 128H100 M20 10V132 M48 10V132 M76 10V132" stroke="#ffffff22"/>' +
    '<polyline fill="none" points="' +
    path.join(' ') +
    '" stroke="#fff" stroke-dasharray="2 3"/>' +
    pts +
    '<polyline fill="none" stroke-width="5" points="' +
    coords(model.left) +
    ' ' +
    coords(model.right) +
    '" stroke="' +
    (selected === 3 ? '#d5fa8a' : '#ffbf84') +
    '"/>' +
    '<path d="M75 128v4h23.5v-4" stroke="white" fill="none"/><text x="87" y="125" text-anchor="middle" fill="white" font-size="10">10 m</text>'
}
async function show(index) {
  const token = ++version
  selected = index
  const v = views[index]
  loading.hidden = false
  loading.textContent = '3B görünüm hazırlanıyor…'
  $('#kind').textContent = v ? 'Çekim 0' + (1 + index) + ' / 03' : 'Üç bakıştan model'
  $('#name').textContent = descriptions[index]
  $('#coords').textContent = v
    ? v.lat.toFixed(6) + '° K · ' + v.lon.toFixed(6) + '° D'
    : '12 ortak detay · Görünür yüzler'
  $('#action').textContent = v ? 'Yana kay' : 'Döndür'
  document
    .querySelectorAll('nav button')
    .forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === index)))
  diagram()
  if (mesh) {
    scene.remove(mesh)
    mesh.dispose()
    mesh = undefined
  }
  reset()
  const data = await (v ? scan(v) : wall())
  if (token !== version) return
  const count = data.centers.length / 3
  const next = new SplatMesh({ splats: new ProceduralSplats(data) })
  await next.initialized
  if (token !== version) {
    next.dispose()
    return
  }
  mesh = next
  scene.add(mesh)
  $('#count').textContent = number.format(count) + ' Gauss örneği'
  loading.hidden = true
  document.body.dataset.loaded = index
  document.body.dataset.count = count
  redraw()
}
function choose(i) {
  show(i).catch(fail)
}
function ui() {
  $('#licenses').textContent = model.licenses
  $('#info').onclick = () => $('dialog').showModal()
  $('#close').onclick = () => $('dialog').close()
  names.forEach((label, i) => {
    const button = document.createElement('button')
    button.innerHTML =
      '<img alt=""><span><small>' +
      (i === 3 ? '3B' : '0' + (i + 1)) +
      '</small>' +
      label +
      '</span>'
    button.querySelector('img').src = views[i]?.img || model.panel.layers[0].png
    button.onclick = () => choose(i)
    $('nav').append(button)
  })
  for (const [i, v] of views.entries()) {
    const a = document.createElement('a')
    a.href = v.catalog
    a.target = '_blank'
    a.rel = 'noopener'
    a.textContent = 'Çekim 0' + (i + 1) + ' ↗'
    $('#links').append(a, '  ')
  }
  shift.oninput = look
  $('#plus').onclick = () => scale(1.22)
  $('#minus').onclick = () => scale(1 / 1.22)
  $('#reset').onclick = reset
  canvas.ondblclick = reset
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      scale(Math.exp(-e.deltaY * 0.0013))
    },
    { passive: false },
  )
  let down
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    down = [e.clientX, e.clientY, yaw, pitch]
  }
  canvas.onlostpointercapture = () => {
    down = null
  }
  canvas.onpointermove = (e) => {
    if (!down || !e.isPrimary) return
    const ratio = (selected === 3 ? 0.21 : 0.11) / zoom
    yaw = clamp(down[2] + (down[0] - e.clientX) * ratio, -68, 68)
    pitch = clamp(down[3] + (e.clientY - down[1]) * ratio, -32, 45)
    look()
  }
  document.addEventListener('keydown', (e) => {
    if ($('dialog').open || e.target === shift) return
    if (/^[1-4]$/.test(e.key)) choose(Number(e.key) - 1)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      yaw += e.key === 'ArrowLeft' ? -4 : 4
      look()
    }
    if (e.key === '0') reset()
  })
}
try {
  ui()
  create()
  resize()
  new ResizeObserver(resize).observe(main)
  choose(1)
} catch (e) {
  fail(e)
}
