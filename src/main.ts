import { pathAhead } from './lookahead'
import { mobileRender, renderDensity } from './mobile-render'
import { teachersSource, gate66 } from './site66'
import { loadLandmarks } from './landmarks'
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
import { loadMaterials, materialStats } from './materials'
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
import { setPlate } from './plates'
import { chosen, paintKey, loadSelection, findModel, paintCar, retire, remember } from './car'
import { createGarage } from './garage'
import { AutoStart, Drive } from './drive'
import { createCity } from './city'
import { cameraClearance, streets, inside, followDistance } from './navigation'
import { hud, el } from './hud'
import { skyAndSea } from './sea'
import { Motor } from './audio'
export async function init(stage: (n: number, text: string) => void) {
  stage(2, 'Yalı Mahallesi haritası hazırlanıyor…')
  const view = el<HTMLCanvasElement>('view'),
    renderer = new T.WebGLRenderer({ canvas: view, antialias: !mobileRender, powerPreference: 'high-performance' })
  const [{ createWorld }] = await Promise.all([import('./world'), loadMaterials(renderer)])
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.13, 1900)
  // One simulation step feeds the same transforms to the cube, road,
  // mirror, shadows and main camera. Avoid a full traversal per view.
  scene.matrixWorldAutoUpdate = false
  const world = createWorld(scene),
    sky = skyAndSea(scene, world.coast)
  const clearance = cameraClearance(world.buildings)
  const { vegetation } = await import('./plants')
  const breeze = { value: 0 }
  stage(3, 'Sokaklar ve binalar hazırlanıyor…')
  const park = createCoastalPark(scene, world)
  const landmarks = await loadLandmarks(scene, world.buildings)
  const city = createCity(scene, world, vegetation(breeze), park.planting, landmarks.loaded)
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
  // Interior trim, seats and brake hardware are enclosed by the body and
  // tyres. Keep their shading, but skip the duplicate mobile shadow draws.
  function setupShadows(root: T.Group) {
    if (!mobileRender) return
    root.traverse((mesh) => {
      const finish = mesh.userData.finishKey
      if (finish && !['bodyPaint', 'rubber', 'blackTrim'].includes(finish)) mesh.castShadow = false
    })
  }
  setupShadows(car.root)
  paintCar(car, chosen(model.spec, selection.paints))
  setPlate(car.root, selection.plates.get(selection.id))
  s.setDimensions(model.spec)
  stage(4, 'Aydınlatma ve trafik yükleniyor…')
  const light = await sky
  const rear = rearView(renderer, scene)
  let virtualMirror: boolean | undefined
  // Two models put their centre glass outside the cockpit field of view.
  const mirrorVisible = () =>
    virtualMirror ?? (mode === 2 || (mode === 1 && ['mercedes', 'porsche'].includes(model.spec.id)))
  const reflect = reflections(renderer, scene, camera, car.root, landmarks.panes)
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
  const starter = new AutoStart()
  function prepareEngine() {
    starter.reset()
    s.rpm = 0
    audio.resetEngine()
  }
  prepareEngine()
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
  let night = false
  function refreshSky() {
    el('conditions').dataset.sky = String(night ? 3 : weather)
    pipeline.reset()
  }
  optionGroup('timeOfDay', ['Gündüz', 'Gece'], (n) => {
    if (night === Boolean(n)) return
    night = Boolean(n)
    signals.headlights = night
    refreshSky()
  })
  const syncWeather = optionGroup('weather', ['Açık', 'Yağmurlu', 'Yağmur sonrası'], (n) => {
    weather = [1, 2, 0][n]
    refreshSky()
  })
  syncWeather(2)
  const ui = hud(
    world,
    s,
    world.boundary,
    near,
    (x, z) => inside(x, z, world.boundary) && !inside(x, z, seaBoundary) && !nearBarrier(x, z),
    (p, selected) => {
      if (!p.oneway && clearance(p.x, p.z, p.yaw, 7) < 5 && clearance(p.x, p.z, p.yaw + Math.PI, 7) > 6)
        p = { ...p, yaw: p.yaw + Math.PI }
      reset(p)
      const id = selected?.building?.id
      if(mode === 0 && selected?.place?.source === teachersSource) {
        const angle = Math.atan2(s.x - gate66.x, s.z - gate66.z) - s.yaw
        arrivalAngle = Math.atan2(Math.sin(angle), Math.cos(angle))
        arrivalFov = 71
        arrivalMargin = 3.12 // stay on the road side of the opposite lamp post
        arrival = 1
        leaving = false
      } else if (mode === 0 && selected?.building && id && (landmarks.loaded.has(id) || id === 991193771 || selected.place?.buildingId === id)) {
        const points = selected.building.points
        const directed = (landmarks.loaded.has(id) || id === 991193771) && points.length === 4
        const target = directed ? points.slice(2) : points
        const x = target.reduce((sum, p) => sum + p[0], 0) / target.length
        const z = target.reduce((sum, p) => sum + p[1], 0) / target.length
        const angle = Math.atan2(s.x - x, s.z - z) - s.yaw
        arrivalFov = id === 942466046 ? 76 : directed ? 59 : 66
        arrivalAngle = Math.atan2(Math.sin(angle), Math.cos(angle))
        arrival = 1
        leaving = false
      }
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
    targetWidth = 1,
    turn = 0,
    drag = false,
    avg = 16,
    detail = 1,
    timer = 0
  let arrival = 0, arrivalAngle = 0, arrivalFov = 48, arrivalMargin = 1.55, leaving = false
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
    arrival = 0
    arrivalMargin = 1.55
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
      el('activeSettings').textContent = ['timeOfDay', 'weather', 'traffic', 'cameraSetting']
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
    const pixelRatio = renderDensity(innerWidth, innerHeight, devicePixelRatio, quality, mobileRender)
    targetWidth = Math.floor(innerWidth * pixelRatio)
    if (view.width !== targetWidth || view.height !== Math.floor(innerHeight * pixelRatio) ||
        renderer.getPixelRatio() !== pixelRatio)
      renderer.setDrawingBufferSize(innerWidth, innerHeight, pixelRatio)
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
    avg = 16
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
  }
  const garage = createGarage(scene.environment!, selection, (draft) => {
    configure(false)
    const next = findModel(draft.id)
    if (next !== model) {
      const replacement = next.createCar(scene)
      setupShadows(replacement.root)
      applySurfaceDetail(replacement.root)
      retire(car)
      signals.cancel()
      resetFinish()
      car = replacement
      model = next
      s.setDimensions(model.spec)
      traffic.reset()
      s.reset({ x: s.x, z: s.z, yaw: s.yaw })
      prepareEngine()
      yaw = s.yaw
      turn = 0
    }
    pipeline.reset()
    Object.assign(selection, draft)
    const color = chosen(model.spec, selection.paints)
    paintCar(car, color)
    setPlate(car.root, selection.plates.get(selection.id))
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
    reset({ ...near(parked.x, parked.z), ...parked })
    prepareEngine()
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
  const unlockAudio = () => audio.start()
  window.addEventListener('pointerdown', unlockAudio)
  // Touch activation may only be granted on release.
  window.addEventListener('touchend', unlockAudio, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && audio.ctx) audio.start()
  })
  view.onpointerdown = (e) => {
    view.setPointerCapture(e.pointerId)
    drag = true
    turn += arrivalAngle * T.MathUtils.smoothstep(arrival, 0, 1)
    arrivalAngle = 0
    leaving = true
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
    if (input.throttle || input.brake) el('guide').hidden = true
    t += dt
    breeze.value = t
    accum += dt
    while (accum >= 1 / 120) {
      starter.step(s, input, 1 / 120, road.onRoad)
      traffic.step(s, model.spec, 1 / 120, density)
      accum -= 1 / 120
    }
    // The starter can turn before the drivetrain and engine sound take pedal input.
    if (!starter.running) input.throttle = input.brake = 0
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
    // A map arrival changes the chase view only. Vehicle heading stays aligned to the road.
    if (mode !== 0 || keys.has('KeyB')) arrival = 0
    if (input.throttle || input.brake || speed > 0.5) leaving = true
    if (leaving && arrival) arrival = Math.max(0, arrival - dt * 1.9)
    const focus = T.MathUtils.smoothstep(arrival, 0, 1)
    if (!drag) turn = followOrbit(turn,speed,input.throttle,dt)
    yaw += Math.atan2(Math.sin(s.yaw - yaw), Math.cos(s.yaw - yaw)) * (1 - Math.exp(-dt * 7))
    const insideCar = mode === 1 && !keys.has('KeyB')
    const front = mode === 2 && !keys.has('KeyB'),
      dir = yaw + focus * arrivalAngle + turn + (keys.has('KeyB') ? Math.PI : 0)
    const desired =
      6.12 + (model.spec.length - model.spec.front - 2.476) * 0.75 + (model.spec.width - 1.81) * 1.1
    if (previousMode !== mode) pipeline.reset()
    if (!front && !insideCar) {
      // The GIS rings stop at the wall. On a side-facing arrival a balcony
      // on the opposite lot can project another 1.36 m into the camera path.
      const reserve = arrivalMargin * focus
      const available = Math.max(0.45, clearance(s.x, s.z, dir, desired + reserve) - reserve)
      boom = followDistance(previousMode === mode ? boom : 0, available, dt)
      const lift = Math.min(2.8, (desired - boom) * 0.54)
      camera.position.set(
        s.x + Math.sin(dir) * boom,
        lift + focus * 1.2 + 2.16 + (model.spec.height - 1.442) * 0.59,
        s.z + Math.cos(dir) * boom,
      )
      dest.set(s.x - Math.sin(dir) * 10, -0.3 - lift * 2 + focus * 6.1, s.z - Math.cos(dir) * 10)
      camera.lookAt(dest)
      camera.rotateZ(T.MathUtils.clamp(s.lateralG, -1, 1) * 0.013)
      camera.fov = 48 + focus * (arrivalFov - 48) + Math.min(11, speed * 0.24) + Math.max(0, 1.45 - camera.aspect) * 28
      camera.near = 0.13
    }
    previousMode = mode
    signals.step(dt, s.yaw, s.steering)
    audio.indicator(signals.leftLamp || signals.rightLamp)
    updatePanel()
    car.update(
      s,
      { ...input, leftLamp: signals.leftLamp, rightLamp: signals.rightLamp, headlights: signals.headlights },
      dt,
    )
    world.ride(car.root, dt)
    cockpit(camera, car.root, model.spec.id, insideCar, turn, s, weather, t, night, front ? model.spec.height : 0)
    camera.updateProjectionMatrix()
    instruments(car.root, model.spec.id, insideCar, s)
    traffic.render(weather, night)
    audio.tick(
      s,
      input.throttle,
      false,
      weather === 2,
      model.spec.id,
      road.onRoad,
      starter.active,
      insideCar,
      traffic.horn,
      Math.cos(dir - s.yaw),input.brake,Math.sin(dir - s.yaw),
    )
    exhaust(car.root, model.spec.id, dt, s.speed, input.throttle, weather, quality, starter.running, audio.pop)
    spray(car.root, dt, road.onRoad ? s.speed : 0, weather, quality, s.slip)
    world.update(s.x, s.z, city.plantRoots)
    world.updateGrass(s.x, s.z, !mobileRender && quality !== 2, t)
    const ahead = pathAhead(s, mobileRender)
    city.update(s.x, s.z, false, ahead)
    landmarks.update(s.x, s.z, night)
    gardens.update(s.x, s.z)
    fixtures.update(s.x, s.z, night)
    for (const site of recreation) site.update(s.x, s.z, night)
    light(s.x, s.z, t, weather, car.root, signals.headlights, night)
    ui.update(road.name, t)
    updateFinish(dt, speed, s.lateralG, road.onRoad, weather)
    detail = setSurfaceConditions(weather, quality, t)
    scene.updateMatrixWorld()
    renderer.info.reset()
    const overlay = mirrorVisible() && !keys.has('KeyB') && !el('hud').hidden
    reflect(t, quality, car.root, weather !== 1, () =>
      rear.capture(car.root, t, overlay || insideCar, mobileRender || quality === 2),
    )
    pipeline.render(scene, camera, {
      // Reproject paint and plates in the same suspension frame.
      root: car.body,
      spec: model.spec,
      speed,
      dt,
      mode,
      weather,
      quality,
    })
    if (overlay) rear.show()
    // Frame time is diagnostic only. Never lower the selected rendering preset.
    avg += 0.055 * (elapsed - avg)
  }
  if (new URLSearchParams(location.search).has('test'))
    Object.assign(window, {
      inspectRoadside: () => roadside.map((o) => o.points),
      inspectMount: () => ({
        pitch: car.body.rotation.x,
        roll: car.body.rotation.z,
        fixed: ['TR plaka', 'Plaka çerçeveleri ve vidalar'].every((name) => {
          const mesh = car.body.getObjectByName(name)
          return mesh?.parent === car.body && mesh.matrixWorld.equals(car.body.matrixWorld)
        }),
      }),
      inspectDrive: () => ({
        streaming: city.streaming(),
        materials: materialStats(),
        running: starter.running,
        starting: starter.active && !starter.running,
        elapsed: t, orbit: turn,
        vehicle: model.spec.id,
        virtualMirror: mirrorVisible(),
        plate: car.root.getObjectByName('TR plaka')?.userData.registration,
        paint: paintKey(chosen(model.spec, selection.paints)),
        x: s.x,
        z: s.z,
        speed: s.speed,
        yaw: s.yaw,
        fov: camera.fov,
        cameraX: camera.position.x,
        cameraZ: camera.position.z,
        aspect: camera.aspect,
        mode,
        weather,
        night,
        barriers: barriers.length,
        traffic: traffic.stats,
        quality,
        mobileRender,
        gear: s.gear,
        signal: signals.mode,
        leftLamp: signals.leftLamp,
        rightLamp: signals.rightLamp,
        headlights: signals.headlights,
        rpm: s.rpm,
        road: road.name,
        onRoad: road.onRoad,
        avg,
        ratio: view.width / Math.max(1, targetWidth),
        detail,
        ...pipeline.stats,
        buildings: world.buildings.length,
      }),
    })
  await Promise.all(photos)
  stage(5, 'Görüntü hazırlanıyor…')
  // One real frame installs the lighting, probe materials and camera before
  // compilation. Keep the simulation stopped until the first drive is ready.
  frame(await new Promise<number>((resolve) => requestAnimationFrame(resolve)))
  await pipeline.prewarm(scene, camera, landmarks.loaded)
  if (!mobileRender) {
    stage(5, 'Yoğun cepheler ekran kartına aktarılıyor…')
    await city.prewarm(renderer)
  }
  ready = true
  stage(6, 'Sürüş hazır')
  configure(true)
  show('settings', true)
  el('loading').style.opacity = '0'
  setTimeout(() => (el('loading').hidden = true), 450)
  view.dataset.ready = '1'
  renderer.setAnimationLoop(frame)
}
