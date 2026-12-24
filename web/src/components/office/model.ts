import { smallRooms } from './rooms'
import { hallPlaces, chairperson } from './hall'
import { breakArea } from './breaks'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { seats } from './layout'

// Batch repeated furniture and character parts by geometry, rather than per desk.
export function batch(scene: T.Scene, dynamic = false) {
  const shapes = [
    new T.BoxGeometry(),
    new T.SphereGeometry(0.5, 12, 8),
    new T.CylinderGeometry(0.5, 0.5, 1, 12),
    new RoundedBoxGeometry(1, 1, 1, 1, 0.14),
    new T.PlaneGeometry(),
  ]
  const mat = new T.MeshStandardMaterial({ roughness: 0.85 })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!,
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(0,0,0,.35)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  const texture = new T.CanvasTexture(canvas)
  const shade = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  const meshes = shapes.map((geo, i) => {
    const mesh = new T.InstancedMesh(geo, i === 4 ? shade : mat, dynamic ? 2400 : 5000)
    mesh.count = 0
    mesh.castShadow = !dynamic && i !== 4
    mesh.receiveShadow = i !== 4
    mesh.frustumCulled = false
    if (dynamic) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  })
  const obj = new T.Object3D(),
    color = new T.Color(),
    root = new T.Matrix4(),
    world = new T.Matrix4()
  function at(x = 0, z = 0, yaw = 0, y = 0) {
    root.makeRotationY(yaw).setPosition(x, y, z)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    k = 0,
    rx = 0,
    rz = 0,
  ) {
    const m = meshes[k]
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, 0, rz)
    obj.updateMatrix()
    m.setMatrixAt(m.count, world.multiplyMatrices(root, obj.matrix))
    m.setColorAt(m.count++, color.set(c))
  }
  function shadow(x: number, z: number, w: number, d: number) {
    box(x, 0.012, z, w, d, 1, '#574838', 4, -Math.PI / 2)
  }
  function commit() {
    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
  return {
    box,
    at,
    shadow,
    commit,
    reset() {
      for (const m of meshes) m.count = 0
    },
    dispose() {
      meshes.forEach((m) => {
        m.dispose()
        m.geometry.dispose()
      })
      mat.dispose()
      shade.dispose()
      texture.dispose()
    },
  }
}
export type Parts = ReturnType<typeof batch>
const white = '#fffcf4',
  wood = '#d8b48b',
  ink = '#283444',
  silver = '#b7c0c7',
  green = '#accc47'
