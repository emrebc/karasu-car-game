import { hypsometry } from '../../district/hypsometry.mjs'
// This file is bundled into a local viewer by opencities.mjs. No code runs in the game.
import {
  PerspectiveCamera,
  Vector3,
} from '../../.local/references/opencities/node_modules/three/build/three.module.js'
import { mountCity } from '../../.local/references/opencities/packages/opencities/src/engine/view.ts'

const $ = (id) => document.getElementById(id)
const point = (x, z) => [41.11 - z / 111063, 30.69 + x / 83995]
const pages = {
  district: {
    at: point(-425, 890),
    facing: 25,
    distance: 4800,
    rise: 1.03,
    name: 'Yalı Mahallesi',
    label: 'OPENCITIES · KARASU',
    info: '2.959 yapı izi · 495 yol parçası',
    note: 'OpenStreetMap ve Overture Maps · Aralık 2026',
  },
  street: {
    at: point(787, 362),
    facing: 24,
    distance: 335,
    rise: 0.91,
    name: '184. Sokak',
    label: 'OPENCITIES · YALI',
    info: '2 yol parçası · 334 m',
    note: 'Haritada işaretlenen iki kol da OpenStreetMap üzerinde 184. Sokak adını taşıyor. Yol genişliği yaklaşık 6 m.',
  },
  site: {
    at: point(748, 317),
    facing: 23,
    distance: 120,
    rise: 0.8,
    name: '66 Evler',
    label: 'ÖĞRETMENLER SİTESİ',
    info: '2 sıra · 11 bitişik blok',
    note: 'Haritada iki ana yapı ve ortak bahçe gösterilir. 5 + 6 blok dağılımı, kat sayısı, çatı, renkler ve bahçenin düzeni tahmini.',
  },
}
const pin = { id: 'w846948674', also: ['w846948675'], name: '66 Evler', at: point(753, 309) }
let city,
  active = 'street'
