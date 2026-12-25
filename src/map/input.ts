import { MapView, type Point } from './model'
export function gestures(
  canvas: HTMLCanvasElement,
  view: MapView,
  draw: () => void,
  pick: (a: number, b: number) => void,
) {
  const fingers = new Map<number, Point>()
  let origin: Point | undefined
  let moved = false
  function pixel(e: PointerEvent | WheelEvent): Point {
    const rect = canvas.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top]
  }
  const pinch = () => {
    const [[x, y], [a, b]] = Array.from(fingers.values())
    return { x: (x + a) / 2, y: (y + b) / 2, d: Math.max(1, Math.hypot(x - a, y - b)) }
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const factor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1
      view.magnify(
        Math.exp(-Math.max(-0.45, Math.min(0.45, e.deltaY * factor * (e.ctrlKey ? 0.009 : 0.0025)))),
        ...pixel(e),
      )
      draw()
    },
    { passive: false },
  )
  for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
    canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false })
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || fingers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    const pt = pixel(e)
    fingers.set(e.pointerId, pt)
    moved = fingers.size > 1
    origin = pt
  }
  canvas.onpointermove = (e) => {
    const prev = fingers.get(e.pointerId)
    if (!prev) return
    const pt = pixel(e)
    if (fingers.size === 2) {
      const old = pinch()
      fingers.set(e.pointerId, pt)
      const now = pinch()
      view.magnify(now.d / old.d, old.x, old.y)
      view.move(now.x - old.x, now.y - old.y)
    } else {
      const dx = pt[0] - prev[0],
        dy = pt[1] - prev[1]
      if (!moved && Math.hypot(dx, dy) < 5) return
      moved = true
      fingers.set(e.pointerId, pt)
      view.move(dx, dy)
    }
    canvas.classList.add('dragging')
    draw()
  }
  function release(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return
    if (!fingers.size) canvas.classList.remove('dragging')
    if (e.type === 'pointerup' && !moved && origin) {
      const [x, y] = pixel(e)
      if (Math.hypot(x - origin[0], y - origin[1]) < 5) pick(x, y)
    }
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
  canvas.onkeydown = (e) => {
    const moves: Record<string, Point> = {
      ArrowLeft: [75, 0],
      ArrowRight: [-75, 0],
      ArrowUp: [0, 75],
      ArrowDown: [0, -75],
    }
    if (e.key in moves) view.move(...moves[e.key])
    else if (e.key === '+' || e.key === '=') view.magnify(1.6)
    else if (e.key === '-') view.magnify(1 / 1.6)
    else if (e.key === 'Enter') pick(view.width / 2, view.height / 2)
    else return
    e.preventDefault()
    draw()
  }
  return () => {
    fingers.clear()
    origin = undefined
    canvas.classList.remove('dragging')
  }
}
