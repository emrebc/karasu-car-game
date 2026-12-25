import { powerLine } from './seafront'
import { readPad } from './gamepad'
import { reflections } from './reflections'
import './style.css'
import './menu.css'
import './map/atlas.css'
import { menuArt, optionGroup } from './menu'
import * as T from 'three'
import { chosen, paintKey, loadSelection, findModel, paintCar, retire, remember } from './car'
import { createGarage } from './garage'
import { Drive } from './drive'
import { createCity } from './city'
import { cameraClearance, streets, inside, followDistance } from './navigation'
import { hud, el } from './hud'
import { skyAndSea } from './sea'
import { Motor } from './audio'
async function init() {
  const { createWorld } = await import('./world')
  const view = el<HTMLCanvasElement>('view'),
    renderer = new T.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.13, 1900)
  const world = createWorld(scene),
    sky = skyAndSea(scene, world.coast)
  const clearance = cameraClearance(world.buildings)
  const { vegetation } = await import('./plants')
  const breeze = { value: 0 }
  const city = createCity(scene, world, vegetation(breeze))
  const roadside = city.obstacles.concat(powerLine(scene))
  const s = new Drive(world.spawn, world.buildings.concat(roadside)),
    selection = loadSelection(),
    near = streets(world.roads)
  let model = findModel(selection.id),
    car = model.createCar(scene)
  paintCar(car, chosen(model.spec, selection.paints))
  s.setDimensions(model.spec)
  const light = await sky
  const reflect = reflections(renderer, scene, camera, car.root)
  const audio = new Motor(),
    menu = el<HTMLDialogElement>('menu')
  const seaBoundary: [number, number][] = [...world.coast, [4500, -4500], [-4500, -4500]]
  let weather = 0
  const drawCovers = menuArt(world, s)
  optionGroup('weather', ['Yağmur sonrası', 'Açık hava', 'Yağmurlu'], (n) => {
    weather = n
    view.style.filter = weather === 2 ? 'saturate(.60) brightness(.87) contrast(.98)' : 'none'
  })
  const ui = hud(
    world,
    s,
    world.boundary,
    near,
    (x, z) => inside(x, z, world.boundary) && !inside(x, z, seaBoundary),
    (p) => {
      if (!p.oneway && clearance(p.x, p.z, p.yaw, 7) < 5 && clearance(p.x, p.z, p.yaw + Math.PI, 7) > 6)
        p = { ...p, yaw: p.yaw + Math.PI }
      reset(p)
    },
  )
  const keys = new Set<string>()
  let t = 0,
    last = 0,
    accum = 0,
    yaw = s.yaw,
    mode = 0,
    quality = 0,
    ratio = 1,
    turn = 0,
    drag = false,
    avg = 16,
    report = 0,
    timer = 0
  let boom = 0,
    previousMode = -1
  let safe = { ...world.spawn },
    road = near(s.x, s.z, s.yaw)
  const notice = (msg: string) => {
    el('notice').textContent = msg
    clearTimeout(timer)
    timer = window.setTimeout(() => (el('notice').textContent = ''), 1800)
  }
  function reset(p = near(s.x, s.z, s.yaw)) {
    if (!inside(p.x, p.z, world.boundary) || inside(p.x, p.z, seaBoundary))
      p = { ...near(safe.x, safe.z, safe.yaw), ...safe }
    s.reset(p)
    boom = 0
    yaw = p.yaw
    turn = 0
    road = near(s.x, s.z, s.yaw)
    safe = { ...p }
    keys.clear()
    menu.close()
    notice(road.name === 'Yalı Mahallesi' ? 'Yol adı kayıtlı değil' : road.name)
  }
  type Page = 'pauseHome' | 'atlas' | 'settings'
  let current: Page = 'pauseHome',
    fromHome = false
  function show(page: Page, direct = false) {
    if (!menu.open) {
      keys.clear()
      audio.tick(s, 0, true)
      drag = false
      fromHome = !direct
    }
    current = page
    for (const key of ['pauseHome', 'atlas', 'settings']) el(key).hidden = key !== page
    menu.classList.toggle('atlas', page === 'atlas')
    menu.classList.toggle('settings', page === 'settings')
    if (!menu.open) menu.showModal()
    if (page === 'atlas') ui.openMap()
    else if (page === 'settings') el('settingsBack').focus({ preventScroll: true })
    else {
      drawCovers(model.spec, el('road').textContent ?? 'Yalı Mahallesi')
      el('openAtlas').focus({ preventScroll: true })
    }
  }
  function back() {
    if (current === 'atlas' && ui.cancel()) return
    if (current === 'pauseHome' || !fromHome) menu.close()
    else show('pauseHome')
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        Math.sqrt(((quality === 2 ? 1.0 : quality === 1 ? 4 : 2.3) * 1e6) / innerWidth / innerHeight),
      ) * ratio,
    )
    renderer.setSize(innerWidth, innerHeight, false)
    if (menu.open) ui.full()
  }
  menu.addEventListener('close', () => {
    drag = false
    turn = 0
    last = 0
    resize()
  })
  resize()
  window.addEventListener('resize', resize)
  optionGroup('quality', ['Otomatik', 'Yüksek', 'Ekonomik'], (n) => {
    quality = n
    ratio = 1
    resize()
  })
  function sound(enabled: boolean) {
    audio.enabled = enabled
    el('sound').setAttribute('aria-pressed', String(enabled))
    audio.start()
  }
  const syncSound = optionGroup('soundSetting', ['Açık', 'Kapalı'], (n) => sound(!n))
  el('sound').setAttribute('aria-pressed', 'true')
  el('sound').onclick = () => {
    sound(!audio.enabled)
    syncSound(audio.enabled ? 0 : 1)
    notice(audio.enabled ? 'Ses açık' : 'Ses kapalı')
  }
  const cameras = ['Takip', 'Geniş takip', 'Kaput']
  const syncCamera = optionGroup('cameraSetting', cameras, (n) => {
    mode = n
  })
  el('camera').onclick = () => {
    mode = (mode + 1) % 3
    syncCamera(mode)
    notice(cameras[mode])
  }
  const garage = createGarage(selection, (draft) => {
    const next = findModel(draft.id)
    if (next !== model) {
      const replacement = next.createCar(scene)
      retire(car)
      car = replacement
      model = next
      s.setDimensions(model.spec)
      s.reset({ x: s.x, z: s.z, yaw: s.yaw })
      yaw = s.yaw
      turn = 0
    }
    Object.assign(selection, draft)
    const color = chosen(model.spec, selection.paints)
    paintCar(car, color)
    menu.close()
    last = 0
    audio.start()
    notice(remember(selection) ? model.spec.name + ' · ' + color[0] : 'Seçim yalnızca bu oturumda geçerli')
  })
  el('garageOpen').onclick = () => garage.open()
  el('mapOpen').onclick = () => show('atlas', true)
  el('openAtlas').onclick = () => show('atlas')
  el('settingsOpen').onclick = () => show('settings')
  el('settingsBack').onclick = el('expandMap').onclick = () => {
    fromHome = true
    show('pauseHome')
  }
  el('pause').onclick = () => show('pauseHome')
  el('mapClose').onclick = el('settingsDone').onclick = el('resume').onclick = () => menu.close()
  el('restart').onclick = () => reset({ ...near(world.spawn.x, world.spawn.z), ...world.spawn })
  el('recover').onclick = () => reset()
  menu.oncancel = (e) => {
    e.preventDefault()
    back()
  }
  window.addEventListener('keydown', (e) => {
    if (!ready || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return
    if (garage.visible()) return
    if (e.code === 'Escape') {
      e.preventDefault()
      if (menu.open) back()
      else show('pauseHome')
      return
    }
    if (e.code === 'Tab' && !menu.open) {
      e.preventDefault()
      show('atlas', true)
      return
    }
    if (menu.open && current === 'pauseHome' && ['ArrowRight', 'ArrowLeft'].includes(e.code)) {
      e.preventDefault()
      const tiles = [el('openAtlas'), el('garageOpen'), el('settingsOpen')]
      const index = tiles.findIndex((t) => t === document.activeElement)
      tiles[(index + (e.code === 'ArrowRight' ? 1 : 2)) % 3].focus()
      return
    }
    if (menu.open && e.target instanceof HTMLInputElement) return
    if (e.code === 'KeyG') {
      if (!menu.open) show('pauseHome')
      garage.open()
      return
    }
    if (e.code === 'KeyR') {
      reset()
      return
    }
    if (menu.open) return
    if (e.code === 'KeyC') el('camera').click()
    if (e.code === 'KeyM') el('sound').click()
    if (e.code === 'KeyH') el('hud').hidden = !el('hud').hidden
    if (e.code === 'Space') e.preventDefault()
    keys.add(e.code)
    audio.start()
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    keys.clear()
    drag = false
    if (ready && !menu.open && !garage.visible()) show('pauseHome')
  })
  window.addEventListener('pointerdown', () => audio.start())
  view.onpointerdown = (e) => {
    view.setPointerCapture(e.pointerId)
    drag = true
  }
  view.onpointermove = (e) => {
    if (drag) turn += e.movementX * 0.007
  }
  view.onlostpointercapture = () => (drag = false)
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      keys.add(b.dataset.key!)
    }
    b.onlostpointercapture = () => keys.delete(b.dataset.key!)
  })
  const held = (...codes: string[]) => Number(codes.some((k) => keys.has(k)))
  const dest = new T.Vector3()
  let ready = false
  function frame(ms: number) {
    const elapsed = last ? ms - last : 16,
      dt = Math.min(0.1, elapsed * 0.001)
    last = ms
    const pad = readPad(s, garage.visible())
    if (menu.open || garage.visible()) return
    const input = {
      throttle: held('KeyW', 'ArrowUp') || pad?.throttle || 0,
      brake: held('KeyS', 'ArrowDown') || pad?.brake || 0,
      steer: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') || pad?.steer || 0,
      handbrake: keys.has('Space') || !!pad?.handbrake,
    }
    if (input.throttle || input.brake) el('guide').hidden = true
    t += dt
    breeze.value = t
    accum += dt
    while (accum >= 1 / 120) {
      s.step(input, 1 / 120, road.onRoad)
      accum -= 1 / 120
    }
    road = near(s.x, s.z, s.yaw)
    if (!inside(s.x, s.z, world.boundary) || road.distance > 70 || inside(s.x, s.z, seaBoundary)) {
      reset({ ...road, ...safe })
      notice('Mahalle sınırı · Yola dönüldü')
    } else if (road.onRoad && inside(road.x, road.z, world.boundary) && !inside(road.x, road.z, seaBoundary))
      safe = { x: road.x, z: road.z, yaw: road.yaw }
    const speed = Math.abs(s.speed)
    if (!drag) turn *= Math.exp(-6 * dt)
    yaw += Math.atan2(Math.sin(s.yaw - yaw), Math.cos(s.yaw - yaw)) * (1 - Math.exp(-dt * 7))
    const front = mode === 2 && !keys.has('KeyB'),
      dir = (front ? s.yaw : yaw) + turn + (keys.has('KeyB') ? Math.PI : 0)
    const desired =
      mode === 1
        ? 9.4
        : 6.12 + (model.spec.length - model.spec.front - 2.476) * 0.75 + (model.spec.width - 1.81) * 1.1
    const available = front ? -1.08 : clearance(s.x, s.z, dir, desired)
    const d = followDistance(previousMode === mode ? boom : 0, available, dt)
    previousMode = mode
    boom = d
    const lift = front ? 0 : Math.min(2.8, (desired - d) * 0.54)
    camera.position.set(
      s.x + Math.sin(dir) * d,
      front
        ? model.spec.height * 0.76
        : lift + (mode === 1 ? 4.16 : 2.16 + (model.spec.height - 1.442) * 0.59),
      s.z + Math.cos(dir) * d,
    )
    dest.set(
      s.x - Math.sin(dir) * 10,
      front ? 0.28 : (mode === 1 ? -0.62 : -0.3) - lift * 2,
      s.z - Math.cos(dir) * 10,
    )
    camera.lookAt(dest)
    camera.rotateZ(T.MathUtils.clamp(s.lateralG, -1, 1) * 0.013)
    camera.fov =
      (front ? 65 : mode === 1 ? 51 : 48) +
      Math.min(11, speed * 0.24) +
      Math.max(0, 1.45 - camera.aspect) * 28
    camera.updateProjectionMatrix()
    car.update(s, input, dt)
    world.update(s.x, s.z, city.plantRoots)
    city.update(s.x, s.z)
    light(s.x, s.z, t, weather)
    audio.tick(s, input.throttle, false, weather === 2)
    ui.update(road.name, t)
    reflect(t, weather === 1 ? 2 : quality, avg > 21, car.root)
    renderer.render(scene, camera)
    if (!ready) {
      ready = true
      garage.open(true)
      el('loading').style.opacity = '0'
      setTimeout(() => (el('loading').hidden = true), 450)
      view.dataset.ready = '1'
    }
    avg += 0.055 * (elapsed - avg)
    if (t > report) {
      report = t + 1
      if (t > 3 && quality === 0) {
        const next = T.MathUtils.clamp(ratio + (avg > 23 ? -0.085 : avg < 17.6 ? 0.035 : 0), 0.62, 1)
        if (next !== ratio) {
          ratio = next
          resize()
        }
      }
    }
  }
  if (new URLSearchParams(location.search).has('test'))
    Object.assign(window, {
      inspectRoadside: () => roadside.map((o) => o.points),
      inspectDrive: () => ({
        vehicle: model.spec.id,
        paint: paintKey(chosen(model.spec, selection.paints)),
        x: s.x,
        z: s.z,
        speed: s.speed,
        yaw: s.yaw,
        fov: camera.fov,
        aspect: camera.aspect,
        mode,
        weather,
        quality,
        gear: s.gear,
        rpm: s.rpm,
        road: road.name,
        onRoad: road.onRoad,
        avg,
        ratio,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        buildings: world.buildings.length,
      }),
    })
  renderer.setAnimationLoop(frame)
}
init().catch((e) => {
  el('status').textContent = 'Yüklenemedi · ' + e.message
  console.error(e)
})
