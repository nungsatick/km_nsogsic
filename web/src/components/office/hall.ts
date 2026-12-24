// The U opens toward the screen at z=6.9. Approach each chair from behind.
type Point = [number, number]
type Place = { x: number; z: number; yaw: number; approach: Point[]; microphone: boolean }
export const hallPlaces: Place[] = []
const aisle = 5.31,
  front = 8.55,
  back = 20.15
export const chairperson: Place = {
  microphone: true,
  x: 2.85,
  z: 19.3,
  yaw: Math.PI,
  approach: [
    [aisle, back],
    [2.85, back],
  ],
}
hallPlaces.push(chairperson)
for (let i = 8; i >= 0; i--) {
  const z = 10.1 + i * 0.96
  const microphone = i % 2 === 0
  hallPlaces.push(
    {
      x: 1,
      microphone,
      z,
      yaw: Math.PI / 2,
      approach: [
        [0.39, front],
        [0.39, z],
      ],
    },
    { x: 4.7, z, yaw: -Math.PI / 2, approach: [[aisle, z]], microphone },
  )
}
export const hallEntry: Point = [aisle, front]
