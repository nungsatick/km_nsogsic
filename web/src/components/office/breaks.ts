import type { Parts } from './model'

export const ping = { x: 19, z: 10.35 }
export const cards = { x: 30, z: 3.95 }
const white = '#fffdf6',
  steel = '#324355'
const colors = ['#d94352', '#2076c7', '#ffac21', '#48a66e']
export function breakArea({ box: b, at, shadow }: Parts) {
  at(ping.x, ping.z)
  shadow(0, 0, 2.8, 4.4)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      b(i * 0.62, 0.39, j, 0.065, 0.74, 0.07, steel)
      b(i * 0.62, 0.085, j, 0.13, 0.16, 0.13, steel, 1)
    }
    b(i * 0.62, 0.28, 0, 0.055, 0.055, 2.02, steel)
  }
  b(0, 0.74, 0, 1.525, 0.095, 2.74, '#1361be')
  for (const i of [-1, 1]) {
    b(0.746 * i, 0.79, 0, 0.028, 0.008, 2.74, white)
    b(0, 0.79, i * 1.35, 1.525, 0.008, 0.032, white)
    b(0.81 * i, 0.863, 0, 0.045, 0.25, 0.045, steel)
  }
  b(0, 0.79, 0, 0.016, 0.008, 2.74, white)
  b(0, 0.88, 0, 1.62, 0.17, 0.016, '#182b46')
  b(0, 0.97, 0, 1.65, 0.022, 0.026, white)
  at(cards.x, cards.z)
  shadow(0, 0, 3.3, 2.7)
  b(0, 0.38, 0, 0.22, 0.76, 0.22, steel, 2)
  b(0, 0.75, 0, 1.56, 0.13, 1.56, '#bd8050', 2)
  b(0, 0.82, 0, 1.43, 0.025, 1.43, '#117364', 2)
  for (const i of [-1, 1]) {
    shadow(i, 0, 1, 1)
    b(i, 0.24, 0, 0.13, 0.48, 0.13, steel, 2)
    b(i, 0.45, 0, 0.57, 0.13, 0.56, '#d8904d', 3)
    b(i * 1.25, 0.73, 0, 0.09, 0.56, 0.56, '#da9356', 3)
    for (let j = -1; j <= 1; j++) {
      b(i * 0.48, 0.844, j * 0.19, 0.2, 0.02, 0.15, white, 3)
      b(i * 0.48, 0.86, j * 0.19, 0.17, 0.012, 0.125, colors[j + 1 + (i > 0 ? 1 : 0)])
    }
  }
  b(0, 0.88, -0.29, 0.24, 0.095, 0.18, white)
  b(0, 0.933, -0.29, 0.21, 0.015, 0.15, '#254883')
  // Landing outside the existing entrance and enclosed restroom. No interior view.
  at(14, 0)
  b(0, -0.23, -2.5, 4.4, 0.46, 5, '#dedbd4')
  b(0, 1.19, -3.8, 4.4, 2.38, 2.4, '#dfdfd9')
  b(0, 2.41, -3.8, 4.5, 0.08, 2.5, white)
  // WC lettering visible from above.
  b(0, 2.47, -3.8, 2.3, 0.06, 1.4, '#116782', 3)
  for (const [i, row] of [
    '101010111',
    '101010100',
    '101010100',
    '101010100',
    '010100111',
  ].entries()) {
    for (const [j, bit] of [...row].entries())
      if (bit === '1') b((j - 4) * 0.19, 2.51, -3.8 + (i - 2) * 0.19, 0.19, 0.025, 0.19, white)
  }
  for (const side of [-1, 1]) b(side * 2.15, 0.42, -1.3, 0.095, 0.84, 2.6, '#c5cdd0')
  b(-0.82, 1, -2.59, 1.43, 2, 0.05, '#182d3d')
  // White restroom pictograms on a blue wayfinding sign
  b(0.92, 1.46, -2.55, 1.34, 1.05, 0.07, '#08678d', 3)
  for (const i of [-1, 1]) {
    const x = 0.92 + i * 0.29
    b(x, 1.76, -2.5, 0.17, 0.17, 0.08, white, 1)
    b(x, 1.48, -2.5, 0.22, 0.32, 0.04, white, 3)
    if (i > 0) b(x, 1.36, -2.5, 0.32, 0.12, 0.04, white, 3)
    for (const k of [-1, 1]) b(x + k * 0.07, 1.21, -2.5, 0.075, 0.25, 0.04, white)
  }
  at()
}

export function doors({ at, box: b }: Parts, z: number) {
  // Sliding doors clear the walker before they reach each threshold.
  const slide = (threshold: number) =>
    Math.min(1, Math.max(0, (1.55 - Math.abs(z - threshold)) / 0.9))
  at(13.1 - 1.78 * slide(0), 0.1)
  b(0, 1.2, 0, 1.78, 2.4, 0.08, '#acccda')
  b(0.87, 1.2, 0, 0.05, 2.4, 0.1, steel)
  b(0.68, 1.14, 0.08, 0.06, 0.7, 0.09, steel)
  at(13.18 + 1.47 * slide(-2.6), -2.53)
  b(0, 1, 0, 1.45, 2, 0.09, '#bc966b')
  b(-0.57, 1, 0.08, 0.065, 0.36, 0.08, steel)
  at()
}

// Each 0.86 second stroke bounces once beyond the net.
export function rally(t: number) {
  const phase = (t / 0.86) % 2
  const f = phase % 1,
    dir = phase < 1 ? 1 : -1
  const arc = f < 0.73 ? f / 0.73 : (f - 0.73) / 0.27
  const height =
    f < 0.73
      ? 1.22 - 0.37 * arc + 0.94 * arc * (1 - arc)
      : 0.85 + 0.37 * arc + 0.15 * arc * (1 - arc)
  return { height, z: dir * (2 * f - 1) * 1.45, x: dir * (1 - 2 * f) * 0.235 }
}
export function play({ at, box: b }: Parts, t: number, tableTennis: boolean, cardGame: boolean) {
  if (tableTennis) {
    const ball = rally(t)
    at(ping.x, ping.z)
    b(ball.x, ball.height, ball.z, 0.115, 0.115, 0.115, '#ff8d05', 1)
    b(ball.x, 0.801, ball.z, 0.105, 0.009, 0.105, '#19397b', 1)
  }
  at(cards.x, cards.z)
  const turn = cardGame ? Math.floor(t / 2) : 0
  b(0, 0.85, 0.09, 0.27, 0.035, 0.2, white, 3)
  b(0, 0.874, 0.09, 0.235, 0.018, 0.17, colors[turn % 4])
  if (cardGame) {
    const progress = Math.min(1, (t % 2) * 0.85)
    const x = (turn % 2 ? 1 : -1) * 0.52 * (1 - progress)
    const h = 0.91 + 0.2 * Math.sin(progress * Math.PI)
    b(x, h, 0.09, 0.25, 0.023, 0.18, white, 3)
    b(x, h + 0.015, 0.09, 0.22, 0.01, 0.15, colors[(turn + 1) % 4])
  }
  at()
}
