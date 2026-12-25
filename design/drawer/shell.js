// What every direction needs: the things as real buttons, pointer and keyboard, the label,
// the sentence that counts, and a frame loop that sleeps when nothing moves.

const $ = (selector, root = document) => root.querySelector(selector)
const still = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
const sprites = {}
const directions = {}
const decoded = Promise.all(
  Object.entries(ASSETS).map(([name, src]) => {
    const image = new Image()
    image.src = src
    sprites[name] = image
    return image.decode().catch(() => {})
  }),
)
const say = text => {
  $('.live').textContent = text
}

function open(section) {
  const el = {
    section,
    stage: $('.stage', section),
    canvas: $('canvas', section),
    things: $('.things', section),
    tag: $('.tag', section),
    readout: $('.readout', section),
    verdict: $('.verdict', section),
    note: $('.note', section),
    input: $('input', section),
  }
  const state = { site: SITES[1], host: '', gone: new Set(), w: 0, h: 0, time: 0 }
  let buttons = []
  let rects = []
  let shown = -1
  let orphan = false
  let held = null
  let frame = 0
  let last = 0
  let awake = 0
  let running = false

  const api = {
    el, state, sprites,
    still: () => still.matches,
    // A direction says where each thing is. The button follows, so the pointer, the keyboard and
    // a screen reader all meet the same object.
    place(i, x, y, w, h, turn = 0) {
      const rect = rects[i]
      const button = buttons[i]
      if (rect.w !== w || rect.h !== h) {
        button.style.width = w + 'px'
        button.style.height = h + 'px'
      }
      Object.assign(rect, { x, y, w, h })
      button.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${turn}rad)`
    },
    away(i, yes) {
      const kind = state.site.things[i].kind
      if (state.gone.has(kind) === yes) return
      state.gone[yes ? 'add' : 'delete'](kind)
      if (!dir.keeps) api.retire(i)
      count()
      const done = state.gone.size === state.site.things.length
      say(`${kinds[kind].means} ${yes ? 'removed' : 'put back'}. ${done ? $('p', el.verdict).textContent : weight(carried(state.site, state.gone)) + ' left.'}`)
    },
    // A thing that will not come back leaves the tab order, and keyboard focus moves to the next one.
    // After the last one, focus goes to the verdict.
    retire(i) {
      if (buttons[i].matches(':focus-visible')) {
        const next = buttons.find((button, n) => n !== i && button.tabIndex === 0)
        if (next) next.focus()
        else orphan = true
      }
      buttons[i].tabIndex = -1
      buttons[i].classList.add('off')
      if (shown === i) show(-1)
      land()
    },
    poke,
  }
  const dir = directions[section.dataset.dir](api)

  const verb = i => (typeof dir.verb === 'function' ? dir.verb(i) : dir.verb)

  function count() {
    const bytes = carried(state.site, state.gone)
    const done = state.gone.size === state.site.things.length
    el.readout.innerHTML = dir.says(state.site, bytes, state.host)
    section.classList.toggle('done', done)
    el.verdict.hidden = !done
    if (done) {
      el.verdict.innerHTML = `<p>${dir.ends(state.site, state.host)}</p>
        <a class="send" href="https://unbrol.com/#contact">Send us yours</a>
        <button type="button" class="again">${dir.again}</button>`
    }
    land()
  }

  // Keyboard focus that lost its thing lands on the verdict's link as soon as there is one.
  function land() {
    if (!orphan || el.verdict.hidden) return
    orphan = false
    $('.send', el.verdict).focus()
  }

  function show(i) {
    if (shown === i) return
    shown = i
    el.tag.hidden = i < 0
    section.classList.toggle('pointing', i >= 0)
    if (i < 0) return
    const thing = state.site.things[i]
    const kind = kinds[thing.kind]
    el.tag.innerHTML = `<p class="not">${kind.plural ? 'These are' : 'This is'} not ${kind.thing}.</p>
      <p class="means">${kind.means}</p>
      <p class="line">${kind.line(thing)}</p>
      <p class="kb">${weight(thing.bytes)} in ${thing.files} ${thing.files === 1 ? 'file' : 'files'}</p>
      <button type="button" class="take" tabindex="-1">${verb(i)}</button>`
    follow()
  }

  function follow() {
    if (shown < 0 || dir.caption) return
    const rect = rects[shown]
    const width = el.tag.offsetWidth
    const right = rect.x + rect.w / 2 + 14 + width < state.w
    const x = right ? rect.x + rect.w / 2 + 14 : rect.x - rect.w / 2 - 14 - width
    const y = clamp(rect.y - el.tag.offsetHeight / 2, 8, state.h - el.tag.offsetHeight - 8)
    el.tag.style.transform = `translate(${Math.max(8, x)}px,${y}px)`
  }

  function start(site, host = '') {
    state.site = site
    state.host = host
    state.gone = new Set()
    orphan = false
    show(-1)
    el.things.innerHTML = site.things
      .map((thing, i) => `<button type="button" class="thing" data-i="${i}" aria-label="${kinds[thing.kind].means}, ${weight(thing.bytes)}. Press Enter to ${verb(i).toLowerCase()}."></button>`)
      .join('')
    buttons = [...el.things.children]
    rects = buttons.map(() => ({ x: 0, y: 0, w: 0, h: 0 }))
    measure()
    dir.enter(buttons)
    count()
    poke()
  }

  function measure() {
    state.w = el.stage.clientWidth
    state.h = el.stage.clientHeight
    if (!el.canvas) return
    const ratio = Math.min(2, devicePixelRatio || 1)
    el.canvas.width = Math.round(state.w * ratio)
    el.canvas.height = Math.round(state.h * ratio)
    el.canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  function tick(now) {
    frame = 0
    const dt = clamp((now - last) / 1000, 0.001, 0.034)
    last = now
    state.time += dt
    dir.frame(dt, state.time)
    follow()
    // With reduced motion, frames are drawn only for a moment after the visitor acts.
    if (running && (!still.matches || now < awake)) frame = requestAnimationFrame(tick)
  }
  function poke() {
    awake = performance.now() + 900
    if (frame || !running) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  const point = event => {
    const box = el.stage.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const index = event => {
    const button = event.target.closest('.thing')
    return button ? +button.dataset.i : -1
  }
  const take = i => {
    if (i < 0) return
    dir.take(i)
    if (shown === i && dir.keeps) (shown = -1), show(i)
    poke()
  }

  el.things.addEventListener('pointerdown', event => {
    const i = index(event)
    if (i < 0 || event.button) return
    const p = point(event)
    buttons[i].setPointerCapture(event.pointerId)
    held = { i, id: event.pointerId, ...p, fromX: p.x, fromY: p.y, vx: 0, vy: 0, at: event.timeStamp, moved: false, mouse: event.pointerType === 'mouse' }
    section.classList.add('holding')
    dir.grab(i, p.x, p.y)
    show(i)
    poke()
  })
  el.things.addEventListener('pointermove', event => {
    if (!held || event.pointerId !== held.id) return
    const p = point(event)
    const dt = Math.max(1, event.timeStamp - held.at) / 1000
    held.vx = 0.6 * held.vx + (0.4 * (p.x - held.x)) / dt
    held.vy = 0.6 * held.vy + (0.4 * (p.y - held.y)) / dt
    Object.assign(held, p, { at: event.timeStamp })
    if (Math.hypot(p.x - held.fromX, p.y - held.fromY) > 8) held.moved = true
    dir.drag(held.i, p.x, p.y)
    poke()
  })
  const release = event => {
    if (!held || event.pointerId !== held.id) return
    const was = held
    held = null
    section.classList.remove('holding')
    if (event.timeStamp - was.at > 90) was.vx = was.vy = 0
    dir.drop(was.i, was.vx, was.vy, was.moved)
    // A mouse click takes the thing at once. A finger first reads the label, which holds the button.
    if (!was.moved && was.mouse && event.type === 'pointerup') take(was.i)
    poke()
  }
  el.things.addEventListener('pointerup', release)
  el.things.addEventListener('pointercancel', release)
  el.things.addEventListener('pointerover', event => {
    if (event.pointerType === 'mouse' && !held) show(index(event))
  })
  el.things.addEventListener('pointerout', event => {
    if (event.pointerType === 'mouse' && !held) show(-1)
  })
  el.things.addEventListener('focusin', event => show(index(event)))
  el.things.addEventListener('focusout', () => held || show(-1))
  el.things.addEventListener('click', event => {
    if (event.detail === 0) take(index(event))
  })
  el.tag.addEventListener('click', event => {
    if (event.target.closest('.take')) take(shown)
  })
  el.verdict.addEventListener('click', event => {
    if (!event.target.closest('.again')) return
    // The button disappears with the verdict. A keyboard user goes back to the first thing.
    const keyboard = event.detail === 0
    start(state.site, state.host)
    if (keyboard) buttons[0]?.focus()
  })

  $('form', section).addEventListener('submit', event => {
    event.preventDefault()
    const host = readAddress(el.input.value)
    if (!host) {
      el.note.textContent = 'That is not an address customers can open. Try yourshop.be.'
      return
    }
    el.note.textContent = `Live weighing is not connected yet. Under ${host}, you are looking at a big electronics shop we measured on 25 December 2026.`
    start(SITES.find(site => site.id === 'shop'), host)
  })
  section.addEventListener('click', event => {
    const pick = event.target.closest('[data-site]')
    if (!pick) return
    el.note.textContent = ''
    el.input.value = ''
    start(SITES.find(site => site.id === pick.dataset.site))
  })
  el.input.addEventListener('input', () => dir.typing?.(el.input.value))
  new ResizeObserver(() => {
    if (!running || (el.stage.clientWidth === state.w && el.stage.clientHeight === state.h)) return
    measure()
    dir.layout()
    poke()
  }).observe(el.stage)

  return {
    run(yes) {
      running = yes
      if (!yes) return cancelAnimationFrame(frame), (frame = 0)
      if (!buttons.length) start(state.site)
      else measure(), dir.layout()
      poke()
    },
  }
}

addEventListener('DOMContentLoaded', async () => {
  await Promise.all([decoded, document.fonts.ready])
  const opened = {}
  let current = ''
  const go = id => {
    if (!$('#' + id)) id = 'lest'
    for (const section of document.querySelectorAll('.dir')) {
      const on = section.id === id
      section.hidden = !on
      if (on) opened[id] ||= open(section)
      opened[section.id]?.run(on && !document.hidden)
    }
    for (const button of document.querySelectorAll('[data-go]')) button.setAttribute('aria-pressed', button.dataset.go === id)
    document.documentElement.dataset.dir = id
    current = id
    history.replaceState(null, '', '#' + id)
  }
  $('.proto').addEventListener('click', event => {
    const button = event.target.closest('[data-go]')
    if (button) go(button.dataset.go)
  })
  document.addEventListener('visibilitychange', () => opened[current]?.run(!document.hidden))
  go(location.hash.slice(1) || 'lest')
})
