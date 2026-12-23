// Local coordinates in metres. +z is towards the front row of managers.
export const teams = [
  'กจร.',
  'กคร.',
  'กมส.',
  'กพจ.',
  'กบภ.',
  'กบท.',
  'บห.',
  'กคส.',
  'กวจ.',
  'ผู้บริหาร',
]
const members = [
  [1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12, 13, 14, 15, 21],
  [16, 17, 18, 19, 20, 22, 23, 24, 25],
  [26, 27, 28, 29],
  [30, 31, 32, 33, 34, 37, 38],
  [35, 36, 39, 41, 42, 43, 44],
  [45, 47, 48],
  [46, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61],
  [49, 62, 63, 64],
  [50, 51],
]
const men = new Set([
  1, 2, 4, 5, 9, 10, 11, 12, 14, 17, 19, 21, 28, 29, 30, 39, 41, 45, 51, 53, 56, 60, 63,
])
export type Seat = {
  id: number
  x: number
  z: number
  yaw: number
  team: number
  longHair: boolean
  lead: boolean
}
export const seats: Seat[] = []
function add(id: number, x: number, z: number, yaw: number, lead = false) {
  seats.push({
    id,
    x,
    z,
    yaw,
    team: members.findIndex((ids) => ids.includes(id)),
    longHair: !men.has(id),
    lead,
  })
}
// 0 = unoccupied desk; null = clear floor. Seat 40 is absent from the supplied plan.
function bank(x: number, zs: number[], left: (number | null)[], right: (number | null)[]) {
  zs.forEach((z, i) => {
    const a = left[i],
      b = right[i]
    if (a != null) add(a, x - 1.06, z, Math.PI / 2)
    if (b != null) add(b, x + 1.06, z, -Math.PI / 2)
  })
}
const rows = [8, 9.6, 11.8, 13.4, 15, 16.6]
bank(8.6, rows, [0, 1, 2, 3, 4, 5], [7, 8, 9, 10, 11, 12])
bank(14.6, rows, [14, 15, 16, 17, 18, 19], [21, 22, null, 23, 24, 25])
bank(23.6, rows, [0, 0, 30, 31, 32, 33], [35, 36, null, 0, 37, 38])
bank(29.6, rows, [0, 41, null, 42, 43, 44], [null, null, 0, 46, 47, 48])
bank(32.95, rows.slice(2), [49, 0, 0, 0], [])
bank(18.65, [15.1, 16.7], [26, 27], [null, 28])
;[6, 13, 20, 29, 34, 39, 45].forEach((id, i) => add(id, 7.7 + i * 3.98, 19.45, 0, true))
add(50, 37.2, 18.8, 0, true)
add(51, 37.2, 8.5, 0, true)
bank(27.7, [-4, -2.4, -0.8], [52, 56, 60], [53, 57])
bank(32.3, [-4, -2.4], [54, 58], [55, 59])
bank(37.4, [-4], [62], [63])
add(61, 32.4, 0.85, 0, true)
add(64, 37.45, 0.85, 0, true)
export const people = seats.filter((s) => s.id)
