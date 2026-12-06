'use client'
import { useRouter } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { motionOff } from './motion'

// ตัวอักษรและเลขไทยที่ลอยเข้าหาเครือข่ายความรู้ [ตัว, x%, y%]
const GLYPHS: [string, number, number][] = [['ก', -24, 12], ['๙', 112, 20], ['ค', -18, 78], ['%', 108, 84], ['ร', 46, -12], ['ศ', 60, 110], ['∑', -30, 46], ['ถ', 118, 54]]

type Node = { name: string; count: number; href: string }

/** เครือข่าย 3 มิติ ใช้ภาพนิ่งแทนเมื่อไม่มี WebGL หรือผู้ใช้ตั้งลดการเคลื่อนไหว */
export function KnowledgeScene({ nodes, cards = [] }: { nodes: Node[]; cards?: { label: string; icon: string }[] }) {
  const box = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const tip = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState(false)
  const [still, setStill] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const id = requestAnimationFrame(() => setStill(true))
      return () => cancelAnimationFrame(id)
    }
    let stop = () => {}
    let gone = false
    import('three')
      .then((T) => {
        if (gone) return
        const gl = new T.WebGLRenderer({ antialias: true, alpha: true })
        gl.setPixelRatio(Math.min(devicePixelRatio, 2))
        gl.domElement.setAttribute('aria-hidden', 'true')
        el.appendChild(gl.domElement)
        const scene = new T.Scene()
        const cam = new T.PerspectiveCamera(45, 1, 0.1, 100)
        cam.position.z = 13
        const world = new T.Group()
        const stage = new T.Group() // เอียงตามเมาส์ แยกจากการหมุนของ world
        stage.add(world)
        scene.add(stage, new T.AmbientLight(0xffffff, 1.6))
        const sun = new T.DirectionalLight(0xffffff, 2)
        sun.position.set(4, 6, 8)
        scene.add(sun)
        const mat = { hub: new T.MeshStandardMaterial(), dot: new T.MeshStandardMaterial(), line: new T.LineBasicMaterial({ transparent: true, opacity: 0.55 }) }
        const paint = () => {
          const v = (n: string) => getComputedStyle(el).getPropertyValue(n).trim()
          mat.hub.color.set(v('--brand'))
          mat.dot.color.set(v('--muted'))
          mat.line.color.set(v('--link'))
        }
        paint()
        const ball = new T.SphereGeometry(1, 32, 24)
        const add = (p: InstanceType<typeof T.Vector3>, r: number, m: InstanceType<typeof T.Material>) => {
          const b = new T.Mesh(ball, m)
          b.position.copy(p)
          b.scale.setScalar(r)
          world.add(b)
          return b
        }
        const pts: InstanceType<typeof T.Vector3>[] = []
        const zero = new T.Vector3()
        add(zero, 0.85, mat.hub)
        const hubs = nodes.map((n, i) => {
          const y = 1 - ((i + 0.5) / nodes.length) * 2
          const a = i * Math.PI * (3 - Math.sqrt(5))
          const p = new T.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)).multiplyScalar(3.4)
          pts.push(zero, p)
          // จุดเล็ก 1 จุดต่อความรู้ 1 เรื่อง (แสดงไม่เกิน 12)
          for (let k = 0; k < Math.min(n.count, 12); k++) {
            const q = new T.Vector3().setFromSphericalCoords(0.9, 0.6 + (k % 4) * 0.6, k * 2.4).add(p)
            pts.push(p, q)
            add(q, 0.1, mat.dot)
          }
          const b = add(p, 0.4, mat.hub)
          b.userData = n
          return b
        })
        const geo = new T.BufferGeometry().setFromPoints(pts)
        world.add(new T.LineSegments(geo, mat.line))

        const size = () => {
          const { clientWidth: w, clientHeight: h } = el
          gl.setSize(w, h)
          cam.aspect = w / h
          cam.updateProjectionMatrix()
        }
        const ro = new ResizeObserver(size)
        ro.observe(el)
        let seen = true
        const io = new IntersectionObserver(([e]) => (seen = e.isIntersecting))
        io.observe(el)
        const aim = new T.Vector2()
        let drag = false
        const ray = new T.Raycaster()
        let hot: Node | undefined
        let from = [0, 0]
        const down = (e: PointerEvent) => {
          drag = true
          from = [e.clientX, e.clientY]
        }
        // คลิกจุดหมวดเพื่อเปิด ถ้าลากเกิน 5px ถือว่าหมุนภาพ
        const open = (e: MouseEvent) => {
          if (hot && e.target === gl.domElement && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) router.push(hot.href)
        }
        const up = () => (drag = false)
        const tilt = (e: PointerEvent) => aim.set((e.clientX / innerWidth - 0.5) * 0.7, (e.clientY / innerHeight - 0.5) * 0.5)
        const move = (e: PointerEvent) => {
          if (drag) world.rotation.y += e.movementX * 0.006
          const r = el.getBoundingClientRect()
          ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam)
          const hit = ray.intersectObjects(hubs)[0]?.object.userData as Node | undefined
          hot = hit
          gl.domElement.style.cursor = hit ? 'pointer' : 'inherit'
          if (!tip.current) return
          tip.current.hidden = !hit
          if (hit) {
            tip.current.textContent = `${hit.name} · ${hit.count} เรื่อง`
            tip.current.style.left = `${Math.min(e.clientX - r.left + 12, r.width - 240)}px`
            tip.current.style.top = `${e.clientY - r.top + 12}px`
          }
        }
        const leave = () => {
          if (tip.current) tip.current.hidden = true
        }
        el.addEventListener('pointerdown', down)
        el.addEventListener('click', open)
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerleave', leave)
        window.addEventListener('pointerup', up)
        window.addEventListener('pointermove', tilt, { passive: true })
        window.addEventListener('km-theme', paint)
        const mq = matchMedia('(prefers-color-scheme: dark)')
        mq.addEventListener('change', paint)
        world.rotation.x = 0.25
        gl.setAnimationLoop(() => {
          if (!seen) return
          if (!motionOff()) {
            if (!drag) world.rotation.y += 0.0015
            stage.rotation.y += (aim.x - stage.rotation.y) * 0.05
            stage.rotation.x += (aim.y - stage.rotation.x) * 0.05
          }
          gl.render(scene, cam)
        })
        setLive(true)
        stop = () => {
          gl.setAnimationLoop(null)
          ro.disconnect()
          io.disconnect()
          el.removeEventListener('pointerdown', down)
          el.removeEventListener('click', open)
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerleave', leave)
          window.removeEventListener('pointerup', up)
          window.removeEventListener('pointermove', tilt)
          window.removeEventListener('km-theme', paint)
          mq.removeEventListener('change', paint)
          ;[ball, geo, mat.hub, mat.dot, mat.line].forEach((x) => x.dispose())
          gl.dispose()
          gl.domElement.remove()
        }
      })
      .catch(() => setStill(true)) // ไม่มี WebGL ใช้ภาพนิ่งต่อ
    return () => {
      gone = true
      stop()
    }
  }, [nodes, router])

  return (
    <div className="scene-wrap">
    <span className="rings" aria-hidden="true"><i /><i /><i /></span>
    <span className="glyphs" aria-hidden="true">
      {GLYPHS.map(([g, x, y], i) => <i key={g} style={{ left: `${x}%`, top: `${y}%`, '--dx': `${50 - x}cqw`, '--dy': `${50 - y}cqh`, animationDelay: `${-i * 0.9}s` } as React.CSSProperties}>{g}</i>)}
    </span>
    {cards.map((c) => <span key={c.label} className="float" aria-hidden="true"><Icon name={c.icon} size={24} />{c.label}</span>)}
    <div ref={box} className={live ? 'scene live' : 'scene'}>
      {/* eslint-disable @next/next/no-img-element */}
      {still && <img src="/images/illustrations/hero-knowledge-network.webp" alt="" width={1200} height={1100} />}
      <div ref={tip} className="tip" hidden />
    </div>
    </div>
  )
}
