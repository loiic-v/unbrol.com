// Downloads the Poly Haven scans (CC0) that render.py needs: node design/drawer/fetch.mjs <folder>
// Models land in <folder>/models/<id>/, concrete textures in <folder>/textures/.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

const out = process.argv[2]
if (!out) throw new Error('Give a folder outside the repo: node design/drawer/fetch.mjs <folder>')

const models = [
  'Television_01', 'fancy_picture_frame_01', 'vintage_suitcase', 'standing_chalkboard_01', 'book_encyclopedia_set_01',
  'adjustable_wrench', 'garden_gnome', 'dartboard', 'measuring_tape_01', 'mousetrap', 'vintage_binocular', 'metal_toolbox',
  'security_camera_01', 'Megaphone_01', 'brass_goblets', 'concrete_cat_statue', 'concrete_road_barrier', 'rock_09', 'stone_01',
  'boulder_01', 'moon_rock_01', 'moon_rock_02', 'moon_rock_03', 'moon_rock_04', 'moon_rock_05', 'namaqualand_boulder_02',
  'namaqualand_boulder_04', 'namaqualand_boulder_05',
]
const textures = ['wood_textured_concrete', 'concrete_wall_008']
const maps = ['Diffuse', 'Rough', 'nor_gl']

const get = url => fetch(url, { headers: { 'User-Agent': 'prototype-research' } })
const save = async (path, url) => {
  if (existsSync(path)) return
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, Buffer.from(await (await get(url)).arrayBuffer()))
}
const files = async id => (await get('https://api.polyhaven.com/files/' + id)).json()

for (const id of models) {
  const gltf = (await files(id)).gltf
  const pack = (gltf['1k'] || gltf['2k']).gltf
  await save(join(out, 'models', id, id + '.gltf'), pack.url)
  for (const [path, file] of Object.entries(pack.include || {})) await save(join(out, 'models', id, path), file.url)
  console.log('model', id)
}
for (const id of textures) {
  const all = await files(id)
  for (const map of maps) await save(join(out, 'textures', `${id}_${map}.jpg`), all[map]['1k'].jpg.url)
  console.log('texture', id)
}
