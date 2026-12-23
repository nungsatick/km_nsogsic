import * as T from 'three'

export type View = 'home' | 'iso' | 'top' | 'front' | 'walk' | 'ping' | 'cards' | 'hall' | 'custom'
export type CameraState = { view: View; zoom: number; auto: boolean }
const tau = Math.PI * 2
const { clamp, degToRad } = T.MathUtils
const presets = {
  home: [0, 49.4],
  iso: [32, 36],
  top: [0, 90],
  front: [0, 15],
  walk: [-135, 7],
  ping: [32, 38],
  hall: [-12, 48],
  cards: [-18, 44],
}
export function createCamera(
  canvas: HTMLCanvasElement,
  notify: (state: CameraState) => void,
  refresh: () => void,
) {
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 160)
  const eye = new T.PerspectiveCamera(65, 1, 0.045, 100)
  let view: View = 'home',
    yaw = 0,
    pitch = degToRad(49.4),
    zoom = 1,
    auto = false,
    x = 20,
    z = 8.25
  const pointers = new Map<number, T.Vector2>()
  const signal = () => {
    notify({ view, zoom, auto })
    refresh()
  }
  function preset(next: keyof typeof presets) {
    view = next
    yaw = degToRad(presets[next][0])
    pitch = degToRad(presets[next][1])
    x = next === 'walk' ? 12 : 20
    z = next === 'walk' ? 5.88 : 8.25
    auto = false
    zoom = 1
    if (next === 'hall') {
      x = 3.3
      z = 14.3
      zoom = 2.15
    }
    if (next === 'ping') {
      x = 19
      z = 10.35
      zoom = 4
    }
    if (next === 'cards') {
      x = 30
      z = 3.95
      zoom = 5
    }
    signal()
  }
  function rotate(dx: number, dy: number) {
    yaw = (yaw - (dx * tau) / canvas.clientWidth) % tau
    const max = view === 'walk' ? 50 : 90,
      min = view === 'walk' ? -40 : 9
    pitch = clamp(pitch + (dy * Math.PI) / canvas.clientHeight, degToRad(min), degToRad(max))
    if (view !== 'walk') view = 'custom'
    auto = false
    signal()
  }
  function pan(dx: number, dy: number) {
    if (view === 'walk') {
      // Keep the eye inside the main aisle rather than passing through desks.
      x = clamp(x - dx * 0.024, 6.4, 33.4)
      z = clamp(z - dy * 0.012, 5.1, 6.3)
    } else {
      const unit = (2 * ortho.right) / canvas.clientWidth
      const deep = dy / Math.max(0.35, Math.sin(pitch))
      x = clamp(x - unit * (dx * Math.cos(yaw) + deep * Math.sin(yaw)), 0, 40)
      z = clamp(z - unit * (deep * Math.cos(yaw) - dx * Math.sin(yaw)), -5, 22)
      view = 'custom'
    }
    auto = false
    signal()
  }
  function scale(value: number) {
    zoom = clamp(Math.round(value * 100) / 100, 1, 5)
    signal()
  }
  function camera(delta: number) {
    if (auto) yaw = (yaw + (delta * tau) / 60) % tau
    const aspect = canvas.clientWidth / canvas.clientHeight
    if (view === 'walk') {
      eye.aspect = aspect
      eye.zoom = zoom
      eye.position.set(x, 1.63, z)
      eye.rotation.set(-pitch, yaw, 0, 'YXZ')
      eye.updateProjectionMatrix()
      return eye
    }
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    // Fit the projected building footprint at every azimuth.
    const wide = 40 * Math.abs(cos) + 27.5 * Math.abs(sin)
    const deep = 40 * Math.abs(sin) + 27.5 * Math.abs(cos)
    const height = deep * Math.sin(pitch) + 3.2 * Math.cos(pitch)
    const width = Math.max(wide + 2, (height + 1.7) * aspect) / zoom
    ortho.right = width / 2
    ortho.left = -ortho.right
    ortho.top = width / (2 * aspect)
    ortho.bottom = -ortho.top
    ortho.position.set(
      x + 56 * sin * Math.cos(pitch),
      1 + 56 * Math.sin(pitch),
      z + 56 * cos * Math.cos(pitch),
    )
    ortho.rotation.set(-pitch, yaw, 0, 'YXZ')
    ortho.updateProjectionMatrix()
    return ortho
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    const other = [...pointers.values()].find((p) => p !== prev)
    if (other) {
      const old = prev.distanceTo(other)
      prev.set(e.clientX, e.clientY)
      if (old > 1) scale((zoom * prev.distanceTo(other)) / old)
      pan(dx / 2, dy / 2)
    } else {
      prev.set(e.clientX, e.clientY)
      if (e.buttons & 2 || e.shiftKey) pan(dx, dy)
      else if (dx || dy) rotate(dx, dy)
    }
  }
  function up(e: PointerEvent) {
    pointers.delete(e.pointerId)
  }
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || (!document.fullscreenElement && document.activeElement !== canvas)) return
    e.preventDefault()
    scale(zoom * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -140, 140) * 0.002))
  }
  function key(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'Home') return preset('home')
    const dx = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
    const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0
    if (e.shiftKey) pan(dx * 70, dy * 40)
    else rotate((dx * canvas.clientWidth) / 24, (dy * canvas.clientHeight) / 24)
  }
  const abort = new AbortController()
  const opts = { signal: abort.signal }
  canvas.addEventListener('pointerdown', down, opts)
  canvas.addEventListener('pointermove', move, opts)
  canvas.addEventListener('lostpointercapture', up, opts)
  canvas.addEventListener('pointercancel', up, opts)
  canvas.addEventListener('pointerup', up, opts)
  canvas.addEventListener('wheel', wheel, { ...opts, passive: false })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
  canvas.addEventListener('keydown', key, opts)
  return {
    camera,
    preset,
    scale,
    pan,
    get spinning() {
      return auto
    },
    get dragging() {
      return pointers.size > 0
    },
    toggle() {
      auto = !auto
      if (view !== 'walk') view = 'custom'
      signal()
    },
    dispose() {
      abort.abort()
    },
  }
}
