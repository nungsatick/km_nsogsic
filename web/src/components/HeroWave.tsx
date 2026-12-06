'use client'
import React, { useEffect, useRef } from 'react'
import { motionOff } from './motion'

const VERT = `
uniform float t, dpr; uniform vec2 m; varying float h, fade;
void main() {
  vec3 p = position;
  float y = sin(p.x * .42 + t) * .55 + sin(p.x * .17 - t * .7 + p.z * .5) * .7 + sin(p.z * .8 + t * 1.3) * .25;
  float d = distance(p.xz, m);
  y += exp(-d * d * .12) * 1.5 * sin(d * 1.6 - t * 3.);
  p.y = y; h = clamp(y * .4 + .5, 0., 1.);
  vec4 v = modelViewMatrix * vec4(p, 1.);
  fade = smoothstep(30., 8., -v.z);
  gl_PointSize = dpr * (62. + 74. * h) / -v.z;
  gl_Position = projectionMatrix * v;
}`
const FRAG = `
uniform vec3 a, b; varying float h, fade;
void main() {
  float r = length(gl_PointCoord - .5);
  if (r > .5) discard;
  gl_FragColor = vec4(mix(a, b, h), smoothstep(.5, .15, r) * fade * (.3 + .7 * h));
}`

/** คลื่นจุดข้อมูลหลังหน้าแรก ขยับตามเมาส์ ไม่แสดงเมื่อผู้ใช้ตั้งลดการเคลื่อนไหวหรือไม่มี WebGL */
export function HeroWave() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stop = () => {}
    let gone = false
    import('three')
      .then((T) => {
        if (gone) return
        const gl = new T.WebGLRenderer({ alpha: true, powerPreference: 'low-power' })
        const dpr = Math.min(devicePixelRatio, 1.5)
        gl.setPixelRatio(dpr)
        el.appendChild(gl.domElement)
        const scene = new T.Scene()
        const cam = new T.PerspectiveCamera(50, 1, 0.1, 60)
        cam.position.set(0, 2.4, 12)
        cam.lookAt(0, 0, 0)
        const small = matchMedia('(max-width: 639px)').matches
        const [nx, nz, w] = small ? [60, 16, 20] : [150, 30, 44]
        const at = new Float32Array(nx * nz * 3)
        for (let x = 0; x < nx; x++)
          for (let z = 0; z < nz; z++) at.set([(x / (nx - 1) - 0.5) * w, 0, (z / (nz - 1) - 0.6) * 14], (x * nz + z) * 3)
        const geo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(at, 3))
        const uniforms = { t: { value: 0 }, dpr: { value: dpr }, m: { value: new T.Vector2(99, 99) }, a: { value: new T.Color('#0e6a99') }, b: { value: new T.Color('#8fe3ff') } }
        const mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending })
        const dots = new T.Points(geo, mat)
        dots.frustumCulled = false
        scene.add(dots)
        const size = () => {
          const { clientWidth, clientHeight } = el
          if (!clientWidth || !clientHeight) return
          gl.setSize(clientWidth, clientHeight)
          cam.aspect = clientWidth / clientHeight
          cam.updateProjectionMatrix()
        }
        const ro = new ResizeObserver(size)
        ro.observe(el)
        let seen = true
        const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting))
        io.observe(el)
        const ray = new T.Raycaster()
        const floor = new T.Plane(new T.Vector3(0, 1, 0), 0)
        const hit = new T.Vector3()
        const to = new T.Vector2(99, 99)
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect()
          ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam)
          if (ray.ray.intersectPlane(floor, hit)) to.set(hit.x, Math.max(hit.z, -8))
        }
        window.addEventListener('pointermove', move, { passive: true })
        let last = 0
        gl.setAnimationLoop((now: number) => {
          const dt = Math.min((now - last) / 1000, 0.05)
          last = now
          if (!seen || motionOff()) return
          uniforms.t.value += dt
          if (to.x < 99) uniforms.m.value.lerp(to, 0.06)
          gl.render(scene, cam)
        })
        stop = () => {
          gl.setAnimationLoop(null)
          ro.disconnect()
          io.disconnect()
          window.removeEventListener('pointermove', move)
          geo.dispose()
          mat.dispose()
          gl.dispose()
          gl.domElement.remove()
        }
      })
      .catch(() => {}) // ไม่มี WebGL ใช้ภาพพื้นหลังเดิม
    return () => {
      gone = true
      stop()
    }
  }, [])
  return <div ref={box} className="wave" aria-hidden="true" />
}