const camera = new PerspectiveCamera(38, 1, 4, 60000)
const layers = JSON.parse($('gis').textContent)
const land = layers.terrain
const landscape = () => layers.trees.toLocaleString('tr-TR')
let selected, paintHeight
function heightView() {
  const overview = active === 'district'
  $('legend').hidden = !overview
  $('ramp').hidden = !$('tint').checked
  paintHeight?.(camera, overview && $('tint').checked)
}
if (land) {
  $('tint').onchange = heightView
  $('credits').hidden = false
  $('rights').textContent = land.notice

  $('profileTab').hidden = false
  active = 'district'
  pages.district.note =
    'Yol kotları yaklaşık ' +
    land.range.map((h) => h.toFixed(1).replace('.', ',')).join('–') +
    ' m · ' +
    landscape() +
    ' ağaç. Bir yapıya dokunarak kaynağını inceleyin.'
  pages.street.label = 'OPENCITIES · KARASU'
  const list = $('profile')
  const pin = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  pin.setAttribute('r', 6)
  pin.setAttribute('fill', '#ffdc8a')
  pin.setAttribute('stroke', '#4b3823')
  pin.setAttribute('stroke-width', 2)
  pin.id = 'pointer'
  $('trace').append(pin)
  for (const [i, r] of land.roads3d.entries())
    list.add(new Option(r.name + ' · ' + Math.round(r.length) + ' m', String(i)))
  function read(i) {
    const [, , h, d] = selected.samples[i]
    $('reading').textContent =
      'Yolun ' + Math.round(d) + '. metresi · Yaklaşık ' + h.toFixed(1).replace('.', ',') + ' m kot'
    $('tick').setAttribute('d', 'M' + (300 * d) / selected.length + ' 0v66')
    pin.dataset.index = String(i)
    last = null
  }
  function pick(focus = false) {
    const r = (selected = land.roads3d[+list.value])
    const heights = r.samples.map((a) => a[2]),
      top = Math.max(2, Math.ceil(Math.max(...heights) + 0.3))
    const center = r.samples[Math.floor(r.samples.length / 2)]
    const path =
      'M' +
      r.samples
        .map(([, , h, d]) => ((300 * d) / r.length).toFixed(1) + ',' + (66 - (h / top) * 60).toFixed(1))
        .join('L')
    $('topH').textContent = top + ' m'
    $('endM').textContent = Math.round(r.length) + ' m'
    $('line').setAttribute('d', path)
    $('shade').setAttribute('d', path + 'L300,66L0,66Z')
    $('change').textContent =
      r.slope === null
        ? '200 metrelik karşılaştırma için yol çok kısa.'
        : 'En çok değişen 200 m · ' +
          Math.round(r.from) +
          '–' +
          Math.round(r.from + 200) +
          ' m arasında ' +
          (r.slope > 0 ? '+' : '') +
          (r.slope * 2).toFixed(1).replace('.', ',') +
          ' m (%' +
          Math.abs(r.slope).toFixed(1).replace('.', ',') +
          ')'
    layers.profile = [r.samples]
    pages.profile = {
      at: [41.11 + center[1] / 222640, 30.69 + center[0] / (222640 * Math.cos((41.11 * Math.PI) / 180))],
      facing: 0,
      distance: Math.max(160, r.length * 2.48),
      rise: 1.17,
      name: r.name,
      label: 'YOL PROFİLİ · TAHMİN',
      info:
        'Kot aralığı ' +
        [Math.min(...heights), Math.max(...heights)].map((x) => x.toFixed(1).replace('.', ',')).join('–') +
        ' m',
      note: '',
    }
    read(Math.floor(r.samples.length / 2))
    if (focus) show('profile')
  }
  list.selectedIndex = land.roads3d.findIndex((r) => r.name === 'Plaj Caddesi')
  if (list.selectedIndex < 0) list.selectedIndex = 0
  list.onchange = () => pick(true)
  $('gradeBtn').onclick = () => {
    list.selectedIndex = land.roads3d.findIndex((r) => r.id === land.strong)
    pick(true)
  }
  $('chart').onpointermove = $('chart').onpointerdown = (e) => {
    const box = $('chart').getBoundingClientRect()
    read(
      Math.round(
        Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * (selected.samples.length - 1),
      ),
    )
  }
  queueMicrotask(() => pick())
}
let last = null
const scale = (width, height) => (width < 640 && width / height < 0.8 ? 54 : 38)
// Use OpenCities' public camera pose to draw a switchable map key. The profile overlay uses the same heights as the map. The projection follows this version of view.ts, in metres.
function trace() {
  requestAnimationFrame(trace)
  if (!city) return
  const {
    cam: {
      at: [lat, lon],
      distance,
      angle,
      rise,
    },
    lift,
  } = city.gaze()
  const w = innerWidth,
    h = innerHeight
  const now = [lat, lon, distance, angle, rise, lift, w, h]
  if (last && now.every((n, i) => n === last[i])) return
  last = now
  camera.fov = scale(w, h)
  camera.setViewOffset(w, h, 0, -h * 0.1, w, h)
  const x = (lon - 30.69) * 111320 * Math.cos((41.11 * Math.PI) / 180),
    z = (41.11 - lat) * 111320
  const across = Math.cos(rise) * distance
  camera.position.set(
    x + Math.sin(angle) * across,
    Math.max(25, lift + Math.sin(rise) * distance),
    z + Math.cos(angle) * across,
  )
  camera.lookAt(x, lift, z)
  camera.updateMatrixWorld()
  if (land) heightView()
  if (active === 'site') return
  const path = layers[active]
    .map((line) => {
      let command = 'M'
      return line
        .map(([east, north, height = 0], index) => {
          const v = new Vector3(east / 2, height, -north / 2).project(camera)
          if (active === 'profile' && index === +$('pointer').dataset.index) {
            $('pointer').setAttribute('cx', ((1 + v.x) * w) / 2)
            $('pointer').setAttribute('cy', ((1 - v.y) * h) / 2)
          }
          if (v.z > 1) {
            command = 'M'
            return ''
          }
          const point = command + (((1 + v.x) * w) / 2).toFixed(1) + ' ' + (((1 - v.y) * h) / 2).toFixed(1)
          command = 'L'
          return point
        })
        .join('')
    })
    .join('')
  $('route').setAttribute('d', path)
}
function overlay() {
  last = null
  if (land) heightView()
  $('credits').open = false
  document.body.classList.toggle('elevation', active === 'profile')
  $('grade').hidden = active !== 'profile'
  if (land) $('pointer').style.display = active === 'profile' ? '' : 'none'
  $('key').hidden = active === 'site'
  $('lineName').textContent =
    active === 'district'
      ? 'Mahalle sınırı'
      : active === 'poi'
        ? 'Seçili konum'
        : active === 'profile'
          ? 'Seçili yol'
          : '184. Sokak eksenleri'
  $('trace').style.visibility = active === 'site' || !$('overlay').checked ? 'hidden' : 'visible'
  $('trace').setAttribute('class', active)
}
$('overlay').onchange = overlay
requestAnimationFrame(trace)
function show(name) {
  $('details').hidden = true
  $('directory').hidden = name !== 'poi'
  active = name
  const view = pages[name]
  document
    .querySelectorAll('[data-view]')
    .forEach((button) => button.setAttribute('aria-pressed', button.dataset.view === active))
  $('label').textContent = view.label
  $('title').textContent = view.name
  $('stats').textContent = view.info
  $('note').textContent = view.note
  overlay()
  if (!city) return
  city.select(null)
  const narrow = innerWidth / innerHeight
  const minRatio = { district: 1.67, street: 1.04, site: 1.04, profile: 1.15, poi: 1.04 }[name]
  const fovRatio = Math.tan((19 * Math.PI) / 180) / Math.tan((scale(innerWidth, innerHeight) * Math.PI) / 360)
  const distance = view.distance * Math.max(1, (minRatio * fovRatio) / narrow)
  const at = [...view.at]
  // In portrait the chart covers the bottom third. Reserve the open
  // part of the screen for the complete street instead of its midpoint.
  if (active === 'profile' && narrow < 0.86) at[0] -= (distance * 0.235) / 111320
  city.setCamera({ ...view, at, distance, height: 4 })
  city.tour(['site', 'profile', 'poi'].includes(active) ? [] : [pin], [], pin.id)
  const label = document.querySelector('#city [aria-label*="66 Evler"]')
  if (label) label.textContent = pin.name
}
function update() {
  if (city) {
    city.time($('time').value)
    city.weather($('rain').getAttribute('aria-pressed') === 'true' ? 'rain' : null)
  }
}
document
  .querySelectorAll('[data-view]')
  .forEach((button) => (button.onclick = () => show(button.dataset.view)))
