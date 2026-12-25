// Direction 2 – This is not a site. The address becomes the headline, in the wordmark's type,
// flattened by a pile of things. Each one names a kind of brol the way Magritte names a pipe.
// Take them off and the name stands up.

directions.word = ({ el, state, sprites, still, place, away }) => {
  const name = $('.name', el.stage)
  const pen = document.createElement('canvas').getContext('2d')
  const cap = 0.7 // height of Archivo Black capitals, in em
  let things = []
  let word = { text: '', height: 0, squash: 1, v: 0 }
  let geo = {}

  // Each line fills the width, as a poster would set it.
  function set(text) {
    word.text = text
    const width = state.w - geo.pad * 2
    pen.font = '100px "Archivo Black"'
    const words = text.split(' ')
    // Every way to cut the words into lines; the one whose longest line is shortest sets best.
    const cut = lines => {
      if (words.length === 1) {
        const run = Math.ceil(text.length / lines)
        return Array.from({ length: lines }, (unused, i) => text.slice(i * run, (i + 1) * run)).filter(Boolean)
      }
      let even = null
      const walk = (from, left, rows) => {
        if (left === 1) {
          const all = [...rows, words.slice(from).join(' ')]
          const longest = Math.max(...all.map(row => row.length))
          if (!even || longest < even.longest) even = { all, longest }
          return
        }
        for (let to = from + 1; to <= words.length - left + 1; to++) walk(to, left - 1, [...rows, words.slice(from, to).join(' ')])
      }
      walk(0, lines, [])
      return even.all
    }
    let best = null
    for (let lines = 1; lines <= Math.min(4, words.length > 1 ? words.length : Math.ceil(text.length / 3)); lines++) {
      const rows = cut(lines)
      const sizes = rows.map(line => ({ line, size: (width / pen.measureText(line).width) * 100 }))
      const height = sizes.reduce((sum, row) => sum + row.size * cap * 1.1, 0)
      // Standing, the name should nearly fill the stage. A name that would not fit is a last resort.
      const miss = Math.abs(height - state.h * 0.78) + (height > state.h * 0.92 ? state.h : 0)
      if (!best || miss < best.miss) best = { sizes, height, miss }
    }
    const shrink = Math.min(1, (state.h * 0.92) / best.height)
    word.height = best.height * shrink
    name.innerHTML = best.sizes.map(row => `<span style="font-size:${row.size * shrink}px">${row.line}</span>`).join('')
  }

  const title = () => (state.host || state.site.owner).toUpperCase()
  // The name is pressed down by how much is piled on it, and can never rise through the pile.
  function squashFor() {
    let all = 0, on = 0, top = 0
    for (const thing of things) {
      all += thing.size
      if (thing.mode !== 'rest') continue
      on += thing.size
      top = Math.max(top, thing.floor + thing.h)
    }
    return Math.min(1 - 0.7 * (on / all), Math.max(0.3, (state.h - geo.base - top - 6) / word.height))
  }

  function layout() {
    geo.pad = clamp(state.w * 0.027, 17, 80)
    geo.base = geo.pad * 0.7
    name.style.bottom = geo.base + 'px'
    set(word.text || title())
    const width = state.w - geo.pad * 2
    const columns = clamp(Math.round(width / 330), 2, 4)
    const heaviest = Math.max(...things.map(thing => thing.thing.bytes))
    // Sizes first in arbitrary units, then everything is scaled to the room above the flattened name.
    const live = things.filter(thing => thing.mode !== 'gone' && thing.mode !== 'fall')
    for (const thing of things) thing.size = scale(thing.thing.bytes, heaviest, 0.36)
    for (const thing of live) {
      const image = sprites[thing.sprite]
      const fit = thing.size / Math.max(image.width, image.height * 0.9)
      thing.w0 = image.width * fit
      thing.h0 = image.height * fit
    }
    const stacked = pile(live.filter(thing => thing.mode !== 'held').sort((a, b) => b.thing.bytes - a.thing.bytes).map(thing => ({ thing, h: thing.h0 * 0.94 })), columns)
    const tallest = Math.max(...Array.from({ length: columns }, (unused, column) => stacked.filter(s => s.column === column).reduce((sum, s) => sum + s.h, 0)), 0.01)
    const room = state.h - geo.base - word.height * 0.3 - 8
    const unit = Math.min(((width / columns) * 1.1) / Math.max(...live.map(thing => thing.w0), 0.01), room / tallest)
    geo.unit = unit
    for (const thing of live) {
      thing.w = thing.w0 * unit
      thing.h = thing.h0 * unit
    }
    const inside = thing => clamp(thing.homeX, thing.w / 2 + 6, state.w - thing.w / 2 - 6)
    stacked.forEach(({ thing, column }, rank) => {
      thing.column = column
      thing.rank = rank
      thing.homeX = geo.pad + (width / columns) * (column + 0.5) + ((((thing.i * 37) % 17) - 8) * 0.012 * width) / columns
      thing.homeX = inside(thing)
    })
    settle()
  }

  // What is left in a column sinks onto what is under it.
  function settle() {
    const floors = {}
    for (const thing of things.filter(thing => ['wait', 'drop', 'rest'].includes(thing.mode)).sort((a, b) => a.rank - b.rank)) {
      thing.floor = floors[thing.column] || 0
      floors[thing.column] = thing.floor + thing.h * 0.94
    }
  }

  function enter(buttons) {
    const site = state.site
    const order = site.things.map((thing, i) => i).sort((a, b) => site.things[b].bytes - site.things[a].bytes)
    things = site.things.map((thing, i) => ({
      i, thing, sprite: kinds[thing.kind].sprite, mode: still() ? 'rest' : 'wait', x: 0, y: -400, vx: 0, vy: 0, turn: 0, spin: 0,
      due: 0.3 + order.indexOf(i) * 0.14, button: buttons[i],
    }))
    for (const thing of things) thing.button.style.backgroundImage = `url(${ASSETS[thing.sprite]})`
    word = { text: '', height: 0, squash: still() ? 0.3 : 1, v: 0 }
    state.time = 0
    layout()
    if (still()) for (const thing of things) (thing.x = thing.homeX), (thing.y = NaN)
  }

  function frame(dt, time) {
    const goal = squashFor()
    if (still()) word.squash = goal
    else {
      word.v += (170 * (goal - word.squash) - 13 * word.v) * dt
      word.squash = clamp(word.squash + word.v * dt, 0.12, 1.08)
    }
    name.style.transform = `scaleY(${word.squash})`
    const shelf = state.h - geo.base - word.height * word.squash
    for (const thing of things) {
      const home = shelf - thing.floor - thing.h / 2
      if (thing.mode === 'wait' && time >= thing.due) {
        thing.mode = 'drop'
        thing.x = thing.homeX
        thing.y = -thing.h
        thing.vy = 600
      }
      if (thing.mode === 'drop') {
        thing.vy += 4200 * dt
        thing.y += thing.vy * dt
        if (thing.y >= home) {
          thing.mode = 'rest'
          thing.y = home
          thing.vy = 0
          word.v -= 1.1 * (thing.thing.bytes / state.site.total) + 0.25
        }
      } else if (thing.mode === 'rest') {
        // A thing follows the name up, and drops when what was under it has gone.
        if (still() || Number.isNaN(thing.y)) thing.y = home
        else if (thing.y < home - 1) {
          thing.vy += 4200 * dt
          thing.y = Math.min(home, thing.y + thing.vy * dt)
          if (thing.y === home) thing.vy = 0
        } else thing.y = home
        thing.x += (thing.homeX - thing.x) * Math.min(1, dt * 12)
        thing.turn *= 0.8
      } else if (thing.mode === 'fall') {
        thing.vy += 3600 * dt
        thing.x += thing.vx * dt
        thing.y += thing.vy * dt
        thing.turn += thing.spin * dt
        if (thing.y - thing.h > state.h + 40) {
          thing.mode = 'gone'
          thing.button.classList.add('gone')
        }
      }
      if (thing.mode !== 'gone' && thing.mode !== 'wait') place(thing.i, thing.x, thing.y, thing.w, thing.h, thing.turn)
    }
  }

  function off(thing, vx, vy) {
    if (thing.mode === 'fall' || thing.mode === 'gone') return
    thing.mode = still() ? 'gone' : 'fall'
    thing.vx = vx
    thing.vy = vy
    thing.spin = clamp(vx / 160, -5, 5) || (thing.i % 2 ? 2 : -2)
    thing.button.classList.remove('held')
    if (still()) thing.button.classList.add('gone')
    away(thing.i, true)
    settle()
  }

  return {
    verb: 'Take it off',
    again: 'Pile it all back',
    caption: true,
    enter, layout, frame,
    typing(text) {
      const host = readAddress(text)
      set((host || text.trim() || title()).toUpperCase().slice(0, 40))
      layout()
    },
    grab(i, x, y) {
      const thing = things[i]
      if (thing.mode !== 'rest') return
      thing.mode = 'held'
      thing.dx = thing.x - x
      thing.dy = thing.y - y
      thing.button.classList.add('held')
      settle()
    },
    drag(i, x, y) {
      const thing = things[i]
      if (thing.mode !== 'held') return
      thing.turn = clamp((x + thing.dx - thing.x) * 0.02, -0.3, 0.3)
      thing.x = x + thing.dx
      thing.y = y + thing.dy
    },
    drop(i, vx, vy, moved) {
      const thing = things[i]
      if (thing.mode !== 'held') return
      thing.button.classList.remove('held')
      if (moved) return off(thing, vx * 0.5, vy * 0.5)
      thing.mode = 'rest'
      settle()
    },
    take(i) {
      off(things[i], things[i].i % 2 ? 260 : -260, -900)
    },
    says: (site, bytes) =>
      bytes > site.left ? `<b>${weight(bytes)}</b> sitting on the name. ${weight(site.left)} of it is the site.` : `<b>${weight(bytes)}</b>. The name stands.`,
    ends: (site, host) => `This is ${host || site.owner}, minus the brol: ${weight(site.left)} instead of ${weight(site.total)}.`,
  }
}
