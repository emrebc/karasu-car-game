import type { createWorld } from '../world'
import type { Drive } from '../drive'
import { streets } from '../navigation'
import {
  directory,
  placeOrigin,
  landing,
  footprintAt,
  MapView,
  panorama,
  googleSearch,
  coordinate,
  type Spot,
  type Entry,
} from './model'
import registry from './directory.json'
import companies from './yali-registry.json'
import { mapRenderer } from './render'
import { gestures } from './input'

type Finder = ReturnType<typeof streets>
type Target = ReturnType<Finder>
export function createMap(
  world: ReturnType<typeof createWorld>,
  car: Drive,
  near: Finder,
  valid: (x: number, z: number) => boolean,
  travel: (p: Target, selected?: Spot) => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
  const menu = get<HTMLDialogElement>('menu'),
    canvas = get<HTMLCanvasElement>('full')
  const query = get<HTMLInputElement>('mapSearch'),
    results = get('mapResults')
  const mapLink = get<HTMLAnchorElement>('googleMaps'),
    panoLink = get<HTMLAnchorElement>('streetView')
  const named = streets(world.roads.filter((r) => r.name))
  const view = new MapView()
  const index = directory(world.roads, world.buildings, world.places, registry, companies)
  const renderer = mapRenderer(canvas, world, view, index.pois)
  let pending: Target | undefined, spot: Spot | undefined
  let frame = 0
  const distance = (pt: { x: number; z: number }) => Math.hypot(pt.x - car.x, pt.z - car.z)
  const metres = (d: number) =>
    d < 1000 ? Math.round(d) + ' m' : (d / 1000).toLocaleString('tr', { maximumFractionDigits: 1 }) + ' km'
  for (const key of ['Buildings', 'Places', 'Streets'] as const) {
    const button = get('toggle' + key)
    button.onclick = () => {
      renderer.layers[key] = !renderer.layers[key]
      button.setAttribute('aria-pressed', String(renderer.layers[key]))
      full()
    }
  }
  const info = get('destination')
  let anchor: { x: number; z: number } | undefined
  function placePopup(target: { x: number; z: number }) {
    const [x, y] = view.project(target.x, target.z)
    // Short landscape screens leave more room beside the pin than above it.
    const leftSpace = x - 29,
      rightSpace = view.width - x - 75
    const room = Math.max(leftSpace, rightSpace)
    const beside = Math.max(y, view.height - y) < info.offsetHeight + 29 && room >= 224
    info.style.maxWidth = beside ? room + 'px' : ''
    const w = info.offsetWidth,
      h = info.offsetHeight
    const above = y > view.height / 2
    const desiredX = beside ? (leftSpace > rightSpace ? x - w - 21 : x + 21) : x - w / 2
    const desiredY = beside ? y - h / 2 : above ? y - h - 21 : y + 21
    const left = Math.max(8, Math.min(desiredX, view.width - w - 54))
    const top = Math.max(8, Math.min(desiredY, view.height - h - 8))
    info.style.left = left + 'px'
    info.style.top = top + 'px'
    info.style.setProperty('--arrow', Math.max(18, Math.min(w - 18, x - left)) + 'px')
    info.classList.toggle('above', above)
    info.classList.toggle(
      'detached',
      Math.abs(x - left - w / 2) > w / 2 || (above ? y - top - h : top - y) < 12,
    )
  }
  function full() {
    if (!menu.open || !menu.classList.contains('atlas')) return
    renderer.draw(car, pending, spot)
    if (anchor) placePopup(anchor)
    get<HTMLButtonElement>('zoomIn').disabled = view.zoom >= 64
    get<HTMLButtonElement>('zoomOut').disabled = view.zoom <= 1
  }
  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        full()
      })
  }
  function roadName(p: Target) {
    if (p.name !== 'Yalı Mahallesi') return p.name
    const closest = named(p.x, p.z)
    return 'Adı kayıtlı değil · ' + closest.name + ' (' + Math.round(closest.distance) + ' m)'
  }
  function closeResults() {
    results.hidden = true
    query.setAttribute('aria-expanded', 'false')
  }
  function choose(p?: Target, s?: Spot, unavailable?: { x: number; z: number }) {
    pending = p
    spot = s
    closeResults()
    anchor = p ?? unavailable
    info.hidden = !anchor
    get('actions').hidden = !p
    if (!anchor) {
      full()
      return
    }
    info.scrollTop = 0
    get('location').textContent = p ? 'SEÇİLEN KONUM' : 'KONUM SEÇİMİ'
    get('distance').textContent = p ? metres(distance(s ?? p)) + ' · kuş uçuşu' : ''
    get('external').hidden = !p && !s
    get('street').textContent = s?.name || (p ? roadName(p) : 'Burada uygun bir yol yok')
    const notes: string[] = []
    if (s && !s.road) {
      const b = s.building
      if (s.place) notes.push(placeOrigin(s.place))
      if (b)
        notes.push(
          (b.source === 'Microsoft' ? 'Uydu tespiti' : 'OSM bina izi') +
            ' · ' +
            (b.levels
              ? (b.levelsSource?.endsWith(':visual')
                  ? 'Fotoğraftan tahmin '
                  : b.levelsSource && !/osm/i.test(b.levelsSource)
                    ? 'Tahmini '
                    : '') +
                b.levels +
                ' kat'
              : (b.heightSource === 'GBHM' ? 'Uydu tahmini ' : b.estimated ? 'Taban alanından tahmin ' : '') +
                Math.round(b.height) +
                ' m'),
        )
      if (b?.roofColorSource === 'Sentinel-2:estimate') notes.push('Çatı rengi · Sentinel-2 tahmini')
      if (b?.colorSource?.includes('visual')) notes.push('Cephe · Fotoğraftan tahmin')
      if (s.place?.address) notes.push(s.place.address)
      if (!s.place && b?.addresses?.length && b.name) notes.push(b.addresses.join(', '))
      if (p) notes.push(roadName(p) + ' · Hedefe ' + metres(p.distance))
    }
    if (p && (!s || s.road)) {
      const road = s?.road ?? world.roads.find((r) => r.id === p.roadId)
      if (road) {
        notes.push(
          [
            road.widthEstimated === false ? 'Genişlik' : 'Tahmini genişlik',
            road.width.toLocaleString('tr', { maximumFractionDigits: 1 }),
            'm',
          ].join(' ') + (road.oneway ? ' · Tek yön' : ''),
        )
      }
    }
    get('mapDetails').textContent = notes.join('\n')
    get('hint').textContent = p
      ? ''
      : s
        ? 'Yakınında uygun bir yol bulunamadı.'
        : 'Mahalle sınırları içindeki bir yola dokun.'
    mapLink.href = googleSearch(coordinate(s ?? anchor))
    panoLink.href = p ? panorama(p, s) : panorama(anchor)
    full()
  }
  function locate(s: Spot) {
    const p = landing(s, car.yaw, near, world.roads, valid)
    if (s.road && p) {
      s = { ...s, x: p.x, z: p.z, road: world.roads.find((r) => r.id === p.roadId) ?? s.road }
      view.focus(s, view.zoom)
    }
    choose(p, s, s)
  }
  function pick(a: number, b: number) {
    query.value = ''
    const pos = view.unproject(a, b)
    const poi = renderer.hit(a, b)
    if (poi) {
      locate(poi)
      return
    }
    if (!valid(pos.x, pos.z)) {
      choose(undefined, undefined, pos)
      return
    }
    const building =
      renderer.layers.Buildings && view.scale > 0.6 ? footprintAt(world.buildings, pos) : undefined
    if (building) {
      const links = building.id != null ? index.linked.get(building.id) : undefined
      locate({
        ...pos,
        building,
        name:
          building.name ||
          building.addresses?.[0] ||
          links?.map((l) => l.name).join(' · ') ||
          'Bina · Adı kayıtlı değil',
      })
      return
    }
    const p = near(pos.x, pos.z, car.yaw)
    if (!valid(p.x, p.z) || p.distance > Math.min(85, Math.max(9, 16 / view.scale)))
      choose(undefined, undefined, pos)
    else choose(p)
  }
  const clearPointers = gestures(canvas, view, schedule, pick)
  const show = (s: Spot) => {
    view.focus(s, Math.max(s.road ? 5 : 9, (s.road ? 1.1 : 2.1) / (view.scale / view.zoom)))
    locate(s)
    canvas.focus({ preventScroll: true })
  }
  function cancel() {
    if (!results.hidden) {
      closeResults()
      return true
    }
    if (!anchor) return false
    query.value = ''
    choose()
    return true
  }
  function entryButton(e: Entry) {
    const link = e.spot ? document.createElement('button') : document.createElement('a')
    const label = document.createElement('span'),
      info = document.createElement('small')
    label.textContent = e.title
    info.textContent = e.info
    link.append(label, info)
    if (link instanceof HTMLAnchorElement) {
      link.href = e.sourceURL ?? googleSearch(e.title + ', Yalı Mahallesi, Karasu, Sakarya')
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      info.textContent += e.sourceURL ? ' · SATSO ↗' : ' · Google Haritalar ↗'
    } else
      link.onclick = () => {
        query.value = e.title
        show(e.spot!)
      }
    return link
  }
  function search() {
    const text = query.value.trim()
    if (!text) {
      closeResults()
      return
    }
    results.replaceChildren()
    const values = index.find(text)
    for (const entry of values.slice(0, 40)) results.append(entryButton(entry))
    if (!values.length)
      results.append(entryButton({ title: text, key: text, info: 'Yerel kayıtlarda bulunamadı' }))
    results.hidden = false
    results.scrollTop = 0
    query.setAttribute('aria-expanded', 'true')
  }
  query.oninput = () => {
    if (anchor) choose()
    search()
  }
  query.onfocus = search
  query.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault()
      const first = results.firstElementChild as HTMLElement | null
      if (results.hidden) search()
      else if (e.key === 'Enter' && first instanceof HTMLButtonElement) first.click()
      else first?.focus()
    }
  }
  results.onkeydown = (e) => {
    const target = e.target as HTMLElement
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = e.key === 'ArrowUp' ? target.previousElementSibling : target.nextElementSibling
      ;((next ?? query) as HTMLElement).focus()
    }
  }
  menu.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('#searchBox')) closeResults()
  })
  get('confirmTravel').onclick = () => {
    if (pending) travel(pending, spot)
  }
  get('cancelTravel').onclick = () => {
    query.value = ''
    choose()
  }
  get('zoomIn').onclick = () => {
    view.magnify(1.6)
    full()
  }
  get('zoomOut').onclick = () => {
    view.magnify(1 / 1.6)
    full()
  }
  get('fitMap').onclick = () => {
    view.fit()
    full()
  }
  get('locateCar').onclick = () => {
    query.value = ''
    view.focus(car, Math.max(8, view.zoom, 1.5 / (view.scale / view.zoom)))
    choose()
  }
  new ResizeObserver(full).observe(canvas)
  function openMap() {
    clearPointers()
    view.fit()
    query.value = ''
    choose()
    canvas.focus({ preventScroll: true })
  }
  return { full, cancel, openMap }
}
