import { smallRooms, type SmallRoom } from './rooms'
import { hallPlaces, hallEntry } from './hall'
import { cards, ping } from './breaks'
import { people, type Seat } from './layout'

type Point = [number, number]
type Spot = { room?: SmallRoom; activity: string; face: number; path: Point[] }
const pi = Math.PI
const spot = (activity: string, face: number, ...path: Point[]): Spot => ({ activity, face, path })
// Each row reserves a group of places for the same interval.
const stations: Spot[][] = [
  [spot('ดื่มกาแฟ', -pi / 2, [5.65, 3])],
  [spot('ดื่มกาแฟ', -pi / 2, [2.9, 3])],
  [spot('พูดคุย', pi / 2, [10.7, 4.3]), spot('พูดคุย', -pi / 2, [12, 4.3])],
  ...smallRooms.map((room) =>
    [-1, 1, 0].map((offset) => {
      const x = room.x + offset
      const approach: Point[] = room.sideEntry
        ? [
            [33.88, 15.65],
            [x, 15.65],
          ]
        : []
      return { ...spot('ประชุม', pi, ...approach, [x, room.z + 1.04]), room }
    }),
  ),
  [spot('ส่งเอกสาร', pi / 2, [25.65, 4.05]), spot('รับเอกสาร', -pi / 2, [26.87, 4.05])],
  [
    spot('เล่นปิงปอง', 0, [ping.x, ping.z - 1.91]),
    spot('เล่นปิงปอง', pi, [20.85, ping.z + 1.91], [ping.x, ping.z + 1.91]),
  ],
  [
    spot('เล่นเกมการ์ด', pi / 2, [cards.x - 1, cards.z]),
    spot('เล่นเกมการ์ด', -pi / 2, [cards.x + 1, cards.z]),
  ],
  [spot('เข้าห้องน้ำ', pi, [13.18, -4.3])],
]
const hall = 'ประชุมใหญ่'
const restrooms = 'เข้าห้องน้ำ'
const deskActivities = ['ฟังเพลง', 'ดูวิดีโอ', 'อ่านเอกสาร']
const topics: Record<string, string[]> = {
  พูดคุย: ['📊 สถิติรายเดือน', '🗂️ บัญชีข้อมูล', '💡 ไอเดียใหม่', '☕ พักกาแฟ', '📍 ข้อมูลพื้นที่', '📝 ทบทวนบทความ'],
  ประชุม: ['📅 แผนงานทีม', '🔎 ตรวจข้อมูล', '💻 ระบบ KM', '📊 สรุปผลงาน'],
  ส่งเอกสาร: ['📄 ส่งรายงาน', '📑 ตรวจเอกสาร', '📝 ขอความเห็น'],
  ประชุมใหญ่: ['📊 รายงานผลประจำเดือน', '🎯 เป้าหมายศูนย์ฯ', '💡 แลกเปลี่ยนความรู้', '🗓️ แผนงานประจำปี'],
}
type Trip = {
  topic?: string
  route: Point[]
  spot: Spot
  start: number
  arrival: number
  departure: number
  end: number
  speed: number
}

// Route each bank through its back aisle. Managers exit around their cabinet.
function exitPath({ id, x, z, yaw, lead }: Seat): Point[] {
  if (id === 50 || id === 51) {
    const door = id === 50 ? 20.5 : 10.65
    return [
      [35.35, z],
      [35.35, door],
      [33.85, door],
    ]
  }
  if (lead && z > 17) {
    const side = x + (id === 45 ? 1.69 : -1.67)
    const aisle = [6.38, 10.87, 12.35, 16.65, 21.35, 25.95, 33.85].reduce((best, a) =>
      Math.abs(a - side) < Math.abs(best - side) ? a : best,
    )
    return [
      [side, z],
      [side, 17.85],
      [aisle, 17.85],
    ]
  }
  if (lead) return [[x + 1.52, z]]
  if (x > 30 && z > 10)
    return [
      [31.28, z],
      [31.28, 10.66],
      [32.1, 10.66],
    ]
  if (z < 0 && x > 37)
    return [
      [38.95, z],
      [38.95, -1],
      [39.5, -1],
      [39.5, 2.5],
      [38, 2.5],
    ]
  if (z < 0 && x > 35) return [[35.65, z]]
  if (z < 0 && x > 32) return [[34.18, z]]
  if (z < 0 && x > 30)
    return [
      [30.6, z],
      [30.6, 2.98],
      [28.15, 2.98],
    ]
  if (z < 0 && x > 28)
    return [
      [29.6, z],
      [29.6, 2.95],
      [28.15, 2.95],
    ]
  return [[x - Math.sin(yaw) * 0.94, z]]
}
function journey(s: Seat, spot: Spot, lane: number, speed: number) {
  const route = exitPath(s)
  const [x] = route[route.length - 1]
  route.push([x, lane], [spot.path[0][0], lane], ...spot.path)
  let length = 0,
    prev: Point = [s.x, s.z]
  for (const p of route) {
    length += Math.hypot(p[0] - prev[0], p[1] - prev[1])
    prev = p
  }
  return { route, spot, speed, duration: 0.65 + length / speed }
}

