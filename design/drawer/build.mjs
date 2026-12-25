// Builds the 3 directions into 1 page that needs no server: node design/drawer/build.mjs
// The result lands in design/drawer/dist/, outside Astro's site.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding)
const font = (family, dir, style = 'normal') => {
  const path = `../../node_modules/@fontsource/${dir}`
  const src = read(`${path}/files/${dir}-latin-400-${style}.woff2`, 'base64')
  return `@font-face{font-family:"${family}";font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${src}) format("woff2")}`
}
const assets = Object.fromEntries(
  readdirSync(new URL('assets/', import.meta.url)).filter(file => file.endsWith('.webp'))
    .map(file => [file.slice(0, -5), 'data:image/webp;base64,' + read('assets/' + file, 'base64')]),
)
// The shared module is also what the tests import, so the page gets it without its export keywords.
const shared = read('shared.mjs').replace(/^export /gm, '')
const script = ['shell.js', 'ballast.js', 'word.js', 'stream.js'].map(file => read(file)).join('\n')
const icon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6"/></svg>`

const direction = (id, dir, name, body) => `
<section class="dir ${dir}" id="${id}" data-dir="${dir}" aria-label="${name}" hidden>
  ${body}
</section>`
const address = (label, cta) => `
  <div class="side">
  <form class="address" novalidate>
    <label><span>${label}</span><input name="address" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="yourshop.be"></label>
    <button type="submit">${cta}</button>
    <p class="note" role="status"></p>
    <p class="measured">Or take one we measured: <button type="button" data-site="news">a news site</button>, <button type="button" data-site="shop">an electronics shop</button>, <button type="button" data-site="holiday">a holiday site</button></p>
  </form>
  <div class="verdict" hidden></div>
  <p class="readout"></p>
  </div>`
const stage = (canvas = true) => `
  <div class="stage">
    ${canvas ? '<canvas aria-hidden="true"></canvas><div class="things"></div><div class="tag" hidden></div>' : '<div class="name" aria-hidden="true"></div><div class="things"></div>'}
  </div>`

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<link rel="icon" href="data:,">
<title>UNBRØL – The brol drawer, 3 directions</title>
<style>${font('Archivo Black', 'archivo-black')}${font('Newsreader', 'newsreader')}${font('Newsreader', 'newsreader', 'italic')}
${read('shell.css')}</style>
</head>
<body>
<header class="bar">
  <a class="mark" href="https://unbrol.com/" aria-label="UNBRØL, home">Ø</a>
  <p class="where">The brol drawer</p>
  <a class="contact" href="https://unbrol.com/#contact">Contact ${icon}</a>
</header>
<main>
${direction('lest', 'ballast', 'Direction 1, Drop the ballast', `
  <div class="band">
    <h1>What is your site carrying?</h1>
    ${address('A site’s address', 'Hang it up')}
  </div>
  ${stage()}`)}
${direction('songes', 'word', 'Direction 2, This is not a site', `
  <div class="band">
    <div class="caption"><h1>Type an address. See what is sitting on it.</h1><div class="tag" hidden></div></div>
    ${address('A site’s address', 'Weigh it')}
  </div>
  ${stage(false)}`)}
${direction('courant', 'stream', 'Direction 3, The current', `
  ${stage()}
  <div class="band">
    <h1>A site is a signal. This one has stones in it.</h1>
    ${address('A site’s address', 'Let it run')}
  </div>`)}
</main>
<nav class="proto" aria-label="Prototype: choose a direction">
  <span>Direction</span>
  <button type="button" data-go="lest">1<b> Ballast</b></button>
  <button type="button" data-go="songes">2<b> Not a site</b></button>
  <button type="button" data-go="courant">3<b> Current</b></button>
</nav>
<p class="live" aria-live="polite"></p>
<script>
const ASSETS = ${JSON.stringify(assets)}
const META = ${read('assets/meta.json')}
const SITES = ${read('sites.json')}
${shared}
${script}
</script>
</body>
</html>`
mkdirSync(new URL('dist/', import.meta.url), { recursive: true })
writeFileSync(new URL('dist/tiroir-a-brol.html', import.meta.url), html)
console.log((html.length / 1e6).toFixed(2), 'MB')
