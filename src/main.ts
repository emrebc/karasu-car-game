import { followOrbit } from './orbit'
import { harbour } from './harbour'
import { streetLife } from './street-life'
import { beachServices } from './beach-services'
import { beachCourts } from './beach-courts'
import promenade from './promenade.json'
import { createCoastalPark, createPlayground } from './coastal-park'
import { createGardens } from './gardens'
import { rearView } from './rear-view'
import { asset } from './asset'
import { instruments } from './instruments'
import { updateFinish, resetFinish } from './cars/finish'
import { createTraffic } from './traffic'
import { createExhaust } from './exhaust'
import { createBarriers } from './barriers'
import { Signals } from './signals'
import { tireSpray } from './spray'
import { film } from './film'
import { applySurfaceDetail, setSurfaceConditions } from './surface-detail'
import { powerLine } from './seafront'
import { readPad } from './gamepad'
import { reflections } from './reflections'
import { cockpit } from './cockpit'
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
export async function init(stage: (n: number, text: string) => void) {
  stage(2, 'Yalı Mahallesi haritası hazırlanıyor…')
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
  stage(3, 'Sokaklar ve binalar hazırlanıyor…')
  const park = createCoastalPark(scene, world)
  const city = createCity(scene, world, vegetation(breeze), park.planting)
  const roadside = city.obstacles.concat(powerLine(scene))
  const recreation = [
    harbour(scene,world),
    beachServices(scene),
    park,
    ...promenade.playgrounds.map(([x, z, angle]) => createPlayground(scene, x, z, -angle, -0.015)),
  ]
  for (const site of recreation) roadside.push(...site.obstacles)
  roadside.push(...beachCourts(scene, promenade.courts))
  const gardens = createGardens(scene, world, roadside, city.plantRoots, park.planting)
  roadside.push(...gardens.obstacles)
  const fixtures = streetLife(scene, roadside, city.plantRoots)
  roadside.push(...fixtures.obstacles)
  const barriers = createBarriers(scene, world)
  // Reject map targets and recovery points within a vehicle length of a closure,
  // including the centre of long spans, even when both ends are far away.
  const runs = barriers.map(({ points: [[x, z], [u, v]] }) => ({
    x,
    z,
    dx: u - x,
    dz: v - z,
    inv: 1 / ((u - x) ** 2 + (v - z) ** 2),
  }))
  const nearBarrier = (x: number, z: number) => {
    for (const r of runs) {
      const a = x - r.x,
        b = z - r.z,
        t = Math.max(0, Math.min(1, (a * r.dx + b * r.dz) * r.inv))
      if ((a - t * r.dx) ** 2 + (b - t * r.dz) ** 2 < 16) return true
    }
    return false
  }
  // Place the right tyres just inside the seaward curb on the one-way lane.
  const parked = {
    ...world.spawn,
    x: world.spawn.x + 0.65 * Math.cos(world.spawn.yaw),
    z: world.spawn.z - 0.65 * Math.sin(world.spawn.yaw),
  }
  const s = new Drive(parked, world.buildings.concat(roadside, barriers)),
    selection = loadSelection(),
    near = streets(world.roads)
  let model = findModel(selection.id),
    car = model.createCar(scene)
  paintCar(car, chosen(model.spec, selection.paints))
  s.setDimensions(model.spec)
  stage(4, 'Aydınlatma ve trafik yükleniyor…')
  const light = await sky
  const rear = rearView(renderer, scene)
  let virtualMirror: boolean | undefined
  // Two models put their centre glass outside the cockpit field of view.
  const mirrorVisible = () =>
    virtualMirror ?? (mode === 2 || (mode === 1 && ['mercedes', 'porsche'].includes(model.spec.id)))
  const reflect = reflections(renderer, scene, camera, car.root)
  const traffic = await createTraffic(scene, world)
  let density = 1
  const syncTraffic = optionGroup('traffic', ['Seyrek', 'Normal', 'Yoğun'], (n) => {
    density = n
  })
  syncTraffic(density)
  applySurfaceDetail(scene)
  renderer.info.autoReset = false
  const pipeline = film(renderer)
  const exhaust = createExhaust(scene)
  const spray = tireSpray(scene)
  camera.layers.enable(7)
  const audio = new Motor(),
    menu = el<HTMLDialogElement>('menu')
  const seaBoundary: [number, number][] = [...world.coast, [4500, -4500], [-4500, -4500]]
  const signals = new Signals()
  let running = false,
    crank = 0
  const ignition = el<HTMLButtonElement>('ignition')
  function motor(on: boolean) {
    running = on
    crank = on ? 0.62 : 0
    if (!on) s.rpm = 0
    ignition.textContent = on ? 'Motoru kapat' : 'Motoru çalıştır'
    ignition.setAttribute('aria-pressed', String(on))
    ignition.hidden = on && Math.abs(s.speed) > 0.3
  }
  motor(false)
  function toggleMotor() {
    if (menu.open || garage.visible()) return
    if (Math.hypot(s.speed, s.lateralSpeed) > 0.3) {
      notice('Önce aracı durdur')
      return
    }
    audio.start()
    motor(!running)
    ignition.blur()
  }
  ignition.onclick = toggleMotor
  let weather = 0
  const keyPanel = el<HTMLDialogElement>('keyPanel')
  el('bindings').onclick = el('pauseKeys').onclick = () => keyPanel.showModal()
  el('closeKeys').onclick = () => keyPanel.close()
  const photos = Array.from({ length: 4 }, (_, i) => {
    const img = new Image()
    img.alt = ''
    img.src = asset('menu/sky' + i + '.jpg')
    el('conditions').append(img)
    return img.decode().catch(() => {})
  })
  const drawCovers = menuArt(world, s)
  optionGroup('weather', ['Yağmur sonrası', 'Açık hava', 'Yağmurlu', 'Gece'], (n) => {
    if (weather === 3 || n === 3) signals.headlights = n === 3
    weather = n
    el('conditions').dataset.sky = String(n)
    pipeline.reset()
  })
  const ui = hud(
    world,
    s,
    world.boundary,
    near,
    (x, z) => inside(x, z, world.boundary) && !inside(x, z, seaBoundary) && !nearBarrier(x, z),
    (p) => {
      if (!p.oneway && clearance(p.x, p.z, p.yaw, 7) < 5 && clearance(p.x, p.z, p.yaw + Math.PI, 7) > 6)
        p = { ...p, yaw: p.yaw + Math.PI }
      reset(p)
    },
  )
  const switches = { KeyQ: 'left', KeyE: 'right', KeyX: 'hazard', KeyL: 'headlights' } as const
  const buttons = Object.values(switches).map((action) => {
    const button = el(action)
    button.onclick = () => {
      signals.toggle(action, s.yaw)
      button.blur()
    }
    return button
  })
  let shown = ''
  function updatePanel() {
    const next = signals.mode + signals.headlights + (signals.leftLamp || signals.rightLamp)
    if (next === shown) return
    shown = next
    for (const button of buttons) {
      const selected = button.id === 'headlights' ? signals.headlights : signals.mode === button.id
      button.setAttribute('aria-pressed', String(selected))
      button.classList.toggle(
        'lit',
        button.id === 'left'
          ? signals.leftLamp
          : button.id === 'right'
            ? signals.rightLamp
            : button.id === 'hazard'
              ? selected && signals.leftLamp
              : selected,
      )
    }
  }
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
  let slow = false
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
    if (!inside(p.x, p.z, world.boundary) || inside(p.x, p.z, seaBoundary) || nearBarrier(p.x, p.z))
      p = { ...near(safe.x, safe.z, safe.yaw), ...safe }
    pipeline.reset()
    signals.cancel()
    traffic.reset()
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
  let setup = true
  function configure(initial: boolean) {
    setup = initial
    menu.classList.toggle('setup', initial)
    el('settingsTitle').textContent = initial ? 'Sürüş ayarları' : 'Ayarlar'
    el('nextStep').textContent = initial ? 'Araç seç' : 'Sürüşe dön'
    el('setupBack').hidden = !initial
  }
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
    else if (page === 'settings') el(setup ? 'settingsDone' : 'settingsBack').focus({ preventScroll: true })
    else {
      el('activeSettings').textContent = ['weather', 'traffic', 'cameraSetting']
        .map((id) => el(id).querySelector('[aria-pressed="true"]')?.textContent)
        .join(' · ')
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
    pipeline.reset()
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
  const cameras = ['Takip', 'Araç içi', 'Kaput']
  const syncCamera = optionGroup('cameraSetting', cameras, (n) => {
    mode = n
  })
  el('camera').onclick = () => {
    mode = (mode + 1) % 3
    syncCamera(mode)
    notice(cameras[mode])
  }
  const garage = createGarage(scene.environment!, selection, (draft) => {
    configure(false)
    const next = findModel(draft.id)
    if (next !== model) {
      const replacement = next.createCar(scene)
      applySurfaceDetail(replacement.root)
      retire(car)
      signals.cancel()
      resetFinish()
      car = replacement
      model = next
      s.setDimensions(model.spec)
      traffic.reset()
      s.reset({ x: s.x, z: s.z, yaw: s.yaw })
      yaw = s.yaw
      turn = 0
    }
    pipeline.reset()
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
  el('setupBack').onclick = () => {
    el<HTMLDialogElement>('garage').close()
    show('settings', true)
  }
  el('settingsDone').onclick = () => {
    menu.close()
    if (setup) garage.open(true)
  }
  el('mapClose').onclick = el('resume').onclick = () => menu.close()
  el('restart').onclick = () => {
    motor(false)
    reset({ ...near(parked.x, parked.z), ...parked })
  }
  el('recover').onclick = () => reset()
  menu.oncancel = (e) => {
    e.preventDefault()
    if (!setup) back()
  }
  window.addEventListener('keydown', (e) => {
    if (!ready || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return
    if (keyPanel.open || garage.visible() || setup) return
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
    if (e.code === 'KeyK') {
      toggleMotor()
      return
    }
    if (Object.hasOwn(switches, e.code)) signals.toggle(switches[e.code as keyof typeof switches], s.yaw)
    if (e.code === 'KeyC') el('camera').click()
    if (e.code === 'KeyM') el('sound').click()
    if (e.code === 'KeyV') virtualMirror = !mirrorVisible()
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
    if (drag) {turn += e.movementX * 0.007; if(mode===1)turn=T.MathUtils.clamp(turn,-1.35,1.35)}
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
    if (!running && (input.throttle || input.brake)) motor(true)
    crank = Math.max(0, crank - dt)
    ignition.hidden = Math.hypot(s.speed, s.lateralSpeed) > 0.3
    if (input.throttle || input.brake) el('guide').hidden = true
    t += dt
    breeze.value = t
    accum += dt
    while (accum >= 1 / 120) {
      if (!running || crank > 0) {
        s.step({ ...input, throttle: 0, brake: 0, handbrake: true }, 1 / 120, road.onRoad)
        s.rpm = running ? 220 + 630 * (1 - crank / 0.62) : 0
      } else s.step(input, 1 / 120, road.onRoad)
      traffic.step(s, model.spec, 1 / 120, density)
      accum -= 1 / 120
    }
    road = near(s.x, s.z, s.yaw)
    if (!inside(s.x, s.z, world.boundary) || road.distance > 70 || inside(s.x, s.z, seaBoundary)) {
      reset({ ...road, ...safe })
      notice('Mahalle sınırı · Yola dönüldü')
    } else if (
      road.onRoad &&
      inside(road.x, road.z, world.boundary) &&
      !inside(road.x, road.z, seaBoundary) &&
      !nearBarrier(road.x, road.z)
    )
      safe = { x: road.x, z: road.z, yaw: road.yaw }
    const speed = Math.abs(s.speed)
    if (!drag) turn = followOrbit(turn,speed,input.throttle,dt)
    yaw += Math.atan2(Math.sin(s.yaw - yaw), Math.cos(s.yaw - yaw)) * (1 - Math.exp(-dt * 7))
    const insideCar = mode === 1 && !keys.has('KeyB')
    const front = mode === 2 && !keys.has('KeyB'),
      dir = (front ? s.yaw : yaw) + turn + (keys.has('KeyB') ? Math.PI : 0)
    const desired =
      6.12 + (model.spec.length - model.spec.front - 2.476) * 0.75 + (model.spec.width - 1.81) * 1.1
    const available = front
      ? model.spec.id === 'ferrari'
        ? -1.34
        : -1.08
      : clearance(s.x, s.z, dir, desired)
    const d = followDistance(previousMode === mode ? boom : 0, available, dt)
    if (previousMode !== mode) pipeline.reset()
    previousMode = mode
    boom = d
    const lift = front ? 0 : Math.min(2.8, (desired - d) * 0.54)
    camera.position.set(
      s.x + Math.sin(dir) * d,
      front
        ? model.spec.height * (model.spec.id === 'ferrari' ? 0.84 : 0.76)
        : lift + (2.16 + (model.spec.height - 1.442) * 0.59),
      s.z + Math.cos(dir) * d,
    )
    dest.set(s.x - Math.sin(dir) * 10, front ? 0.28 : -0.3 - lift * 2, s.z - Math.cos(dir) * 10)
    camera.lookAt(dest)
    camera.rotateZ(T.MathUtils.clamp(s.lateralG, -1, 1) * 0.013)
    camera.fov = (front ? 65 : 48) + Math.min(11, speed * 0.24) + Math.max(0, 1.45 - camera.aspect) * 28
    camera.near = 0.13
    signals.step(dt, s.yaw, s.steering)
    audio.indicator(signals.leftLamp || signals.rightLamp)
    updatePanel()
    car.update(
      s,
      { ...input, leftLamp: signals.leftLamp, rightLamp: signals.rightLamp, headlights: signals.headlights },
      dt,
    )
    world.ride(car.root, dt)
    cockpit(camera, car.root, model.spec.id, insideCar, turn, speed, weather, t)
    camera.updateProjectionMatrix()
    instruments(car.root, model.spec.id, insideCar, s)
    traffic.render(weather)
    audio.tick(
      s,
      input.throttle,
      false,
      weather === 2,
      model.spec.id,
      road.onRoad,
      running,
      insideCar,
      traffic.horn,
      Math.cos(dir - s.yaw),input.brake,
    )
    exhaust(car.root, model.spec.id, dt, s.speed, input.throttle, weather, quality, running, audio.pop)
    spray(car.root, dt, road.onRoad ? s.speed : 0, weather, quality, s.slip)
    world.update(s.x, s.z, city.plantRoots)
    city.update(s.x, s.z)
    gardens.update(s.x, s.z)
    fixtures.update(s.x, s.z, weather)
    for (const site of recreation) site.update(s.x, s.z, weather)
    light(s.x, s.z, t, weather, car.root, signals.headlights)
    ui.update(road.name, t)
    slow = avg > (slow ? 18 : 22)
    updateFinish(dt, speed, s.lateralG, road.onRoad, weather)
    setSurfaceConditions(weather, quality, slow, t)
    renderer.info.reset()
    const overlay = mirrorVisible() && !keys.has('KeyB') && !el('hud').hidden
    reflect(t, quality, slow, car.root, weather !== 1, () =>
      rear.capture(car.root, t, overlay || insideCar, slow || quality === 2),
    )
    pipeline.render(scene, camera, {
      root: car.root,
      spec: model.spec,
      speed,
      dt,
      mode,
      weather,
      quality,
      slow,
    })
    if (overlay) rear.show()
    if (!ready) {
      ready = true
      stage(6, 'Sürüş hazır')
      configure(true)
      show('settings', true)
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
        running,
        elapsed: t, orbit: turn,
        vehicle: model.spec.id,
        virtualMirror: mirrorVisible(),
        paint: paintKey(chosen(model.spec, selection.paints)),
        x: s.x,
        z: s.z,
        speed: s.speed,
        yaw: s.yaw,
        fov: camera.fov,
        aspect: camera.aspect,
        mode,
        weather,
        barriers: barriers.length,
        traffic: traffic.stats,
        quality,
        gear: s.gear,
        signal: signals.mode,
        leftLamp: signals.leftLamp,
        rightLamp: signals.rightLamp,
        headlights: signals.headlights,
        rpm: s.rpm,
        road: road.name,
        onRoad: road.onRoad,
        avg,
        ratio,
        ...pipeline.stats,
        buildings: world.buildings.length,
      }),
    })
  await Promise.all(photos)
  stage(5, 'Görüntü hazırlanıyor…')
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  renderer.setAnimationLoop(frame)
}
