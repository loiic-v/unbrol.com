// What the 3 directions share: the measured sites, the wording of each kind of brol and the sums.

export const kinds = {
  tape: { means: 'A video that starts by itself', thing: 'a television', sprite: 'television_01', line: t => `${t.files} downloads, and nobody pressed play.` },
  frame: { means: 'Images far too large', thing: 'a painting', sprite: 'fancy_picture_frame_01', line: () => 'Hung as a poster, looked at on a phone.' },
  battery: { means: 'Code that never runs', thing: '2 suitcases', plural: true, sprite: 'vintage_suitcase', line: () => 'Packed for a trip nobody took.' },
  flyers: { means: 'Ads and marketing', thing: 'a pavement sign', sprite: 'standing_chalkboard_01', line: t => `${count(t.files, 'file')} from ${count(t.makers, 'company', 'companies')}, put in front of your door.` },
  letter: { means: 'Spare typefaces', thing: 'an encyclopedia', sprite: 'book_encyclopedia_set_01', line: t => `${t.files} volumes of typefaces. The site reads 2.` },
  hexkey: { means: 'Plugins and add-ons', thing: 'a wrench', sprite: 'adjustable_wrench', line: () => 'The furniture left years ago.' },
  tin: { means: 'A cookie banner', thing: 'a garden gnome', sprite: 'garden_gnome', line: () => 'It greets everyone at the door. Nobody invited it.' },
  die: { means: 'An A/B test', thing: 'a dartboard', sprite: 'dartboard', line: () => 'Half of your visitors get another button. Somebody is still aiming.' },
  cards: { means: 'Audience trackers', thing: 'a tape measure', sprite: 'measuring_tape_01', line: () => 'It measures everyone who comes in.' },
  key: { means: 'Scripts nobody could name', thing: 'a mousetrap', sprite: 'mousetrap', line: () => 'Nobody remembers who set it.' },
  pigeon: { means: 'Social media trackers', thing: 'a pair of binoculars', sprite: 'vintage_binocular', line: t => `${count(t.makers, 'network')} watch your visitors through them.` },
  strip: { means: 'A tag manager', thing: 'a toolbox', sprite: 'metal_toolbox', line: () => 'Its only job is to bring more tools.' },
  camera: { means: 'A visit recorder', thing: 'a security camera', sprite: 'security_camera_01', line: () => 'It films every visit. Nobody watches the tape.' },
  phone: { means: 'A chat bubble', thing: 'a megaphone', sprite: 'megaphone_01', line: () => 'It talks before you have said hello.' },
  rosette: { means: 'A review widget', thing: '3 trophies', plural: true, sprite: 'brass_goblets', line: () => '5 stars, delivered by another company.' },
}

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`

export const weight = bytes =>
  bytes >= 999_500 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`

// Download time alone, at the 1.6 Mbit/s that Lighthouse gives its mid-range phone.
export const wait = bytes => (bytes * 8) / 1.6e6

// How large a thing looks next to the heaviest one: volume follows weight, with a floor so a finger can take it.
export const scale = (bytes, heaviest, floor = 0.3) => floor + (1 - floor) * Math.cbrt(bytes / heaviest)

export const carried = (site, gone) => site.total - site.things.reduce((sum, thing) => sum + (gone.has(thing.kind) ? thing.bytes : 0), 0)

// 0 when only the site is left, 1 with all of its brol.
export const load = (site, gone) => (carried(site, gone) - site.left) / (site.total - site.left)

// Reads a typed address. Refuses what a public scan must never fetch.
export function readAddress(text) {
  const typed = text.trim()
  if (!typed) return null
  let url
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) return null
  if (!/^([a-z\d-]+\.)+[a-z]{2,}$/.test(host) || /\.(local|internal|localhost|test|example|invalid)$/.test(host)) return null
  return host
}

// Piles boxes into columns the way things settle in a drawer: the heaviest first, each on the lowest column.
export function pile(things, columns) {
  const heights = Array(columns).fill(0)
  return things.map(thing => {
    const column = heights.indexOf(Math.min(...heights))
    const placed = { ...thing, column, floor: heights[column] }
    heights[column] += thing.h
    return placed
  })
}

// Height of a streamline that would pass at `height` without the stone, `along` pixels from the middle
// of a round stone of radius `radius`. Ideal flow around a cylinder, solved by Newton's method.
export function around(height, along, radius) {
  const sign = height < 0 ? -1 : 1
  const target = Math.abs(height)
  const r2 = radius * radius
  const x2 = along * along
  let y = Math.max(target, Math.sqrt(Math.max(0, r2 - x2)) + 0.5)
  for (let step = 0; step < 5; step++) {
    const d2 = x2 + y * y
    const value = y - (r2 * y) / d2 - target
    const slope = 1 - (r2 * (x2 - y * y)) / (d2 * d2)
    y -= value / Math.max(slope, 0.2)
  }
  return sign * y
}
