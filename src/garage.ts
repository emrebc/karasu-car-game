import { asset } from './asset'
import { Reflector } from 'three/addons/objects/Reflector.js'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { paintKey, chosen, findModel, models, paintCar, retire, type Selection } from './car'
import { el } from './hud'
import './garage.css'

// One on-demand studio. A preview never mutates the active car or its probe.
function studio(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, Math.max(1.35, devicePixelRatio)))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.91
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(22, 1, 0.05, 70)
  const room = new RoomEnvironment()
  // Wide overhead strip lights make the curvature of the paint readable.
  for (const side of [-1, 1]) {
    const box = new T.Mesh(
      new T.BoxGeometry(0.06, 0.88, 8),
      new T.MeshBasicMaterial({ color: new T.Color(5, 5.3, 5.6) }),
    )
    box.position.set(side * 4, 2.5, 0)
    room.add(box)
  }
  const pm = new T.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(room, 0.025).texture
  scene.environmentIntensity = 0.66
  pm.dispose()
  room.dispose()
  const sun = new T.DirectionalLight(0xffedd9, 1.95)
  sun.position.set(-5, 6, -4)
  const rim = new T.DirectionalLight(0xcbe0ff, 2.5)
  rim.position.set(3, 3, 2)
  scene.add(sun, rim)
  // The floor is visible only through the blurred reflection of the actual
  // tyres and body. Render only on interaction, never in the driving loop.
  const floor = new Reflector(new T.PlaneGeometry(24, 24), {
    textureWidth: 832,
    textureHeight: 440,
    multisample: 0,
  })
  floor.rotation.x = -Math.PI / 2
  floor.renderOrder = -2
  const mat = floor.material as T.ShaderMaterial
  mat.transparent = true
  mat.depthWrite = false
  mat.fragmentShader = `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    void main(){
      vec2 p=vUv.xy/vUv.w;
      vec4 c=vec4(0.);
      for(int i=-3;i<=3;i++){
        float shift=float(i);
        c+=texture2D(tDiffuse,p+shift*vec2(.0009,.006))*(4.-abs(shift))/16.;
      }
      gl_FragColor=vec4(c.rgb,.19*c.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  scene.add(floor)
  let preview: ReturnType<(typeof models)[number]['createCar']> | undefined
  let model = models[0],
    angle = -2.26,
    pitch = 0.154,
    queued = false
  function render() {
    queued = false
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || !preview) return
    const { height, length, front } = model.spec
    const offset = length / 2 - front
    const size = new T.Vector2()
    renderer.getSize(size)
    if (size.x !== w || size.y !== h) renderer.setSize(w, h, false)
    cam.aspect = w / h
    const distance = Math.max(
      8.45 + 4.8 * Math.max(0, pitch - 0.22),
      (length + (w < 600 ? 1.2 : 2.12)) / (2 * cam.aspect * Math.tan((cam.fov * Math.PI) / 360)),
    )
    const center = height * 0.49
    cam.position.set(
      distance * Math.sin(angle),
      center + distance * pitch,
      distance * Math.cos(angle) + offset,
    )
    cam.lookAt(0, center + 0.045, offset)
    // Leave space above the vehicle for the model name.
    cam.setViewOffset(w, h, 0, -h * 0.058, w, h)
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
  }
  function queue() {
    if (!queued) {
      queued = true
      requestAnimationFrame(render)
    }
  }
  const observer = new ResizeObserver(queue)
  observer.observe(canvas)
  let x = 0,
    y = 0
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    x = e.clientX
    y = e.clientY
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    angle -= (e.clientX - x) * 0.011
    pitch = T.MathUtils.clamp(pitch + (e.clientY - y) * 0.004, 0.035, 0.75)
    x = e.clientX
    y = e.clientY
    queue()
  }
  canvas.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    angle += e.key === 'ArrowLeft' ? 0.24 : e.key === 'ArrowRight' ? -0.24 : 0
    pitch = T.MathUtils.clamp(
      pitch + (e.key === 'ArrowUp' ? 0.08 : e.key === 'ArrowDown' ? -0.08 : 0),
      0.035,
      0.75,
    )
    queue()
  }
  return {
    show(draft: Selection) {
      const next = findModel(draft.id)
      if (!preview || next !== model) {
        if (preview) retire(preview)
        model = next
        preview = next.createCar(scene)
      }
      paintCar(preview, chosen(model.spec, draft.paints))
      queue()
    },
    // Capture only when accepting a car, so the pause card also shows its paint.
    capture(target: HTMLCanvasElement) {
      const shot = new T.PerspectiveCamera(15.8, target.width / target.height, 0.05, 70)
      shot.position.set(-7.25, 1.98, -4.84)
      shot.lookAt(0, model.spec.height * 0.46, model.spec.length * 0.5 - model.spec.front - 0.14)
      floor.visible = false
      renderer.setSize(
        target.width / renderer.getPixelRatio(),
        target.height / renderer.getPixelRatio(),
        false,
      )
      renderer.render(scene, shot)
      const ctx = target.getContext('2d')!
      ctx.clearRect(0, 0, target.width, target.height)
      ctx.drawImage(canvas, 0, 0, target.width, target.height)
      floor.visible = true
    },
    clear() {
      if (preview) retire(preview)
      preview = undefined
      renderer.renderLists.dispose()
    },
  }
}

export function createGarage(saved: Selection, apply: (value: Selection) => void) {
  const panel = el<HTMLDialogElement>('garage')
  const list = el('choices'),
    swatches = el('swatches')
  let draft: Selection, viewer: ReturnType<typeof studio> | undefined
  el('carCount').textContent = String(models.length).padStart(2, '0')
  let launch = false
  function refresh() {
    const { spec } = findModel(draft.id)
    const paint = chosen(spec, draft.paints)
    const [name, code] = paint
    el('paintName').textContent = name + (code ? ' · ' + code : '')
    for (const b of swatches.children)
      b.setAttribute('aria-pressed', String(b.getAttribute('data-code') === paintKey(paint)))
    viewer!.show(draft)
  }
  function select(id: string) {
    draft.id = id
    const { spec } = findModel(id)
    el('carIndex').textContent = String(models.findIndex((m) => m.spec === spec) + 1).padStart(2, '0')
    el('carTitle').textContent = spec.name
    el('generation').textContent = spec.generation
    for (const b of list.children) b.setAttribute('aria-pressed', String(b.getAttribute('data-car') === id))
    swatches.replaceChildren()
    for (const color of spec.colors) {
      const [name, code, hex] = color
      const b = document.createElement('button')
      b.dataset.code = paintKey(color)
      b.setAttribute('aria-label', name + ' ' + code)
      b.title = name + ' ' + code
      b.style.setProperty('--paint', hex)
      b.onclick = () => {
        draft.paints.set(id, paintKey(color))
        refresh()
      }
      swatches.append(b)
    }
    refresh()
  }
  for (const { spec } of models) {
    const b = document.createElement('button')
    b.dataset.car = spec.id
    const name = document.createElement('span'),
      img = document.createElement('img')
    img.src = asset('garage/' + spec.id + '.webp')
    img.alt = ''
    name.textContent = spec.name
      .replace('Mercedes-Benz', 'Mercedes')
      .replace('Volkswagen', 'VW')
      .replace(' LP 700-4', '')
    b.setAttribute('aria-label', spec.name + ' ' + spec.generation)
    b.append(img, name)
    b.onclick = () => select(spec.id)
    list.append(b)
  }
  function change(step: number) {
    const i = models.findIndex((m) => m.spec.id === draft.id)
    select(models[(i + step + models.length) % models.length].spec.id)
  }
  el('previousCar').onclick = () => change(-1)
  el('nextCar').onclick = () => change(1)
  panel.onkeydown = (e) => {
    if (e.target === canvas && e.key.startsWith('Arrow')) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const step = e.key === 'ArrowLeft' ? -1 : 1
      if (swatches.contains(e.target as Node)) {
        const colors = Array.from(swatches.querySelectorAll('button'))
        const index = colors.indexOf(e.target as HTMLButtonElement)
        const next = colors[(index + step + colors.length) % colors.length]
        next.focus()
        next.click()
        return
      }
      change(step)
      list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    }
    if (e.key === 'Enter' && (list.contains(e.target as Node) || e.target === canvas)) {
      e.preventDefault()
      el('applyCar').click()
    }
  }
  const canvas = el<HTMLCanvasElement>('studio')
  panel.oncancel = (e) => {
    if (launch) e.preventDefault()
  }
  el('garageClose').onclick = () => {
    if (!launch) panel.close()
  }
  el('applyCar').onclick = () => {
    viewer?.capture(el('carArt'))
    panel.close()
    apply(draft)
  }
  panel.onclose = () => {
    if (!panel.open) viewer?.clear()
  }
  return {
    visible: () => panel.open,
    open(initial = false) {
      launch = initial
      panel.classList.toggle('launch', launch)
      el('garageTitle').textContent = launch ? 'ARAÇ SEÇİMİ' : 'GARAJ'
      el('applyCaption').textContent = launch ? 'Sürüşe başla' : 'Seç ve sür'
      el('garageClose').hidden = launch
      draft = { id: saved.id, paints: new Map(saved.paints) }
      panel.showModal()
      viewer ??= studio(canvas)
      select(draft.id)
      list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    },
  }
}