export function createSchedule(random = Math.random) {
  const between = (a: number, b: number) => a + (b - a) * random()
  const previousTopic = new Map<string, string>()
  function chooseTopic(kind: string) {
    const choices = topics[kind]?.filter((v) => v !== previousTopic.get(kind))
    if (!choices) return
    const topic = choices[Math.floor(random() * choices.length)]
    previousTopic.set(kind, topic)
    return topic
  }
  const staff = people.map((seat) => ({
    seat,
    meetings: 0,
    visits: 0,
    previous: '',
    ready: 0,
    trip: null as Trip | null,
    activity: random() < 0.65 ? 'ทำงาน' : deskActivities[Math.floor(random() * 3)],
    change: between(3, 26),
  }))
  const byId = new Map(staff.map((person) => [person.seat.id, person]))
  const next = stations.map(([first]) => (first.room?.sideEntry ? between(11, 18) : between(0, 5)))
  let nextMeeting = between(75, 115)
  // One chairperson and two or three pairs seated closest to the head of the U.
  const drawSize = () => (random() < 0.5 ? 5 : 7)
  let meetingSize = drawSize()
  let seatedAt = 0,
    release = 0,
    backAt = 0
  function gather(t: number) {
    const available = staff
      .filter((p) => !p.trip)
      .map((person) => ({ person, rank: person.meetings + random() }))
      .sort((a, b) => a.rank - b.rank)
    if (available.length < meetingSize) return false
    // Prefer the director when free, otherwise a manager chairs the meeting.
    const leader = available.findIndex((p) => p.person.seat.id === 50)
    const host = leader >= 0 ? leader : available.findIndex((p) => p.person.seat.lead)
    if (host > 0) available.unshift(...available.splice(host, 1))
    // Space arrivals at the door, accounting for each route around the U.
    const plans = available.slice(0, meetingSize).map(({ person }, i) => {
      const { x, z, yaw, approach } = hallPlaces[i]
      const target = spot(hall, yaw, [6.45, hallEntry[1]], hallEntry, ...approach, [x, z])
      const path = journey(person.seat, target, 5.95, 1.62)
      let inside = 0,
        prev = hallEntry
      for (const point of target.path.slice(2)) {
        inside += Math.hypot(point[0] - prev[0], point[1] - prev[1]) / path.speed
        prev = point
      }
      return { person, path, inside }
    })
    const first =
      t + Math.max(...plans.map(({ path, inside }, i) => path.duration - inside - i * 0.69))
    seatedAt = first + Math.max(...plans.map(({ inside }, i) => i * 0.69 + inside)) + 1
    const longest = Math.max(...plans.map((p) => p.inside))
    release = seatedAt + between(24, 40)
    const topic = chooseTopic(hall)
    plans.forEach(({ person, path, inside }, i) => {
      const arrival = first + i * 0.69 + inside
      const departure = release + (meetingSize - 1 - i) * 0.69 + longest - inside
      const end = departure + path.duration
      person.trip = { ...path, topic, start: arrival - path.duration, arrival, departure, end }
      person.meetings++
      person.ready = end + between(24, 45)
      backAt = Math.max(backAt, end)
    })
    meetingSize = drawSize()
    nextMeeting = backAt + between(105, 170)
    return true
  }
  function tick(t: number) {
    for (const person of staff) {
      if (person.trip && t >= person.trip.end) {
        person.trip = null
        person.activity = 'ทำงาน'
        person.change = t + between(8, 25)
      }
      if (!person.trip && t >= person.change) {
        person.activity =
          person.activity === 'ทำงาน' ? deskActivities[Math.floor(random() * 3)] : 'ทำงาน'
        person.change = t + (person.activity === 'ทำงาน' ? between(16, 42) : between(6, 19))
      }
    }
    if (t >= nextMeeting && !gather(t)) return
    stations.forEach((places, index) => {
      if (t < next[index]) return
      const spots = places[0].room && random() < 0.5 ? places.slice(0, 2) : places
      const kind = spots[0].activity
      const eligible = staff.filter(
        (person) => person.ready <= t && !person.trip && person.previous !== kind,
      )
      if (eligible.length < spots.length) return
      // Draw without replacement from the least-served tier, then rotate partners.
      const group = spots.map((target, i) => {
        const min = Math.min(...eligible.map((p) => p.visits))
        const pool = eligible.filter((p) => p.visits === min)
        const person = pool[Math.floor(random() * pool.length)]
        eligible.splice(eligible.indexOf(person), 1)
        const path = journey(
          person.seat,
          target,
          between(5.05, 5.48) + (i % 2) * 0.87,
          between(1.28, 1.64),
        )
        return { person, path }
      })
      const arrival = t + Math.max(...group.map((g) => g.path.duration))
      const departure =
        arrival +
        (kind === restrooms
          ? between(6, 12)
          : kind === 'ส่งเอกสาร'
            ? between(5, 10)
            : between(16, 32))
      const topic = chooseTopic(kind)
      for (const { person, path } of group) {
        const end = departure + path.duration
        person.trip = { ...path, topic, start: arrival - path.duration, arrival, departure, end }
        person.previous = kind
        person.visits++
        person.ready = end + between(24, 45)
      }
      next[index] =
        (kind === restrooms || kind === 'ส่งเอกสาร'
          ? Math.max(...group.map((g) => departure + g.path.duration))
          : departure) + between(2, 8)
    })
  }
  function pose(s: Seat, t: number) {
    const person = byId.get(s.id)!
    const trip = person.trip
    const desk = {
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      rise: 0,
      walking: false,
      activity: person.activity,
      room: undefined,
      slide: 0,
      wc: false,
      document: 0,
    }
    if (!trip || t < trip.start || t >= trip.end) return desk
    const { spot, arrival, departure, end, start } = trip
    const elapsed = Math.min(t - start, end - t),
      returning = t > departure
    const rise = Math.min(1, elapsed * 1.6)
    const handoff = t - (arrival + departure) / 2
    const holds =
      spot.activity === 'ส่งเอกสาร' ? handoff < 0 : spot.activity === 'รับเอกสาร' && handoff >= 0
    const detail = {
      room: undefined,
      slide: rise,
      wc: spot.activity === restrooms,
      document: holds && elapsed > 0.65 ? 1 + Math.max(0, 1 - Math.abs(handoff)) : 0,
    }
    let distance = Math.max(0, elapsed - 0.65) * trip.speed
    let x = s.x,
      z = s.z
    for (const [u, v] of trip.route) {
      const len = Math.hypot(u - x, v - z)
      if (distance < len - 1e-7) {
        const ratio = distance / len
        const direction = Math.atan2(u - x, v - z) + (returning ? pi : 0)
        const turn = direction - s.yaw
        return {
          ...detail,
          x: x + (u - x) * ratio,
          z: z + (v - z) * ratio,
          yaw: s.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * rise,
          rise,
          walking: rise === 1,
          activity: returning ? 'กลับโต๊ะ' : 'เดินไป' + spot.activity,
        }
      }
      distance -= len
      x = u
      z = v
    }
    const sit =
      spot.activity === hall || spot.activity === 'ประชุม' || spot.activity === 'เล่นเกมการ์ด'
    return {
      ...detail,
      x,
      z,
      yaw: spot.face,
      rise: sit ? Math.max(0, 1 - distance * 1.6) : 1,
      walking: false,
      activity: spot.activity,
      room: spot.room,
    }
  }
  // Start with the office already in use, without synchronising departures.
  for (let i = 0; i <= 24; i++) tick(i)
  // Advance the same simulation, preserving all routes when jumping to a meeting preview.
  function preview(t: number) {
    if (t >= release) {
      while (t < backAt) {
        t += 0.5
        tick(t)
      }
      if (!gather(t)) {
        const free = staff.map((p) => p.trip?.end ?? t).sort((a, b) => a - b)[meetingSize - 1]
        t = free + 0.1
        nextMeeting = t
        tick(t)
      }
    }
    while (t < seatedAt) {
      t += 0.5
      tick(t)
    }
    return t
  }
  function speakers(t: number) {
    const groups = new Map<
      string | SmallRoom,
      { topic: string; id: number; x: number; y: number; z: number }[]
    >()
    for (const person of staff) {
      const trip = person.trip
      if (!trip?.topic || t < trip.arrival + 0.5 || t > trip.departure - 0.4) continue
      const [x, z] = trip.route[trip.route.length - 1]
      const key = trip.spot.room ?? trip.topic
      const group = groups.get(key) ?? []
      group.push({
        topic: trip.topic,
        id: person.seat.id,
        x,
        z,
        y: trip.spot.activity === hall || trip.spot.activity === 'ประชุม' ? 1.75 : 2.1,
      })
      groups.set(key, group)
    }
    return [...groups]
      .filter(([, group]) => group.length >= 2)
      .map(([, group]) => group[Math.floor(t / 4) % group.length])
  }
  return { tick, pose, preview, speakers }
}
export type Schedule = ReturnType<typeof createSchedule>
