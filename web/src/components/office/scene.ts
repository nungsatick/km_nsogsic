import { createCamera, type CameraState } from './camera'
import * as T from 'three'
import { batch, furnish } from './model'
import { createSchedule } from './schedule'
import { animate } from './staff'
import { people, teams } from './layout'

export function officeScene(
  canvas: HTMLCanvasElement,
  tip: HTMLElement,
  notify: (state: CameraState) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  const scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff6ee, 1.88)
  sun.position.set(6, 32, 18)
  sun.target.position.set(20, 0, 8)
  scene.add(sun.target)
  // Bake shadows from the building once. Moving figures use contact shadows.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 80 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.0002
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  scene.add(new T.HemisphereLight(0xfffaff, 0xdacdd2, 1.72), sun)
  const furniture = batch(scene),
    actors = batch(scene, true)
  furnish(furniture)
  const schedule = createSchedule()
  const bubbles = document.createElement('div')
  bubbles.className = 'office-bubbles'
  bubbles.setAttribute('aria-hidden', 'true')
  canvas.after(bubbles)
  const projected = new T.Vector3()
  function showTopics(speakers: ReturnType<typeof animate>) {
    const placed: { x: number; y: number }[] = []
    for (const speaker of speakers) {
      projected.set(speaker.x, speaker.y, speaker.z).project(camera)
      if (Math.abs(projected.z) > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1)
        continue
      const x = ((projected.x + 1) * canvas.clientWidth) / 2
      const y = ((1 - projected.y) * canvas.clientHeight) / 2
      const width = canvas.clientWidth < 560 ? 98 : 142
      const left = Math.max(width / 2, Math.min(canvas.clientWidth - width / 2, x))
      if (y < 33 || placed.some((pt) => Math.abs(pt.x - left) < width && Math.abs(pt.y - y) < 40))
        continue
      const el = (bubbles.children[placed.length] as HTMLElement) || document.createElement('div')
      if (!el.parentNode) bubbles.appendChild(el)
      if (el.textContent !== speaker.topic) el.textContent = speaker.topic
      el.style.transform = 'translate(' + left + 'px,' + y + 'px) translate(-50%,-100%)'
      el.style.setProperty('--anchor', x - left + 'px')
      placed.push({ x: left, y })
    }
    while (bubbles.children.length > placed.length) bubbles.lastElementChild?.remove()
  }
  let time = 24,
    frame = 0,
    last = 0,
    visible = false,
    paused = false,
    dirty = true
  const ray = new T.Raycaster(),
    pointer = new T.Vector2(),
    head = new T.Vector3()
  const controls = createCamera(canvas, notify, () => {
    tip.hidden = true
    refresh()
  })
  let camera: T.Camera
  function draw(dt: number) {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    camera = controls.camera(dt)
    if (controls.spinning) tip.hidden = true
    const speakers = animate(actors, time, schedule)
    renderer.render(scene, camera)
    showTopics(speakers)
    dirty = false
  }
  function loop(now: number) {
    frame = 0
    if (!visible || document.hidden) return
    if (dirty || now - last >= 32) {
      const dt = last ? Math.min((now - last) / 1000, 0.35) : 0
      if (!paused) time += dt
      last = now
      draw(dt)
    }
    if (!paused || controls.spinning) frame = requestAnimationFrame(loop)
  }
  function refresh() {
    dirty = true
    if (!frame) frame = requestAnimationFrame(loop)
  }
  function move(e: PointerEvent) {
    if (!camera || controls.dragging || controls.spinning) return
    const r = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    ray.setFromCamera(pointer, camera)
    let nearest = Infinity
    let seat: (typeof people)[number] | undefined
    for (const s of people) {
      const a = schedule.pose(s, time)
      if (a.wc && a.z < -2.95 && Math.abs(a.x - 13.18) < 0.4) continue
      head.set(a.x, 1.18 + a.rise * 0.34, a.z)
      const distance = head.distanceTo(ray.ray.origin)
      if (distance < nearest && ray.ray.distanceToPoint(head) < 0.48) {
        nearest = distance
        seat = s
      }
    }
    tip.hidden = !seat
    if (seat) {
      const current = schedule.pose(seat, time)
      tip.textContent =
        'โต๊ะ ' +
        seat.id +
        ' · ' +
        teams[seat.team] +
        ' · ' +
        (current.chairing ? 'ประธานการประชุม' : current.activity)
      tip.style.left =
        Math.max(0, Math.min(r.width - tip.offsetWidth, e.clientX - r.left + 8)) + 'px'
      tip.style.top = Math.max(0, e.clientY - r.top - 46) + 'px'
    }
  }
  function leave() {
    tip.hidden = true
  }
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    refresh()
  }
  function wake() {
    last = 0
    refresh()
  }
  const size = new ResizeObserver(resize)
  size.observe(canvas)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })
  observer.observe(canvas)
  document.addEventListener('visibilitychange', wake)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)
  return {
    controls,
    meeting() {
      time = schedule.preview(time)
      controls.preset('hall')
      wake()
    },
    update(stop: boolean) {
      paused = stop
      wake()
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      size.disconnect()
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      bubbles.remove()
      controls.dispose()
      furniture.dispose()
      actors.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
