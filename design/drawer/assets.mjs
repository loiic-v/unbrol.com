// Turns 1 picture per kind of brol into the sprites of /drawer/.
// Run with: node design/drawer/assets.mjs <folder of PNG files>
// The folder holds either the Blender renders (named after their Poly Haven scan) or
// replacements named after the kind: tape.png, frame.png and so on. A replacement wins.
import sharp from 'sharp'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const from = process.argv[2]
if (!from) throw new Error('Give the folder of PNG files: node design/drawer/assets.mjs <folder>')
const out = new URL('../../public/images/drawer/', import.meta.url).pathname
const prompts = JSON.parse(readFileSync(new URL('prompts.json', import.meta.url), 'utf8'))
const sprites = {}

const random = (seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
})(2007)
const noise = () => random() + random() + random() - 1.5

// The tone of a silver print: grey only, contrast around the middle, grain.
const size = 440
const contrast = 1.12
const grain = 6

for (const [kind, { scan }] of Object.entries(prompts.objects)) {
  const file = [`${kind}.png`, `${scan}.png`].map(name => `${from}/${name}`).find(existsSync)
  if (!file) throw new Error(`No picture for ${kind}: expected ${kind}.png or ${scan}.png`)
  const { data, info } = await sharp(file).trim({ threshold: 2 })
    .resize(size, size, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  for (let i = 0; i < width * height; i++) {
    let v = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255
    v = (0.5 + (v - 0.5) * contrast) * 255 + noise() * grain * 2
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.max(0, Math.min(255, v))
  }
  const print = sharp(data, { raw: { width, height, channels: 4 } })
  await print.clone().avif({ quality: 50, effort: 7 }).toFile(`${out}${kind}.avif`)
  await print.clone().webp({ quality: 72, alphaQuality: 80, effort: 6 }).toFile(`${out}${kind}.webp`)
  sprites[kind] = { w: width, h: height }
}
writeFileSync(new URL('../../src/drawer/sprites.json', import.meta.url), JSON.stringify(sprites, null, 1) + '\n')
console.log(Object.keys(sprites).length, 'sprites')