export function furnish(p: Parts) {
  const { box: b, at, shadow } = p
  function wall(x: number, z: number, w: number, d: number, h = 1.8) {
    b(x, h / 2, z, w, h, d, '#e3ded6')
    b(x, h, z, w + 0.025, 0.055, d + 0.025, white)
    shadow(x, z, w + 0.6, d + 0.6)
  }
  function plant(x: number, z: number, y = 0, s = 1) {
    b(x, y + 0.25 * s, z, 0.5 * s, 0.5 * s, 0.5 * s, white, 2)
    for (let i = 0; i < 6; i++)
      b(
        x + Math.cos(i * 2) * 0.2 * s,
        y + (0.76 + (i % 3) * 0.1) * s,
        z + Math.sin(i * 2) * 0.2 * s,
        0.27 * s,
        0.7 * s,
        0.27 * s,
        ['#528348', '#82ac52', '#346e50'][i % 3],
        1,
        Math.sin(i * 2) * 0.65,
        -Math.cos(i * 2) * 0.65,
      )
  }
  function cabinet(x: number, z: number, w = 2) {
    b(x, 0.55, z, w, 1.1, 0.54, white)
    b(x - 0.21 * w, 0.55, z + 0.28, w * 0.52, 1, 0.04, wood)
    for (let i = 0; i < 4; i++)
      b(x + w * 0.13 + i * 0.105, 1.32, z, 0.09, 0.44, 0.32, [ink, '#f3ae47', '#7899b3', white][i])
    plant(x - w * 0.3, z, 1.1, 0.47)
  }
  function table(x: number, z: number, w: number, d: number, round = false) {
    shadow(x, z, w * 1.6, d * 1.9)
    b(x, 0.76, z, w, 0.09, d, round ? wood : white, round ? 2 : 0)
    if (round) b(x, 0.37, z, 0.22, 0.74, 0.22, ink, 2)
    else
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          b(x + i * (w / 2 - 0.095), 0.36, z + j * (d / 2 - 0.095), 0.065, 0.72, 0.065, silver)
  }
  function chair(x: number, z: number, side: number) {
    shadow(x, z, 1, 1)
    b(x, 0.45, z, 0.58, 0.13, 0.52, '#748393', 3)
    b(x, 0.76, z + side * 0.24, 0.58, 0.62, 0.095, '#8897a2', 3)
    b(x, 0.22, z, 0.12, 0.44, 0.12, ink, 2)
  }
  function partition(x: number, z: number, d: number) {
    b(x, 0.67, z, 0.105, 1.34, d, silver)
    b(x, 0.68, z, 0.12, 1.21, d - 0.08, '#9198a1')
    b(x, 0.65, z, 0.13, 0.1, d, silver)
    b(x, 0.66, z + d / 2, 0.125, 1.28, 0.055, green)
  }
  // Stepped outline, tiled floor and the glazed entry
  for (const [x, z, w, d] of [
    [20, 11, 40, 22],
    [32.5, -2.75, 15, 5.5],
  ]) {
    b(x, -0.25, z, w, 0.48, d, '#e5e0d7', 3)
    b(x, -0.055, z, w, 0.11, d, '#eee9df')
    for (let i = 1; i < w; i++) b(x - w / 2 + i, 0.002, z, 0.012, 0.002, d, '#dad5cd')
    for (let i = 1; i < d; i++) b(x, 0.002, z - d / 2 + i, w, 0.002, 0.012, '#dad5cd')
  }
  wall(0, 11, 0.16, 22)
  wall(40, 8.25, 0.16, 27.5)
  wall(32.5, -5.5, 15, 0.16)
  wall(25, -2.75, 0.16, 5.5)
  wall(6.1, 0, 12.2, 0.14)
  wall(20.4, 0, 9.2, 0.14)
  wall(35, -1.2, 0.14, 8.6)
  breakArea(p)
  for (const x of [14.9]) {
    b(x, 1.2, 0, 1.8, 2.4, 0.08, '#acccda')
    b(x, 1.12, 0.09, 0.06, 0.68, 0.08, ink)
  }
  for (const x of [12.2, 14, 15.8]) b(x, 1.25, 0, 0.09, 2.5, 0.14, ink)
  for (const x of [11.4, 16.6, 24.3, 38.9]) plant(x, 1, 0, 1.25)
  // Pantry
  cabinet(3, 0.52, 5)
  b(1.55, 1.55, 0.54, 0.72, 0.9, 0.6, ink, 3)
  b(1.55, 1.45, 0.86, 0.36, 0.47, 0.04, silver)
  b(6, 1, 0.55, 1.16, 2, 0.9, silver, 3)
  b(6, 1, 1.02, 1, 1.78, 0.04, '#b0dbe5')
  for (const x of [1.8, 4.6, 7.5]) {
    table(x, 3, 1.55, 1.55, true)
    chair(x, 2, -1)
    chair(x, 4, 1)
    plant(x, 3, 0.82, 0.36)
  }
  // U-shaped conference table, open toward the projection screen
  wall(2.85, 6.7, 5.7, 0.14, 2.6)
  wall(5.7, 14.1, 0.12, 10.1, 1)
  wall(5.7, 21.4, 0.12, 1.2, 1)
  b(2.8, 1.5, 6.82, 4.2, 2.1, 0.08, ink)
  b(2.8, 1.5, 6.88, 4, 1.92, 0.04, white)
  plant(0.6, 7.6)
  plant(5, 7.6)
  // Three continuous oak sections with a dark edge, writing pads and microphones.
  for (const [x, z, w, d] of [
    [1.6, 13.95, 0.76, 8.7],
    [4.1, 13.95, 0.76, 8.7],
    [2.85, 18.68, 3.26, 0.76],
  ]) {
    table(x, z, w, d)
    b(x, 0.805, z, w, 0.055, d, '#e3be96')
    b(x, 0.71, z, w, 0.055, d, ink)
  }
  for (const place of hallPlaces) {
    const { x, z, yaw } = place
    at(x, z, yaw)
    if (place === chairperson) {
      shadow(0, 0, 1.25, 1.25)
      b(0, 0.22, 0, 0.16, 0.44, 0.16, ink, 2)
      b(0, 0.45, 0, 0.75, 0.15, 0.62, ink, 3)
      b(0, 0.88, -0.29, 0.74, 0.92, 0.13, '#213b54', 3, -0.08)
      for (const side of [-1, 1]) {
        b(0.355 * side, 0.63, 0, 0.075, 0.24, 0.36, ink, 3)
        b(0.86 * side, 0.89, 0.58, 0.24, 0.12, 0.32, '#30516d', 3)
      }
      b(0, 0.925, 0.86, 0.43, 0.175, 0.065, '#c09347', 3)
    } else chair(0, 0, -1)
    b(0, 0.841, 0.54, 0.41, 0.016, 0.32, '#345570')
    b(-0.025, 0.855, 0.535, 0.315, 0.014, 0.27, white)
    if (!place.microphone) continue
    b(0.26, 0.862, 0.69, 0.1, 0.06, 0.1, ink, 2)
    b(0.26, 0.97, 0.65, 0.024, 0.21, 0.024, ink, 0, -0.45)
    b(0.26, 1.062, 0.602, 0.045, 0.045, 0.082, ink, 1)
  }
  at()
  function meeting(x: number, z: number, wallZ: number) {
    // A wall-mounted 16:9 display faces the table.
    b(x, 1.57, wallZ + 0.1, 0.95, 0.5, 0.08, ink)
    b(x, 1.57, wallZ + 0.18, 2.68, 1.56, 0.1, '#151b24', 3)
    b(x, 1.57, wallZ + 0.24, 2.56, 1.44, 0.024, '#202c36')
    table(x, z, 3.4, 1.3)
    plant(x, z, 0.81, 0.55)
    for (const i of [-1, 0, 1]) for (const j of [-1, 1]) chair(x + i, z + j * 1.04, j)
  }
  for (const { x, z, wallZ } of smallRooms) meeting(x, z, wallZ)
  wall(18.1, 2.1, 0.12, 4.2, 1.2)
  wall(23.45, 2.1, 0.12, 4.2, 1.2)
  wall(18.56, 4.2, 0.92, 0.12, 0.85)
  wall(23, 4.2, 0.9, 0.12, 0.85)
  for (const z of [6.7, 11.9, 16.25]) wall(37.25, z, 5.5, 0.14, 1.5)
  for (const z of [8.3, 13.15, 18.2]) wall(34.5, z, 0.12, 2.55, 1)
  cabinet(37.3, 7.2, 3)
  cabinet(37.3, 16.8, 3)
  for (let i = 0; i < 6; i++) partition(9.69 + i * 3.98, 19.93, 3.85)
  for (const { id, x, z, yaw, lead } of seats) {
    at(x, z, yaw)
    table(0, 0.62, lead ? 2.38 : 1.5, 0.83)
    if (lead) {
      for (const i of [-0.57, 0.57]) chair(i, 1.54, 1)
      if (id < 50) cabinet(0, -0.97, 2.66)
    } else {
      b(0, 0.68, 1.048, 1.53, 1.36, 0.055, silver)
      b(0, 0.71, 1.048, 1.48, 1.24, 0.07, id % 4 ? '#929ba5' : green)
      b(-0.75, 0.99, 0.65, 0.047, 0.54, 0.8, id % 3 ? '#aab0b6' : green)
      b(0.54, 0.36, 0.66, 0.36, 0.7, 0.66, wood)
    }
    if (!id) continue
    b(0, 1, 0.84, 0.075, 0.37, 0.09, ink)
    b(0, 1.21, 0.84, 0.84, 0.54, 0.075, ink, 3)
    b(0, 1.21, 0.795, 0.777, 0.475, 0.02, id % 6 ? '#98d4ef' : '#344875')
    b(0, 0.83, 0.4, 0.46, 0.04, 0.16, ink)
    if (id % 3 === 0) plant(-0.59, 0.79, 0.81, 0.34)
    else b(-0.55, 0.94, 0.72, 0.16, 0.26, 0.16, ['#fab560', '#418ab0', white][id % 3], 2)
    for (let i = 0; i < 3; i++)
      b(0.56, 0.83 + i * 0.04, 0.75, 0.27, 0.04, 0.36, [wood, '#87b6cb', white][i])
    if (id === 12) {
      b(-0.49, 1.07, 0.52, 0.43, 0.43, 0.13, '#ef94bc', 1)
      b(-0.49, 1.07, 0.44, 0.2, 0.2, 0.06, white, 1)
    }
  }
  at()
  p.commit()
}
