// Turns the Cycles renders and the site's 2 photographs into the sprites of the 3 directions.
// Run with: node design/drawer/assets.mjs <folder of Blender PNG files>
import sharp from 'sharp'
import { readdirSync, writeFileSync } from 'node:fs'

const from = process.argv[2]
const out = new URL('assets/', import.meta.url).pathname
const site = new URL('../../public/images/', import.meta.url).pathname
const meta = {}

const random = (seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
})(2007)
const noise = () => random() + random() + random() - 1.5

// Each set gets the tone of a silver print: mean grey, contrast around the middle, grain.
const sets = [
  { test: /^(cube|slab|beam|cyl|drum|sphere|cat|barrier)/, kind: 'block', size: 400, mean: 0.43, contrast: 1.2, grain: 9 },
  { test: /(rock|stone|boulder)/, kind: 'stone', size: 360, mean: 0.56, contrast: 1.15, grain: 7 },
  { test: /./, kind: 'object', size: 460, mean: 0, contrast: 1.12, grain: 6 },
]

for (const file of readdirSync(from).filter(name => name.endsWith('.png'))) {
  const set = sets.find(set => set.test.test(file))
  // Stones come in 1 or 2 views: name_0 and name_1.
  const name = file.slice(0, -4).toLowerCase().replace(set.kind === 'stone' ? /_0$/ : /^$/, '').replace(set.kind === 'stone' ? /_1$/ : /^$/, '_b')
  const { data, info } = await sharp(from + '/' + file).trim({ threshold: 2 })
    .resize(set.size, set.size, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const grey = new Float32Array(width * height)
  let sum = 0, weight = 0
  for (let i = 0; i < grey.length; i++) {
    const a = data[i * 4 + 3] / 255
    grey[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255
    sum += grey[i] * a
    weight += a
  }
  const gain = set.mean ? set.mean / (sum / weight) : 1
  for (let i = 0; i < grey.length; i++) {
    let v = Math.min(1, grey[i] * gain)
    v = 0.5 + (v - 0.5) * set.contrast
    v = v * 255 + noise() * set.grain * 2
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.max(0, Math.min(255, v))
  }
  // A hanging block is tied where its outline starts.
  const row = []
  for (let y = 0; y < height && !row.length; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 60) row.push(x)
  await sharp(data, { raw: { width, height, channels: 4 } }).webp({ quality: 84, alphaQuality: 90 }).toFile(`${out}${name}.webp`)
  meta[name] = { kind: set.kind, w: width, h: height, hang: +(row[row.length >> 1] / width).toFixed(3) }
}

// The ring, cut out of the homepage photograph with the homepage's own outline.
const outline = `M1098 16C1144 16 1171 27 1206 46L1251 71C1339 121 1385 209 1385 309C1385 474 1251 624 1083 624
  C1020 624 966 607 907 572C832 529 787 449 787 346C787 174 932 16 1098 16Z
  M1104 144C1178 144 1217 191 1217 270C1217 382 1140 488 1047 507C974 507 923 438 923 347C923 244 1014 144 1104 144Z`
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2172" height="724"><path fill-rule="evenodd" d="${outline}"/></svg>`)
const box = { left: 783, top: 12, width: 606, height: 616 }
await sharp(site + 'brussels.webp').ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
  .then(buffer => sharp(buffer).extract(box).webp({ quality: 86, alphaQuality: 95 }).toFile(out + 'ring.webp'))
meta.ring = { kind: 'ring', w: box.width, h: box.height }

// The rooftops alone, so that what falls can pass behind the city.
{
  const { data, info } = await sharp(site + 'sky.webp').greyscale().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const cut = 470
  const rgba = Buffer.alloc(width * (height - cut) * 4)
  let level = 0
  for (let x = 0; x < width; x++) {
    // Walk down each column until the sky stops: a clear drop in brightness that lasts.
    let y = cut + 4
    const skyAt = y => (data[y * width + x] + data[y * width + Math.max(0, x - 1)] + data[y * width + Math.min(width - 1, x + 1)]) / 3
    let sky = skyAt(y)
    for (; y < height - 3; y++) {
      const here = skyAt(y)
      if (here < sky - 34 && skyAt(y + 2) < sky - 30) break
      sky = sky * 0.9 + here * 0.1
    }
    for (let row = y; row < height; row++) {
      const i = ((row - cut) * width + x) * 4
      rgba[i] = rgba[i + 1] = rgba[i + 2] = data[row * width + x]
      rgba[i + 3] = 255
    }
    if (x === width >> 1) level = y
  }
  await sharp(rgba, { raw: { width, height: height - cut, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toFile(out + 'roofs.webp')
  const top = await sharp(site + 'sky.webp').extract({ left: 600, top: 0, width: 900, height: 6 }).greyscale().stats()
  meta.roofs = { kind: 'plate', w: width, h: height - cut, cut, plate: [width, height], sky: Math.round(top.channels[0].mean), level }
}
await sharp(site + 'sky.webp').webp({ quality: 80 }).toFile(out + 'sky.webp')
writeFileSync(out + 'meta.json', JSON.stringify(meta, null, 1))
console.log(Object.keys(meta).length, 'sprites')
