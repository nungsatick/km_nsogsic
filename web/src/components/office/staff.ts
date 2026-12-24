import type { SmallRoom } from './rooms'
import { cards, ping, doors, play, rally } from './breaks'
import type { Parts } from './model'
import { people } from './layout'

import type { Schedule } from './schedule'
const ink = '#202939',
  hair = ['#211c22', '#39292a', '#302324', '#52362e']
const shirts = [
  '#234479',
  '#f3f5fb',
  '#41756b',
  '#284660',
  '#e79482',
  '#fcfaf6',
  '#6697b3',
  '#253652',
]
const hijabs = {
  grey: { crown: '#93979b', light: '#bcbfc2', shadow: '#6d7176', fold: '#a4a8ac' },
  black: { crown: '#202124', light: '#38393d', shadow: '#101114', fold: '#292a2e' },
}

export function nextHijab() {
  const key = 'gsic.office.director.hijab'
  try {
    const color = localStorage.getItem(key) === 'grey' ? 'black' : 'grey'
    localStorage.setItem(key, color)
    return hijabs[color]
  } catch {
    return Math.random() < 0.5 ? hijabs.grey : hijabs.black
  }
}

export function animate(p: Parts, t: number, schedule: Schedule, scarf = hijabs.grey) {
  schedule.tick(t)
  const speakers = schedule.speakers(t)
  p.reset()
  const occupied = new Set<SmallRoom>()
  let doorZ = 10
  const { at, box: b, shadow } = p
  let players = 0,
    cardPlayers = 0
  for (const seat of people) {
    const { id, longHair } = seat
    const {
      x,
      z,
      yaw,
      rise,
      walking,
      activity,
      room,
      slide: shift,
      wc,
      document: paper,
    } = schedule.pose(seat, t)
    if (room) occupied.add(room)
    const tennis = activity === 'เล่นปิงปอง'
    const card = activity === 'เล่นเกมการ์ด'
    if (tennis) players++
    if (card) cardPlayers++
    const hit = tennis
      ? Math.max(0, 1 - Math.abs(rally(t).z - (z < ping.z ? -1.45 : 1.45)) / 0.9)
      : 0
    const deal =
      card && Math.floor(t / 2) % 2 === (x < cards.x ? 0 : 1)
        ? Math.sin(Math.min(1, (t % 2) * 0.85) * Math.PI)
        : 0
    const step = walking ? Math.sin(t * 8.5) : 0
    const typing = activity === 'ทำงาน',
      music = activity === 'ฟังเพลง',
      video = activity === 'ดูวิดีโอ'
    const talk =
      speakers.some((s) => s.id === id) || activity === 'ส่งเอกสาร' || activity === 'รับเอกสาร'
    const skin = ['#f3bc91', '#d99269', '#ecac80'][id % 3],
      shirt = shirts[(id * 5 + Math.floor(id / 5)) % 8],
      locks = hair[id % 4]
    const slide = 0.48 * shift
    at(seat.x + Math.cos(seat.yaw) * slide, seat.z - Math.sin(seat.yaw) * slide, seat.yaw)
    const back = -0.24 - rise * 0.26
    shadow(0, 0, 1.45, 1.37)
    b(0, 0.46, back + 0.19, 0.59, 0.13, 0.56, ink, 3)
    b(0, 0.77, back, 0.57, 0.7, 0.1, '#38424b', 3, -0.12)
    b(0, 0.24, back + 0.16, 0.1, 0.44, 0.1, ink, 2)
    b(0, 0.085, back + 0.16, 0.55, 0.09, 0.45, ink, 2)
    at(seat.x, seat.z, seat.yaw)
    if (video || music || typing) {
      const w = video ? 0.67 : 0.46
      b(0, 1.21, 0.774, w, 0.35, 0.01, video ? '#39517f' : '#f1f6fc')
      for (let j = 0; j < 4; j++)
        b(
          -0.15 + j * 0.1,
          1.1,
          0.76,
          0.055,
          0.08 + 0.14 * Math.abs(Math.sin(t * 0.85 + j + id)),
          0.016,
          video ? '#ffb953' : '#368cbd',
        )
    }
    if (wc && Math.abs(x - 13.18) < 0.4) {
      doorZ = z
      if (z < -2.95) continue
    }
    const ready = tennis ? 1 - hit : 0
    at(x + ready * 0.105 * Math.sin(t * 3), z, yaw)
    shadow(0, 0, 1.1, 1)
    const hip = 0.56 + 0.34 * rise + 0.035 * Math.abs(step) - 0.055 * ready
    const breath = 0.015 * Math.sin(t * 2 + id)
    const head = hip + 0.75 + breath + (music ? 0.035 * Math.sin(t * 5) : 0)
    b(0, hip + 0.27 + breath, 0, 0.49, 0.59, 0.32, shirt, 3, 0.06)
    b(0, hip + 0.54, 0, 0.17, 0.16, 0.17, skin, 2)
    b(0, head, 0.04, 0.47, 0.53, 0.47, skin, 1)
    const hijab = id === 50 // ผอ.ศย.
    if (hijab) {
      // Leave the face open and wrap the fabric down over the neck and shoulders.
      b(0, head + 0.025, -0.04, 0.58, 0.66, 0.56, scarf.crown, 1)
      b(0, head + 0.21, 0.065, 0.48, 0.21, 0.36, scarf.light, 1, -0.35)
      b(0, head - 0.19, -0.14, 0.62, 0.64, 0.32, scarf.shadow, 1, -0.16)
      b(0, head - 0.27, 0, 0.72, 0.28, 0.52, scarf.fold, 1)
      b(0, head - 0.32, 0.16, 0.36, 0.45, 0.15, scarf.light, 1, 0, -0.52)
      for (const side of [-1, 1])
        b(side * 0.218, head - 0.065, 0.075, 0.14, 0.56, 0.27, scarf.fold, 1, 0, side * 0.08)
    } else {
      b(0, head + 0.13, -0.025, 0.52, 0.39, 0.51, locks, 1)
      b(0, head - 0.005, -0.115, 0.51, longHair ? 0.63 : 0.38, 0.32, locks, 3)
      if (longHair && id % 2) b(0, head + 0.22, -0.23, 0.26, 0.25, 0.26, locks, 1)
    }
    if (music) b(0, head + (hijab ? 0.34 : 0.27), 0.01, 0.53, 0.09, 0.13, ink, 3)
    for (const side of [-1, 1]) {
      b(side * 0.098, head, 0.256, 0.037, 0.049, 0.033, ink, 1)
      if (music) b(side * (hijab ? 0.29 : 0.245), head, 0.025, 0.13, 0.23, 0.23, '#f5ede5', 1)
      if (longHair && !hijab) b(side * 0.21, head - 0.055, -0.02, 0.1, 0.47, 0.22, locks, 1)
      // Thigh, shin and shoe pivot about the hip and knee.
      const angle = (1 - rise) * 1.51 + step * side * 0.59 + ready * 0.36
      const kneeZ = 0.4 * Math.sin(angle),
        kneeY = hip - 0.4 * Math.cos(angle)
      const bend = Math.min(0, step * side) * 0.52 - ready * 0.36
      b(side * 0.13, hip - 0.2 * Math.cos(angle), kneeZ / 2, 0.2, 0.46, 0.22, ink, 3, -angle)
      b(
        side * 0.13,
        kneeY - 0.21 * Math.cos(bend),
        kneeZ + 0.21 * Math.sin(bend),
        0.15,
        0.46,
        0.17,
        ink,
        3,
        -bend,
      )
      b(
        side * 0.13,
        kneeY - 0.415 * Math.cos(bend),
        kneeZ + 0.065 + 0.41 * Math.sin(bend),
        0.175,
        0.13,
        0.29,
        '#252328',
        3,
      )
      const wave = talk && side === 1 ? 0.15 + 0.125 * Math.sin(4 * t + id) : 0
      const coffee = activity === 'ดื่มกาแฟ' && side === 1
      const sip = coffee ? 0.25 + 0.23 * Math.sin(2 * t) : 0
      const handZ =
        tennis && side === 1
          ? 0.23 + 0.23 * hit
          : card
            ? 0.36 + (side === 1 ? 0.29 * deal : 0)
            : walking
              ? -side * step * 0.26
              : rise
                ? talk || coffee
                  ? 0.36
                  : 0.11
                : 0.38
      const handY =
        hip +
        (tennis && side === 1 ? 0.24 + 0.06 * hit : 0) +
        (card ? 0.12 : 0) +
        (rise ? -0.1 : 0.31) +
        wave +
        sip +
        (typing ? 0.028 * Math.sin(t * 14 + side * 2 + id) : 0) +
        (talk ? 0.24 : 0)
      const elbowY = hip + (rise ? 0.13 : 0.27) + wave * 0.5,
        elbowZ = handZ * 0.35
      function arm(y1: number, z1: number, y2: number, z2: number, width: number, color: string) {
        b(
          side * 0.235,
          (y1 + y2) / 2,
          (z1 + z2) / 2,
          width,
          Math.hypot(y2 - y1, z2 - z1) + 0.065,
          width,
          color,
          3,
          Math.atan2(z2 - z1, y2 - y1),
        )
      }
      arm(hip + 0.44, 0, elbowY, elbowZ, 0.166, shirt)
      arm(elbowY, elbowZ, handY, handZ, 0.117, skin)
      b(side * 0.235, handY, handZ, 0.136, 0.133, 0.16, skin, 1)
      if (tennis && side === 1) {
        b(0.235, handY + 0.085, handZ, 0.055, 0.19, 0.055, '#9c633c', 2)
        b(
          0.235,
          handY + 0.21,
          handZ,
          0.26,
          0.29,
          0.055,
          z < ping.z ? '#f02f3f' : '#202530',
          1,
          0.35 * (1 - hit),
        )
      }
      if (card && side === -1) {
        for (let j = 0; j < 3; j++)
          b(
            -0.24 + j * 0.075,
            handY + 0.085,
            handZ + j * 0.014,
            0.14,
            0.205,
            0.018,
            ['#e34455', '#337add', '#f5b926'][j],
            3,
            -0.23,
            (1 - j) * 0.28,
          )
      }
      if (coffee) b(0.17, handY + 0.05, handZ, 0.18, 0.22, 0.18, '#e2984b', 2)
    }
    if (activity === 'อ่านเอกสาร') b(0, hip + 0.36, 0.41, 0.39, 0.02, 0.31, '#fffbea', 0, -0.48)
    if (paper)
      b(
        0,
        hip + (talk ? 0.15 : 0),
        talk ? 0.36 + 0.25 * (paper - 1) : 0.23,
        0.42,
        0.045,
        0.32,
        '#f3b74f',
        0,
        talk ? 0 : -0.9,
      )
  }
  for (const { x, wallZ } of occupied) {
    at()
    b(x, 1.57, wallZ + 0.263, 2.56, 1.44, 0.012, '#10345b')
    b(x, 2.09, wallZ + 0.28, 2.23, 0.08, 0.015, '#7ad8ec')
    for (const [i, height] of [0.3, 0.52, 0.41, 0.68, 0.82].entries()) {
      b(
        x - 0.91 + i * 0.45,
        1.02 + height / 2,
        wallZ + 0.28,
        0.29,
        height,
        0.016,
        i === 4 ? '#ffba49' : '#3dc4dd',
      )
    }
  }
  if (speakers.some((s) => s.z > 9 && s.x < 5)) {
    at()
    b(2.8, 1.49, 6.91, 3.89, 1.78, 0.02, '#f2f8ff')
    b(2.8, 2.13, 6.94, 3.55, 0.17, 0.02, '#234479')
    for (let i = 0; i < 7; i++) {
      const h = 0.36 + 0.09 * i + 0.2 * Math.sin(i * 2 + Math.floor(t / 6))
      b(1.45 + i * 0.45, 0.8 + h / 2, 6.95, 0.31, h, 0.02, i === 6 ? '#f2b84c' : '#1486ad')
    }
  }
  doors(p, doorZ)
  play(p, t, players === 2, cardPlayers === 2)
  p.commit()
  return speakers
}