$('time').onchange = update
$('rain').onclick = () => {
  $('rain').setAttribute('aria-pressed', $('rain').getAttribute('aria-pressed') !== 'true')
  update()
}
$('zoomIn').onclick = () => city?.zoom(0.72)
$('zoomOut').onclick = () => city?.zoom(1.4)
$('tilt').onclick = () => {
  if (!city) return
  const { angle, at, distance, rise } = city.gaze().cam
  city.setCamera({
    at,
    distance,
    facing: (-angle * 180) / Math.PI,
    rise: rise > 1.2 ? 0.6 : rise < 0.8 ? 0.99 : 1.38,
  })
}
$('rotate').onclick = () => city?.turn()
$('reset').onclick = () => show(active)
const named = layers.places.slice().sort((a, b) => a.name.localeCompare(b.name, 'tr'))
const placeList = $('place')
for (const [i, q] of named.entries()) placeList.add(new Option(q.name, String(i)))
placeList.selectedIndex = named.findIndex((q) => q.name.includes('Sahil Parkı'))
function locate(focus) {
  const q = named[placeList.selectedIndex]
  const at = point(q.x, q.z)
  const ring = layers.buildings.find((b) => b.id === q.buildingId)?.ring
  const x = (at[1] - 30.69) * 222640 * Math.cos((41.11 * Math.PI) / 180),
    y = (at[0] - 41.11) * 222640
  const line = ring
    ? ring.map(([a, b, h]) => [a, b, h + 0.4])
    : Array.from({ length: 32 }, (_, i) => [
        x + 18 * Math.cos((i * Math.PI) / 16),
        y + 18 * Math.sin((i * Math.PI) / 16),
        3,
      ])
  layers.poi = [[...line, line[0]]]
  pages.poi = {
    at,
    facing: 25,
    distance: ring ? 218 : 350,
    rise: 1.06,
    name: q.name,
    label: 'OPENCITIES · YER DİZİNİ',
    info: ring ? 'OSM yapı kaydı' : 'Yaklaşık harita konumu',
    note: ring
      ? 'Yapı izi OpenStreetMap üzerinde adlandırılmış.'
      : 'İşaret konumu tarif eder. İşletmenin güncelliği ve giriş noktası doğrulanmadı.',
  }
  $('location').textContent = at[0].toFixed(5) + '° K  ·  ' + at[1].toFixed(5) + '° D'
  if (focus) show('poi')
}
placeList.onchange = () => locate(true)
locate(false)
$('close').onclick = () => ($('details').hidden = true)
let start
$('city').addEventListener('pointerdown', (e) => (start = [e.clientX, e.clientY]))
$('city').addEventListener('pointerup', (e) => {
  if (!start || !city || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return

  const ctx = document.createElement('canvas').getContext('2d')
  const project = ([x, n, h], top) => {
    const v = new Vector3(x / 2, h + top, -n / 2).project(camera)
    return [((1 + v.x) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2, v.z]
  }
  let selected,
    near = Infinity
  for (const b of layers.buildings) {
    const roof = b.ring.map((q) => project(q, [846948674, 846948675].includes(b.id) ? 11.44 : b.height))
    if (roof[0][2] >= 1 || roof[0][2] >= near) continue
    const box = new Path2D()
    roof.forEach(([x, y], i) => box[i ? 'lineTo' : 'moveTo'](x, y))
    box.closePath()
    const ground = b.ring.map((q) => project(q, 0))
    for (let i = 0; i < roof.length; i++) {
      const j = (i + 1) % roof.length
      box.moveTo(...roof[i])
      box.lineTo(...roof[j])
      box.lineTo(...ground[j])
      box.lineTo(...ground[i])
      box.closePath()
    }
    if (ctx.isPointInPath(box, e.clientX, e.clientY)) {
      selected = b
      near = roof[0][2]
    }
  }
  $('details').hidden = !selected
  if (!selected) return
  $('which').textContent = selected.name || 'Yapı izi'
  const source = selected.id > 0 ? 'OpenStreetMap · ' + selected.id : 'Overture · Microsoft'
  const site = [846948674, 846948675].includes(selected.id)
  const label = selected.how === 'OSM' ? 'kayıtlı yükseklik' : 'tahmin · ' + selected.how
  $('numbers').textContent =
    source +
    '\n' +
    (site ? '9,28 m saçak · tahmin' : selected.height.toFixed(1).replace('.', ',') + ' m · ' + label) +
    (selected.roof ? '\nÇatı tonu · Sentinel-2 tahmini' : '')
})
show(active)
mountCity('#city', {
  base: 'offline',
  place: 'tr/yali-atlas',
  streamBuildings: false,
  label: 'Karasu Yalı Mahallesi üç boyutlu haritası. Sürükleyerek gezin. Kaydırarak yaklaşın.',
  onReady(view) {
    city = view
    document.querySelector('#city canvas').after($('trace'))
    if (land) paintHeight = hypsometry(layers.hills, layers.district[0])
    show(active)
    update()
    $('loading').hidden = true
  },
  onStop() {
    show('site')
    return true
  },
  onError(e) {
    $('loading').textContent = 'Harita açılamadı. WebGL 2 destekli bir tarayıcı kullanın.'
    console.error(e)
  },
})
