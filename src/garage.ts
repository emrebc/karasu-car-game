import { drawPlate, setPlate } from './plates'
import { defaultPlate, plateInput, plateLimit } from './registration'
import { film } from './film'
import { applySurfaceDetail } from './surface-detail'
import { asset } from './asset'
import { Reflector } from 'three/addons/objects/Reflector.js'
import * as T from 'three'
import { showroom, studioGlass } from './showroom'
import { paintKey, chosen, findModel, models, paintCar, retire, type Selection } from './car'
import { el } from './hud'
import './garage.css'

// One on-demand studio. A preview never mutates the active car or its probe.
function studio(canvas: HTMLCanvasElement, sky: T.Texture) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, Math.max(1.35, devicePixelRatio)))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.91
  const pipeline = film(renderer, true)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(22, 1, 0.05, 70)
  showroom(renderer, scene, sky)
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
  type Preview = ReturnType<(typeof models)[number]['createCar']>
  let preview: Preview | undefined
  const cache = new Map<string, Preview>()
  let warming: number | undefined
  function getCar(next: (typeof models)[number]) {
    const id = next.spec.id
    let car = cache.get(id)
    if (!car) {
      car = next.createCar(scene)
      car.root.getObjectByName('Sürücü')!.visible = false
      applySurfaceDetail(car.root)
      studioGlass(car.root, scene.environment!)
      car.root.removeFromParent()
    }
    cache.delete(id)
    cache.set(id, car)
    if (cache.size > 3) {
      const oldest = cache.keys().next().value!
      retire(cache.get(oldest)!)
      cache.delete(oldest)
    }
    return car
  }
  // Warm the costliest model after the selected car has been painted.
  // Do not touch the visible canvas or keep showroom meshes while driving.
  function warmFerrari() {
    warming = undefined
    if (!preview || cache.has('ferrari') || !canvas.clientWidth) return
    const spare = getCar(findModel('ferrari'))
    const target = new T.WebGLRenderTarget(8, 8, {
      type: pipeline.stats.hdr ? T.HalfFloatType : T.UnsignedByteType,
      samples: renderer.capabilities.maxSamples >= 4 ? 4 : 0,
    })
    const previousTarget = renderer.getRenderTarget()
    try {
      floor.visible = preview.root.visible = false
      scene.add(spare.root)
      renderer.setRenderTarget(target)
      renderer.render(scene, cam)
    } finally {
      renderer.setRenderTarget(previousTarget)
      spare.root.removeFromParent()
      floor.visible = preview.root.visible = true
      target.dispose()
    }
  }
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
    const ratio = Math.min(2, Math.max(1.35, devicePixelRatio), Math.sqrt(2600000 / (w * h)))
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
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
    pipeline.render(scene, cam)
    if (warming === undefined && !cache.has('ferrari') && cache.size === 1)
      warming = window.setTimeout(warmFerrari, 70)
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
        preview?.root.removeFromParent()
        model = next
        preview = getCar(next)
        scene.add(preview.root)
      }
      paintCar(preview, chosen(model.spec, draft.paints))
      setPlate(preview.root, draft.plates.get(draft.id))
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
      pipeline.render(scene, shot)
      const ctx = target.getContext('2d')!
      ctx.clearRect(0, 0, target.width, target.height)
      ctx.drawImage(canvas, 0, 0, target.width, target.height)
      floor.visible = true
    },
    clear() {
      window.clearTimeout(warming)
      warming = undefined
      for (const car of cache.values()) retire(car)
      cache.clear()
      preview = undefined
      pipeline.release()
      renderer.renderLists.dispose()
    },
  }
}

export function createGarage(sky: T.Texture, saved: Selection, apply: (value: Selection) => void) {
  const panel = el<HTMLDialogElement>('garage')
  const list = el('choices'),
    swatches = el('swatches')
  let draft: Selection, viewer: ReturnType<typeof studio> | undefined
  el('carCount').textContent = String(models.length).padStart(2, '0')
  let launch = false
  const input = el<HTMLInputElement>('plateInput')
  function previewPlate() {
    el('plateCount').textContent = input.value.replaceAll(' ', '').length + ' / ' + plateLimit
    drawPlate(el('platePreview'), draft.plates.get(draft.id) ?? defaultPlate)
  }
  input.onfocus = () => input.select()
  input.onblur = () => {
    input.value = draft.plates.get(draft.id) ?? defaultPlate
    previewPlate()
  }
  input.oninput = (event) => {
    if ((event as InputEvent).isComposing) return
    const raw = input.value
    const cursor = plateInput(raw.slice(0, input.selectionStart ?? raw.length)).length
    input.value = plateInput(raw)
    input.setSelectionRange(cursor, cursor)
    draft.plates.set(draft.id, input.value.trim() || defaultPlate)
    previewPlate()
    viewer!.show(draft)
  }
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
    input.value = draft.plates.get(id) ?? defaultPlate
    previewPlate()
    const { spec } = findModel(id)
    el('carIndex').textContent = String(models.findIndex((m) => m.spec === spec) + 1).padStart(2, '0')
    el('carTitle').textContent = spec.name
    el('generation').textContent = spec.generation
    panel.querySelector('.bay')!.textContent = spec.name.split(' ')[0].split('-')[0]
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
    b.dataset.index = String(list.childElementCount + 1).padStart(2, '0')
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
    if (e.target === input) {
      if (e.key === 'Enter' && !e.isComposing) input.blur()
      return
    }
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
      draft = { id: saved.id, paints: new Map(saved.paints), plates: new Map(saved.plates) }
      panel.showModal()
      viewer ??= studio(canvas, sky)
      select(draft.id)
      list.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    },
  }
}
