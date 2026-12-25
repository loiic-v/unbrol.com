// Downloads the Poly Haven scans (CC0) that render.py needs: node design/drawer/fetch.mjs <folder>
// Each model lands in <folder>/models/<id>/. The list comes from prompts.json.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const out = process.argv[2]
if (!out) throw new Error('Give a folder outside the repo: node design/drawer/fetch.mjs <folder>')

const prompts = JSON.parse(readFileSync(new URL('prompts.json', import.meta.url), 'utf8'))
const models = Object.values(prompts.objects).map(object => object.scan)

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
